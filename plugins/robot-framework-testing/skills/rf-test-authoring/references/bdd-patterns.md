# BDD Patterns in Robot Framework

## Given / When / Then

| Prefix | Purpose | Example |
| --- | --- | --- |
| **Given** | Precondition — set up the initial state | `Given the user is logged in` |
| **When** | Action — the behaviour under test | `When the user submits the order` |
| **And** | Continuation of the previous step type | `And the shopping cart is empty` |
| **Then** | Assertion — verify the outcome | `Then the confirmation page is displayed` |
| **But** | Negative continuation (rare) | `But the error count remains zero` |

## Prefixes are stripped automatically

Robot Framework strips `Given`/`When`/`Then`/`And`/`But` when matching a
keyword. One definition serves every prefix:

```robot
# Defined once, without a prefix
the user is logged in
    Open Application
    Login With Credentials

# Matches all of these
Given the user is logged in
When the user is logged in
And the user is logged in
```

**Never define the same keyword twice with different prefixes.** Two
definitions that do the same thing drift apart, and the one you did not edit is
the one the failing test used.

**Phrase for any prefix.** `the user navigates to the cart` reads correctly
after both `When` and `And`. Write the sentence so no prefix makes it
ungrammatical.

**Legacy projects** sometimes define keywords with explicit prefixes. That
still works. When extending such a project, follow its convention.

## Business language, not technical

```robot
# Good
the user adds the first product to the cart
the order total includes 8% tax
the search results contain at least 5 products

# Bad
the user clicks data-test=add-to-cart-item-1
the tax equals subtotal times 0.08 rounded to 2 decimals
the element count of css=.result-item is greater than 5
```

The test is the specification. If a product owner cannot read it, the layer has
failed at its only job.

## Parameterised steps

Embedded arguments make a sentence reusable:

```robot
*** Keywords ***
the user logs in as "${username}" with password "${password}"
    [Documentation]    Action: Attempts to log in with the given credentials
    Login With Credentials    ${username}    ${password}

the cart should contain ${count} items
    [Documentation]    Assertion: Verifies the number of items in the cart
    ${actual}    Get Cart Item Count
    Should Be Equal As Integers    ${actual}    ${count}

the login error "${expected_message}" should be displayed
    [Documentation]    Assertion: Login error matches the expected message
    Verify Login Error Message    ${expected_message}
```

Used in a test, this turns eight near-identical login tests into eight readable
lines:

```robot
When the user logs in as "locked_out_user" with password "secret_sauce"
Then the login error "Sorry, this user has been locked out." should be displayed
```

Do not over-parameterise. `the user does "${action}" on "${thing}"` is a
keyword pretending to be a scripting language; it reads worse than the three
specific sentences it replaced.

## The three shapes of a BDD keyword

**Precondition** — establishes state:

```robot
the user is logged in
    [Documentation]    Precondition: User is authenticated and on the inventory page
    Open Application
    Login With Credentials

the shopping cart is empty
    [Documentation]    Precondition: Cart starts with zero items
    ${count}    Get Cart Item Count
    IF    ${count} > 0
        Clear Cart
    END
```

**Action** — performs the behaviour:

```robot
the user completes checkout with default information
    [Documentation]    Action: Fills the checkout form and submits
    Navigate To Cart
    Start Checkout
    Fill Checkout Information
    Finish Order
```

**Assertion** — verifies, and derives its expectation from the page:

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

Note the `msg=`. When this fails at 3am in CI, the message is the whole
diagnosis.

## Sharing data between steps

Steps in one test often need to pass values along. `Set Test Variable` is the
mechanism:

```robot
the user captures the price of the first product
    [Documentation]    Action: Captures the price shown on the inventory page
    ${price}    Get First Item Price
    Set Test Variable    \${inventory_price}    ${price}

the product price in the cart should match the inventory price
    [Documentation]    Assertion: Cart price equals the previously captured price
    ${cart_price}    Get Cart Item Price
    Should Be Equal    ${cart_price}    ${inventory_price}
    ...    msg=Cart price '${cart_price}' does not match inventory price '${inventory_price}'
```

**The `\$` is required.** Without the backslash Robot resolves
`${inventory_price}` before the keyword runs, and you get an undefined-variable
error instead of a new variable. For lists: `Set Test Variable    \@{prices}    @{prices}`.

This is the pattern that makes derived expectations possible: capture in one
step, compute in another, assert against what the application actually showed.

## Organising the file

**Under ~50 keywords** — one file, grouped by feature with section comments:

```robot
# ============================================================================
# Authentication Keywords
# ============================================================================
```

**Beyond that** — split by feature with an aggregator:

```
resources/
    bdd/
        authentication_keywords.robot
        cart_keywords.robot
        checkout_keywords.robot
    <app>_bdd_keywords.robot    # imports all of bdd/*.robot
```

Tests keep importing the aggregator, so nothing in `tests/` changes.

## Test design

### One scenario per test

```robot
# Good — one behaviour, one reason to fail
User Can Add Item To Cart
    Given the user is logged in
    When the user adds the first product to the cart
    Then the cart badge should show 1 item

# Bad — a failure at step 7 tells you almost nothing
Full E2E Test
    Given the user is logged in
    When the user searches for a product
    Then search results are displayed
    When the user adds an item to the cart
    ...
```

A long chain of steps is not thorough, it is undiagnosable. When it fails you
know something is broken somewhere.

### Generic over specific

```robot
# Good — works whatever the catalogue holds
Cart Total Calculates Tax Correctly
    Given the user is logged in
    When the user captures the prices of the first two products
    And the user proceeds to checkout
    Then the cart totals should be calculated correctly

# Bad — a price change makes this fail for no real reason
Backpack And Bike Light Total Is 43.18
    Given the user is logged in
    When the user adds the backpack for 29.99
    And the user adds the bike light for 9.99
    Then the total should be 43.18
```

## Anti-patterns

1. **UI detail in a BDD keyword** — `the user clicks the green button top-right`.
   Describes the interface, not the behaviour; breaks on a restyle.
2. **Implementation leaking into a test** — `Given the database has 5 product records`.
   Now the test is coupled to storage.
3. **Over-specific steps** — `the user types "john@test.com" into the email field`.
   Say `the user registers with a valid email` and let the page layer pick one.
4. **Starting with `When`** — no `Given` means the precondition is implicit, and
   the test passes or fails depending on what ran before it.
5. **Several assertions crammed into one `Then`** — split into `Then X` / `And Y`
   so the failure names itself.
6. **A BDD keyword calling Browser Library directly** — `Click ${LOC_SUBMIT}` in
   the BDD layer. Add a page keyword.
7. **Duplicate prefixed definitions** — `Given the user is logged in` *and*
   `And the user is logged in` as two keywords.
