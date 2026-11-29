# Element File Template

**Location:** `resources/elements/<page>_elements.robot`

```robot
*** Settings ***
Documentation    Element locators for <Page Name>

*** Variables ***
# Page structure
${LOC_PAGE_TITLE}               data-test=title
${LOC_ITEM_LIST}                data-test=inventory-list
${LOC_ITEM}                     data-test=inventory-item

# Item details
${LOC_ITEM_NAME}                data-test=inventory-item-name
${LOC_ITEM_PRICE}               data-test=inventory-item-price

# Navigation
${LOC_CART_LINK}                data-test=shopping-cart-link
```

## Rules

- **`*** Variables ***` only.** No `*** Keywords ***`. If you are writing logic
  here, it belongs in `pages/`.
- **No `Library` imports.** Only `Documentation` in Settings.
- **Every locator uses `${LOC_*}`**, UPPER_SNAKE_CASE. The prefix is what makes
  a stray locator visible in the wrong layer.
- **One file per page** or major component.
- **Group with comments** and align values — this file is read as a table.

## Locator priority

1. `data-test=` / `data-testid=` — most stable
2. `id=` — stable when unique
3. `text=` — buttons and links
4. `.css-class` — structural
5. `xpath=` — last resort

## Business constants belong here too

Not everything in an element file is a selector. Values that are facts about
the application — option codes, status values, labels you assert on — live here
and legitimately travel up to the BDD layer through the import chain:

```robot
# Sort option values (confirmed against the live <option> tags)
${SORT_NAME_ASC}                az
${SORT_PRICE_ASC}               lohi
${SORT_PRICE_DESC}              hilo

# Sort option labels
${SORT_LABEL_PRICE_ASC}         Price (low to high)
${SORT_LABEL_PRICE_DESC}        Price (high to low)
```

The comment matters: record *how* you know `lohi` is right. A value confirmed
against the live page is a different thing from a value someone guessed.

## Do not create a locator per data record

```robot
# Bad — one locator per catalogue item, all of which break together
${LOC_ADD_BLUE_WIDGET}          data-test=add-to-cart-blue-widget
${LOC_ADD_RED_WIDGET}           data-test=add-to-cart-red-widget

# Good — one locator, and the page keyword takes an index or a name
${LOC_ITEM}                     data-test=inventory-item
${LOC_ADD_BUTTON}               data-test^=add-to-cart
```

## `common_elements.robot`

Shared configuration, not locators:

```robot
*** Settings ***
Documentation    Common variables shared across all pages

*** Variables ***
# Application URLs
${APP_URL}                      https://example.com/

# Credentials
${VALID_USERNAME}               standard_user
${VALID_PASSWORD}               secret_sauce

# Configuration
${HEADLESS}                     False
${TAX_RATE}                     0.08
```

`${HEADLESS}` defaults to `False` so local runs are visible. CI overrides it
with `--variable HEADLESS:True`.

**Real credentials do not belong in a committed file.** Read them from the
environment instead:

```robot
${VALID_PASSWORD}               %{APP_TEST_PASSWORD}
```

Demo-application credentials that are already public — like a sample shop's
`standard_user` — are fine as literals.
