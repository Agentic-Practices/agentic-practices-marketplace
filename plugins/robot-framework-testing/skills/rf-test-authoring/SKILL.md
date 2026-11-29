---
name: rf-test-authoring
description: Write and maintain Robot Framework tests on a strict three-layer architecture — tests in Given/When/Then, page keywords, and locator-only element files, with Browser Library (Playwright) for web, RequestsLibrary for API, and AppiumLibrary for mobile. Use when writing or refactoring .robot files, adding page objects or BDD keywords, choosing locators, refactoring flat output from build_test_suite into layers, or when the user mentions Robot Framework, Browser Library, robot tests, or RF page objects.
---

# Robot Framework Test Authoring

Write tests that read like specifications and survive a UI change. Everything
here rests on one idea: **a change should have exactly one home.**

If a selector breaks, you edit one file. If a page grows a new interaction, you
edit one file. If a scenario needs a new sentence, you edit one file. A codebase
where a UI change means grepping through test files has already lost.

## The three layers

```
tests/                                 business language only
resources/
  <app>_bdd_keywords.robot             Given/When/Then vocabulary
  pages/                               actions + assertions, one file per page
  elements/                            locators only, zero logic
    common_elements.robot              ${APP_URL}, credentials, ${HEADLESS}
results/                               gitignored
```

**Dependencies run one way and never back up:**

```
tests/ → <app>_bdd_keywords.robot → pages/ → elements/
```

Tests never import a page object or an element file. Page files never import
each other.

### Where a change goes

| Change | File |
| --- | --- |
| Selector broke after a UI change | `elements/` only |
| New interaction with a page | `pages/<page>.robot` |
| New sentence a test can say | `<app>_bdd_keywords.robot` |
| New scenario from existing sentences | `tests/` only |

A new locator is three edits in three layers, not one inline selector. That
feels like overhead on the first test and pays for itself on the fifth.

Full detail: [references/project-structure.md](references/project-structure.md).

## Before you write anything

1. **Read the existing files.** Which pages exist, which keywords exist, what
   the naming looks like.
2. **Reuse before you add.** Most "new" tests are new *scenarios* made of
   sentences that already exist — a `tests/` edit and nothing else.
3. **Follow the project's conventions over these.** If the suite defines BDD
   keywords *with* explicit `Given`/`When` prefixes, keep doing that. Consistency
   beats correctness-in-the-abstract; a suite written two ways is worse than a
   suite written one imperfect way.

## Writing order

Bottom up — you cannot write a page keyword before you know the locator.

1. **Element file** — `resources/elements/<page>_elements.robot`.
   `*** Variables ***` only, `${LOC_*}` names, no keywords, no library imports.
   [templates/element-file.md](templates/element-file.md)
2. **Page file** — `resources/pages/<page>.robot`. Imports `Library Browser`
   and its own element file. Title Case imperative keywords.
   [templates/page-file.md](templates/page-file.md)
3. **BDD keywords** — `resources/<app>_bdd_keywords.robot`. Lowercase sentences
   that call page keywords.
   [templates/bdd-keywords-file.md](templates/bdd-keywords-file.md)
4. **Test file** — `tests/<feature>_test.robot`. Given/When/And/Then, importing
   only the BDD resource.
   [templates/test-file.md](templates/test-file.md)

## The rules that matter most

### BDD prefixes are stripped automatically

Robot Framework strips `Given`/`When`/`Then`/`And`/`But` when matching a
keyword. Define each keyword **once, without a prefix**, and phrase it so it
reads naturally under any of them.

```robot
# resources/<app>_bdd_keywords.robot — defined WITHOUT a prefix
the user navigates to the cart
    [Documentation]    Action: Opens the shopping cart page
    Navigate To Cart
```

```robot
# tests/ — called WITH whichever prefix reads best
When the user adds the first product to the cart
And the user navigates to the cart
```

Never define the same keyword twice with different prefixes.
[references/bdd-patterns.md](references/bdd-patterns.md)

### BDD keywords must not `Resource`-import an element file — but may use element variables

This distinction trips people up, including reviewers.

The **import** is the violation. `Resource ../elements/cart_page_elements.robot`
in the BDD file means the BDD layer is reaching past the page layer, and a
locator change now ripples upward.

Using a variable that *arrives* transitively is fine. Robot Framework resolves
resource variables globally through the import chain, so a BDD file that imports
`pages/inventory_page.robot` — which imports
`elements/inventory_page_elements.robot` — can reference `${SORT_PRICE_ASC}`
without importing anything extra:

```robot
# Legitimate. ${SORT_PRICE_ASC} arrives via pages/ → elements/.
the user sorts the products by price from low to high
    [Documentation]    Action: Selects the "Price (low to high)" sort option
    Sort Products By    ${SORT_PRICE_ASC}
```

