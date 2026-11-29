# BDD Keywords File Template

**Location:** `resources/<app>_bdd_keywords.robot`

```robot
*** Settings ***
Documentation    BDD keywords for <Application Name> test automation
Resource         pages/login_page.robot
Resource         pages/inventory_page.robot
Resource         pages/cart_page.robot

*** Keywords ***
# ============================================================================
# Authentication Keywords
# ============================================================================

the user is logged in
    [Documentation]    Precondition: User is authenticated and on the landing page
    Open Application
    Login With Credentials

the user is on the login page
    [Documentation]    Precondition: Browser is open on the login page
    Open Application

the user logs in as "${username}" with password "${password}"
    [Documentation]    Action: Attempts to log in with the given credentials
    Login With Credentials    ${username}    ${password}

the login error "${expected_message}" should be displayed
    [Documentation]    Assertion: Login error matches the expected message
    Verify Login Error Message    ${expected_message}

# ============================================================================
# Cart Keywords
# ============================================================================

the user captures the price of the first product
    [Documentation]    Action: Captures the price shown on the listing page
    ${price}    Get Item Price By Index    0
    Set Test Variable    \${inventory_price}    ${price}

the user navigates to the cart
    [Documentation]    Action: Opens the shopping cart page
    Navigate To Cart

# ============================================================================
# Verification Keywords
# ============================================================================

the product price in the cart should match the inventory price
    [Documentation]    Assertion: Cart price equals the previously captured price
    ${cart_price}    Get Cart Item Price
    Should Be Equal    ${cart_price}    ${inventory_price}
    ...    msg=Cart price '${cart_price}' does not match inventory price '${inventory_price}'
```

## Rules

- **Import page files only.** Not element files, not `Library    Browser`.
- **Define keywords without BDD prefixes** — Robot strips
  `Given`/`When`/`Then`/`And`/`But` automatically. One definition serves all.
- **Phrase for any prefix.** `the user navigates to the cart` reads correctly
  after both `When` and `And`.
- **Never define the same keyword twice** with different prefixes.
- **`[Documentation]` on every keyword**, prefixed `Precondition:`, `Action:`,
  or `Assertion:` so the role is visible without finding the test.
- **No Browser Library calls here.** `Click` in this file means a page keyword
  is missing.
- **Group by feature** with section comment banners.

## What may and may not travel up from `elements/`

You may **use** an element-file variable that arrives transitively through a
page import. You may not **`Resource`-import** the element file.

```robot
*** Settings ***
Resource         pages/inventory_page.robot     # imports elements/inventory_page_elements.robot

*** Keywords ***
the user sorts the products by price from low to high
    [Documentation]    Action: Selects the "Price (low to high)" sort option
    Sort Products By    ${SORT_PRICE_ASC}       # legitimate — a business fact
```

Robot resolves resource variables globally through the import chain, so this
works. The alternative — retyping `lohi` as a literal here — puts the same fact
in two files.

**The line:** business constants (`${SORT_PRICE_ASC}`, `${STATUS_APPROVED}`) may
travel up. Selectors (`${LOC_*}`) may not. A `${LOC_*}` reference in this file
is a real violation — add a page keyword instead.

## Sharing data between steps

```robot
the user captures the prices of the first two products
    [Documentation]    Action: Captures the prices of the first two products
    ${price1}    Get Item Price By Index    0
    ${price2}    Get Item Price By Index    1
    Set Test Variable    \${first_product_price}     ${price1}
    Set Test Variable    \${second_product_price}    ${price2}

the sum of cart item prices should equal the expected total
    [Documentation]    Assertion: The sum of both cart prices matches the total
    ...                calculated from the previously captured inventory prices
    ${actual_sum}         Calculate Sum Of Cart Item Prices
    ${expected_price1}    Parse Price    ${first_product_price}
    ${expected_price2}    Parse Price    ${second_product_price}
    ${expected_sum}       Evaluate    ${expected_price1} + ${expected_price2}
    Should Be Equal As Numbers    ${actual_sum}    ${expected_sum}
    ...    msg=Cart sum '${actual_sum}' does not match expected sum '${expected_sum}'
```

The `\$` in `Set Test Variable` is required — it creates the variable instead of
resolving it. The `msg=` is required in spirit: two bare numbers in a CI failure
report do not say which was which.

## Derived assertions

```robot
the products should be ordered by price from low to high
    [Documentation]    Assertion: Displayed prices are in ascending order.
    ...                The expectation is derived from the prices the page showed,
    ...                so it survives any catalogue or price change.
    ${prices}      Get All Displayed Prices
    ${expected}    Evaluate    sorted(${prices})
    Should Be Equal    ${prices}    ${expected}
    ...    msg=Displayed prices ${prices} are not in ascending order
```

Never `Should Be Equal    ${total}    $49.66`. A test pinned to today's data
fails on a catalogue change and teaches the team to edit expected values without
checking whether the maths was right.

## Scaling past ~50 keywords

Split by feature, keep an aggregator so nothing in `tests/` changes:

```
resources/
    bdd/
        authentication_keywords.robot
        cart_keywords.robot
        checkout_keywords.robot
    <app>_bdd_keywords.robot
```

```robot
*** Settings ***
Documentation    BDD keywords aggregator for <Application Name>
Resource         bdd/authentication_keywords.robot
Resource         bdd/cart_keywords.robot
Resource         bdd/checkout_keywords.robot
```

## Projects that already use explicit prefixes

Some suites define keywords with the prefix baked in:

```robot
Given the user is logged in
    [Documentation]    BDD Given: User is logged in
    Login With Credentials
```

That still works. **Follow the existing convention** rather than mixing two
styles — a suite written two ways is worse than a suite written one imperfect
way. Its cost shows up when a step needs `Given` in one test and `And` in
another; if the team wants to move to the prefix-free style, do it as a
deliberate refactor, not incidentally while adding a test.
