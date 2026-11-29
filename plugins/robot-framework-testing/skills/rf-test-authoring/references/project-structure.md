# Robot Framework Project Structure

## Directory layout

```
project-name/
├── tests/                              # Test suites only
│   ├── login_test.robot
│   ├── checkout_flow_test.robot
│   └── product_search_test.robot
├── resources/
│   ├── elements/                       # Layer 1: locator variables
│   │   ├── common_elements.robot       # URLs, credentials, shared config
│   │   ├── login_page_elements.robot
│   │   └── checkout_page_elements.robot
│   ├── pages/                          # Layer 2: page action keywords
│   │   ├── login_page.robot
│   │   └── checkout_page.robot
│   └── <app>_bdd_keywords.robot        # Layer 3: BDD vocabulary
├── libraries/                          # Optional: custom Python libraries
├── data/                               # Optional: test data (CSV, JSON)
├── results/                            # Output directory (gitignored)
├── requirements.txt                    # or pyproject.toml
└── .gitignore
```

## Layer 1 — Element locators (`resources/elements/`)

Pure data. `*** Variables ***` and nothing else.

**Why it exists:** when a developer renames a CSS class, exactly one file
changes. Without this layer, a UI refactor means grepping every `.robot` file
in the repository and hoping you found them all.

**Rules**

- No `*** Keywords ***` section. If you are writing logic here, it belongs in
  `pages/`.
- No `Library` imports. Only `Documentation` in `*** Settings ***`.
- Every locator uses the `${LOC_*}` prefix, UPPER_SNAKE_CASE.
- One file per page or major component.
- `common_elements.robot` holds shared data, not locators: `${APP_URL}`,
  credentials, `${HEADLESS}`, configuration constants.

**Imports:** nothing, or `common_elements.robot` when shared constants are
needed.

### Business constants live here too

Sort codes, status values, option labels — anything that is a fact about the
application rather than a way to find something on screen:

```robot
# Sort option values (confirmed against the live <option> tags)
${SORT_PRICE_ASC}               lohi
${SORT_PRICE_DESC}              hilo

# Sort option labels
${SORT_LABEL_PRICE_ASC}         Price (low to high)
```

These legitimately travel up the import chain to the BDD layer. See the next
section.

## Layer 2 — Page keywords (`resources/pages/`)

One file per page. Every interaction with that page, as a named keyword.

**Why it exists:** a page keyword is a sentence a test author can use without
knowing how the page is built. When the login form gains a two-factor step,
`Login With Credentials` absorbs it and no test changes.

**Rules**

- `Library    Browser` always.
- `Resource` its own element file.
- Import extra libraries (`Collections`, `String`) only when actually used.
- Title Case imperative verb phrases: `Get Cart Item Price`, `Navigate To Cart`,
  `Verify Inventory Page Is Loaded`.
- Each keyword is one atomic interaction, or one meaningful composite of them.
- Use `RETURN`, not the deprecated `[Return]`.
- **Never reference another page's locators.** If a keyword needs to act on two
  pages, that is a BDD-level sequence of two page keywords, not one page keyword
  reaching sideways.
- **Parameterise over identity.** `Get Item Price By Index    ${index}`, not
  `Get Blue Widget Price`.

### One page owns the browser lifecycle

`New Browser` / `New Context` / `New Page` live in exactly one place — usually
the login or landing page file, as `Open Application`. That file imports
`common_elements.robot` for `${APP_URL}` and `${HEADLESS}`. No other page file
opens a browser.

## Layer 3 — BDD keywords (`resources/<app>_bdd_keywords.robot`)

The vocabulary a test can speak. Lowercase sentences, business language.

**Rules**

- `Resource` the page files it needs. Nothing else.
- **Do not `Resource`-import an element file.**
- Define keywords **without** BDD prefixes — Robot strips them automatically.
- Every keyword has `[Documentation]`, prefixed `Precondition:`, `Action:`, or
  `Assertion:`.
- No direct Browser Library calls. If you are writing `Click` here, you need a
  page keyword.
- Group by feature area with section comments.

### The transitive-variable question

BDD keywords may **use** element variables that arrive through the import chain;
they may not **import** the element file.

```robot
*** Settings ***
Resource         pages/inventory_page.robot     # which imports elements/inventory_page_elements.robot

*** Keywords ***
the user sorts the products by price from low to high
    [Documentation]    Action: Selects the "Price (low to high)" sort option
    Sort Products By    ${SORT_PRICE_ASC}       # arrives transitively — legitimate
```

Robot Framework resolves resource variables globally through the import chain,
so this works and is the right thing to do: the alternative is retyping `lohi`
as a magic literal in the BDD file, which puts the same fact in two places.

**The distinction that matters is what kind of value travels up:**

| Value | Travels up? | Why |
| --- | --- | --- |
| `${SORT_PRICE_ASC}` = `lohi` | Yes | A business fact. Belongs in the vocabulary. |
| `${STATUS_APPROVED}` = `APPROVED` | Yes | Same. |
| `${LOC_SUBMIT_BUTTON}` = `data-test=submit` | **No** | A way to find something on screen. The page layer's job. |

If a BDD keyword references a `${LOC_*}` variable, that is a real violation —
add a page keyword instead.

## Test files (`tests/`)

Pure scenarios. They should read like a specification and reveal nothing about
implementation.

**Rules**

- Import **only** the BDD keywords resource.
- No `Library` imports — libraries belong in resource files.
- Given/When/And/Then throughout.
- `[Documentation]` on the suite and on every test.
- `Test Teardown    Close Browser` at suite level, not per test.
- `Test Tags` for what is common, `[Tags]` for what is unique. Never both.

## The import chain

```
tests/<feature>_test.robot
    └── Resource ../resources/<app>_bdd_keywords.robot
            ├── Resource pages/login_page.robot
            │     ├── Library Browser
            │     ├── Resource ../elements/login_page_elements.robot
            │     └── Resource ../elements/common_elements.robot   ← browser lifecycle owner
            └── Resource pages/checkout_page.robot
                  ├── Library Browser
                  ├── Library String
                  └── Resource ../elements/checkout_page_elements.robot
```

Nothing points upward. Nothing points sideways.

## Scaling

**When the BDD file passes ~50 keywords**, split by feature and keep an
aggregator:

```
resources/
    bdd/
        authentication_keywords.robot
        cart_keywords.robot
        checkout_keywords.robot
    <app>_bdd_keywords.robot          # imports all of bdd/*.robot
```

Tests keep importing the aggregator, so nothing in `tests/` changes.

**When pages share components** — a navigation bar, a footer, a modal — extract
them:

```
resources/
    elements/components/navigation_elements.robot
    pages/components/navigation.robot
```

Page files then import the component page file. This is the one case where a
file under `pages/` imports another file under `pages/`, and it is fine because
the dependency still runs downward — a page depends on a component, never the
reverse.

**When the suite grows past one application**, give each its own
`<app>_bdd_keywords.robot` and its own `pages/` subdirectory. Do not merge two
applications' vocabularies into one file because a few sentences look similar.

## Running

```bash
robot --dryrun tests/                                  # resolve without a browser
robot --outputdir results tests/                       # everything
robot --outputdir results tests/login_test.robot       # one suite
robot --outputdir results --include smoke tests/       # by tag
robot --outputdir results --exclude slow tests/
robot --outputdir results --variable HEADLESS:True tests/   # headless, for CI
```

Prefix each with the project's runner — `uv run`, `poetry run`, or
`.venv/bin/` — or you may get a system Python without Browser Library.