This looks like a layer violation and is not. It is how a domain constant — a
sort code, a status value, a currency symbol — reaches business language
without being retyped as a literal.

The line: **business constants may travel up; selectors should not.** If you
find yourself writing `Click ${LOC_SUBMIT}` in a BDD keyword, that is the real
violation — add a page keyword instead.

### Derive expected values; never hardcode them

Capture what the page displayed and compute the expectation from it.

```robot
# Good — survives a data change
${expected_total}    Evaluate    ${price1} + ${price2}
Should Be Equal As Numbers    ${actual_total}    ${expected_total}

# Bad — breaks the day a price changes
Should Be Equal    ${actual_total}    $49.66
```

A test that fails when the catalogue changes is not testing the application. It
is testing a snapshot of the database, and someone will eventually "fix" it by
editing the expected number without checking whether the maths was right.

### Keep page keywords generic

Page keywords take an index or a name. They are not bound to one record in the
application's data.

```robot
# Good — parameterised
Get Item Price By Index
    [Arguments]    ${index}
    ${price}    Get Text    ${LOC_INVENTORY_ITEM} >> nth=${index} >> ${LOC_ITEM_PRICE}
    RETURN    ${price}

# Bad — a keyword and a locator per catalogue item
Add Blue Widget To Cart
    Click    ${LOC_ADD_BLUE_WIDGET}
```

The second style grows one keyword and one locator for every product, and every
one of them breaks when the catalogue changes. If a test genuinely needs a
specific item, pass its name as an argument.

### Locator priority

1. `data-test=` / `data-testid=` — built for testing, immune to layout changes
2. `id=` — stable when unique
3. `text=` — good for buttons and links
4. CSS — structural
5. `xpath=` — last resort

If the application has no test attributes, ask the developers to add them. It
is a five-minute change that removes an entire category of flaky test.
[references/browser-library.md](references/browser-library.md)

### Every suite

- `Test Teardown    Close Browser`
- `Test Tags` at suite level, `[Tags]` only for what is unique to one test
- `[Documentation]` on the suite and on every test and keyword
- Never duplicate a tag between `Test Tags` and `[Tags]`

## Gotchas

Four things that bite everyone once. Read
[references/gotchas.md](references/gotchas.md) before writing `Evaluate` or
`Set Test Variable`.

- **No f-strings in `Evaluate`** — Robot resolves `${...}` before Python sees it.
  Use `"{:.2f}".format(${value})`.
- **Escape the name in `Set Test Variable`** — `Set Test Variable \${price} ${price}`.
- **`${HEADLESS}` defaults to `False`** — CI must pass `--variable HEADLESS:True`.
- **Never `Sleep`** — Browser Library auto-waits.

## Refactoring flat MCP output

`build_test_suite` from the `robotmcp` MCP server emits one flat file: inline
locators, no page objects, no BDD vocabulary. It is a starting point.

| In the flat suite | Goes to |
| --- | --- |
| Every selector string | `elements/<page>_elements.robot` as `${LOC_*}` |
| Each interaction sequence | `pages/<page>.robot` as a Title Case keyword |
| Each business step | `<app>_bdd_keywords.robot` as a lowercase sentence |
| The scenario | `tests/<feature>_test.robot` in Given/When/Then |

Do the refactor before committing. A flat suite that lands on `main` is the
seed of the sprawl this architecture exists to prevent.

## Beyond web UI

The same layering holds; only the bottom two layers change shape.

- **API tests** — `services/` over `endpoints/`: [references/api-testing.md](references/api-testing.md)
- **Mobile tests** — `screens/` over `screen_elements.robot`: [references/mobile-testing.md](references/mobile-testing.md)

The BDD layer and `tests/` are identical in all three. A test that says
`Given the user has an active subscription` should not reveal whether that was
set up through the UI, an API call, or a mobile screen.

## References

- [references/project-structure.md](references/project-structure.md) — the layers, the import chain, scaling
- [references/bdd-patterns.md](references/bdd-patterns.md) — Given/When/Then, parameterised steps, variable sharing, anti-patterns
- [references/browser-library.md](references/browser-library.md) — lifecycle, locators, keywords, waiting, assertions
- [references/naming-conventions.md](references/naming-conventions.md) — variables, keywords, files, tests, tags
- [references/gotchas.md](references/gotchas.md) — the traps, with the reason each one exists
- [references/api-testing.md](references/api-testing.md) — RequestsLibrary on the same architecture
- [references/mobile-testing.md](references/mobile-testing.md) — AppiumLibrary on the same architecture

## Templates

- [templates/element-file.md](templates/element-file.md)
- [templates/page-file.md](templates/page-file.md)
- [templates/bdd-keywords-file.md](templates/bdd-keywords-file.md)
- [templates/test-file.md](templates/test-file.md)
- [templates/service-file.md](templates/service-file.md)
