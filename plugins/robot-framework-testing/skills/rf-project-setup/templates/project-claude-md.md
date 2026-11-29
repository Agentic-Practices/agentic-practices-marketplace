# Project `CLAUDE.md` Template

Write this to the repository root, or **merge it as a section** into an existing
`CLAUDE.md`. Show the user the diff before writing either way.

Replace every `{{PLACEHOLDER}}`:

| Placeholder | Example |
| --- | --- |
| `{{APP_NAME}}` | `Acme Portal` |
| `{{app_name}}` | `acme_portal` — the `<app>_bdd_keywords.robot` prefix |
| `{{APP_URL}}` | `https://portal.acme.test/` |
| `{{RUNNER}}` | `uv run`, `poetry run`, or `.venv/bin/` |
| `{{PAGE_LIST}}` | The page files that actually exist |

---

````markdown
# {{APP_NAME}} Test Automation Guide

Robot Framework + Browser Library (Playwright) tests against {{APP_URL}}.

## Environment setup

**All setup lives in [SETUP.md](SETUP.md).** Do not restate installation steps
here — duplicated instructions are what goes stale.

Before installing anything: check what is already present, report it, and **ask
permission before each install**. Never run a bare `pip install`; every
dependency goes into the project environment.

## Commands

Every command is prefixed with `{{RUNNER}}` so it uses the project environment.
A bare `robot` may resolve to a different Python.

```bash
{{RUNNER}} robot --dryrun tests/                              # resolve without a browser
{{RUNNER}} robot --outputdir results tests/                   # run everything
{{RUNNER}} robot --outputdir results tests/login_test.robot   # one suite
{{RUNNER}} robot --outputdir results --include smoke tests/   # by tag
{{RUNNER}} robot --outputdir results --variable HEADLESS:True tests/   # headless
```

Results go to `results/` — `report.html` for the summary, `log.html` for step
detail and screenshots.

## Architecture

```
tests/                                 business language only
resources/
  {{app_name}}_bdd_keywords.robot      Given/When/Then vocabulary
  pages/                               actions + assertions, one file per page
{{PAGE_LIST}}
  elements/                            locators only, zero logic
    common_elements.robot              ${APP_URL}, credentials, ${HEADLESS}
```

Strict one-way dependency: `tests/` → `{{app_name}}_bdd_keywords.robot` →
`pages/` → `elements/`. Tests never import a page object or a locator directly.

**Where a change goes:**

| Change | File |
| --- | --- |
| Selector broke after a UI change | `elements/` only |
| New interaction with a page | `pages/<page>.robot` |
| New sentence a test can say | `{{app_name}}_bdd_keywords.robot` |
| New scenario from existing sentences | `tests/` only |

If a test needs a new locator, that is three edits in three layers, not one
inline selector.

## Conventions

### BDD keywords

Tests are written in Given/When/And/Then. Robot Framework **strips the
`Given`/`When`/`Then`/`And`/`But` prefix automatically** when matching a
keyword, so keywords are defined *without* the prefix and each one works under
any of them:

```robot
# resources/{{app_name}}_bdd_keywords.robot — defined WITHOUT a prefix
the user is logged in
    [Documentation]    Precondition: User is authenticated and on the landing page
    Open Application
    Login With Credentials
```

```robot
# tests/ — called WITH whichever prefix reads best
Given the user is logged in
When the user submits the form
Then the confirmation should be displayed
```

Do not define the same keyword twice with different prefixes. Phrase keywords
so they read naturally under any of them.

### Naming

- Locators: `${LOC_*}`, e.g. `${LOC_LOGIN_BUTTON}` — in `elements/` only
- Shared config: descriptive, e.g. `${APP_URL}`, `${HEADLESS}`
- Page keywords: imperative verb phrases — `Get Cart Item Price`, `Verify Page Is Loaded`
- BDD keywords: lowercase natural language — `the landing page should be displayed`

### Locators

Prefer `data-test` / `data-testid` attributes over CSS or XPath — they survive
layout changes.

```robot
${LOC_USERNAME_FIELD}    data-test=username        # good
${LOC_SUBMIT}            css=.btn.btn-primary      # fragile
```

Browser Library also supports `id=`, `text=`, CSS, `xpath=`, and `>>` chaining
for descendants:

```robot
Get Text    ${LOC_CART_ITEM} >> ${LOC_CART_ITEM_PRICE}
```

### Keep page keywords generic

Page keywords take an index or a name; they are not bound to one record in the
application's data.

```robot
Get Item Price By Index          # good — survives a catalogue change
Add Blue Widget To Cart          # bad — breaks when the catalogue changes
```

### Derive expected values, never hardcode them

Capture what the page displayed and compute the expectation from it, so the
test survives a data change:

```robot
# Good — expectation derived from the page
${expected_total}    Evaluate    ${price1} + ${price2}
Should Be Equal As Numbers    ${actual_total}    ${expected_total}

# Bad — breaks the day a price changes
Should Be Equal    ${actual_total}    $49.66
```

### Test structure

Every suite sets `Test Teardown    Close Browser`, tags with `Test Tags`, and
documents each test with `[Documentation]`. The browser opens in the `Given`
step and closes in teardown — one browser per test.

## Gotchas that actually bite

**F-strings do not work in `Evaluate`.** Robot resolves `${...}` before Python
sees the expression:

```robot
${result}    Evaluate    f"${value:.2f}"            # breaks
${result}    Evaluate    "{:.2f}".format(${value})  # works
```

**Escape the variable name in `Set Test Variable`** so it creates rather than
resolves:

```robot
Set Test Variable    \${item_price}    ${item_price}
```

**Headless default is `False`** (`resources/elements/common_elements.robot`) so
local runs are visible. CI must pass `--variable HEADLESS:True`.

**Never use `Sleep`.** Browser Library auto-waits. If something genuinely needs
waiting for, use `Wait For Elements State`.

**Prefix commands with `{{RUNNER}}`.** Otherwise you may get a system Python
without Browser Library.

## MCP server

`.mcp.json` registers `robotmcp` from the `rf-mcp` package. It drives a real
browser step by step so keywords and locators are validated against the live
page before a `.robot` file is written.

Typical flow: `analyze_scenario` → `execute_step` (iterate, checking with
`get_session_state`) → `build_test_suite`.

Two things to know:

- The server must be approved once per user in Claude Code before the
  `mcp__robotmcp__*` tools exist. If they are missing, that is the first thing
  to check.
- `build_test_suite` emits a flat suite. It does **not** follow the layering
  above. Generated output is a starting point — refactor it into the layers
  before committing.

## Adding a test

1. Create the file in `tests/`, importing
   `Resource    ../resources/{{app_name}}_bdd_keywords.robot`.
2. Write it in Given/When/And/Then using existing keywords first.
3. Only add what is genuinely missing, at the right layer: locator →
   `elements/`, interaction → `pages/`, sentence →
   `{{app_name}}_bdd_keywords.robot`.
4. Set `Test Teardown    Close Browser` and tag it.
5. `{{RUNNER}} robot --dryrun tests/` to check it resolves, then run it for real.

Keep tests readable at the BDD level; implementation detail belongs in the
lower layers.
````

---

## Two rules when generating this file

**Do not write a test count into it.** Not "runs 10 tests", not "a green run is
12 passed". The count changes the first time someone adds a test, and then the
document is lying. If a green-run statement is wanted, phrase it as "all tests
pass, 0 failed".

**Do not restate the install steps.** Point at `SETUP.md`. Two copies of an
install procedure diverge, and the one in `CLAUDE.md` is the one that gets read
and is wrong.
