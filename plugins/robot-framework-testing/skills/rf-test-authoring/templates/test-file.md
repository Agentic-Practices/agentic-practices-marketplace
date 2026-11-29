# Test File Template

**Location:** `tests/<feature>_test.robot`

```robot
*** Settings ***
Documentation    <What this suite validates, and why it matters>
Resource         ../resources/<app>_bdd_keywords.robot
Test Tags        e2e    bdd    <feature>
Test Teardown    Close Browser

*** Test Cases ***
<Descriptive Test Name>
    [Documentation]    <The scenario, in a sentence or two>
    [Tags]    smoke
    Given <precondition>
    When <action>
    And <additional action>
    Then <expected outcome>
```

## Rules

- **Import only the BDD keywords resource.** No `Library` imports — libraries
  belong in resource files.
- **`Test Teardown    Close Browser`** at suite level, not per test.
- **`Test Tags`** for what every test in the file shares; **`[Tags]`** only for
  what is unique to one test. Never both.
- **`[Documentation]`** on the suite and on every test.
- **Given/When/And/Then throughout.**
- **Test names in Title Case**, stating the scenario and its outcome.

If you find yourself wanting to write anything that is not a Given/When/Then
line, the sentence you need is missing from the BDD layer. Add it there.

## Example: derived assertion

```robot
*** Settings ***
Documentation    Verifies that product pricing remains consistent
...              between the listing page and the shopping cart.
Resource         ../resources/acme_bdd_keywords.robot
Test Tags        e2e    bdd    cart    pricing
Test Teardown    Close Browser

*** Test Cases ***
Product Price Should Be The Same In Cart As On Listing Page
    [Documentation]    Captures the price of a product on the listing page,
    ...                adds it to the cart, and verifies the cart shows the same price.
    [Tags]    smoke
    Given the user is logged in
    When the user captures the price of the first product
    And the user adds the first product to the cart
    And the user navigates to the cart
    Then the product price in the cart should match the inventory price
```

Nothing here names a product or a price. The test still passes after the
catalogue changes, because the expectation is captured from the page at run
time.

## Example: parameterised steps across many cases

```robot
*** Settings ***
Documentation    Verifies all login possibilities shown on the login page.
Resource         ../resources/acme_bdd_keywords.robot
Test Tags        e2e    bdd    login
Test Teardown    Close Browser

*** Test Cases ***
Standard User Can Log In Successfully
    [Documentation]    Verifies a standard user reaches the landing page.
    [Tags]    smoke
    Given the user is on the login page
    When the user logs in as "standard_user" with password "secret_sauce"
    Then the landing page should be displayed

Locked Out User Should See Locked Out Error
    [Documentation]    Verifies a locked-out user is blocked with an explanation.
    [Tags]    negative
    Given the user is on the login page
    When the user logs in as "locked_out_user" with password "secret_sauce"
    Then the login error "Sorry, this user has been locked out." should be displayed

Login With Invalid Password Should Show Error
    [Documentation]    Verifies an incorrect password shows a mismatch error.
    [Tags]    negative
    Given the user is on the login page
    When the user logs in as "standard_user" with password "wrong_password"
    Then the login error "Username and password do not match any user" should be displayed
```

Two parameterised BDD keywords cover every case. Without them this is eight
near-identical keywords.

## Example: state changes verified twice in one test

Occasionally a scenario genuinely needs a second When/Then — when the point is
that the action can be *repeated*, not just performed:

```robot
Switching Between Price Sort Orders Reverses The Product List
    [Documentation]    Applies both price sort orders in the same session and
    ...                verifies the list re-orders each time, confirming the sort
    ...                is re-applied rather than cached from the first selection.
    Given the user is logged in
    When the user sorts the products by price from low to high
    Then the products should be ordered by price from low to high
    When the user sorts the products by price from high to low
    Then the products should be ordered by price from high to low
```

This is not the "long chain" anti-pattern — there is one behaviour under test
and the second cycle is the assertion. The distinction: could you delete the
second When/Then and still be testing the same thing? Here, no.

## Tag strategy

```robot
*** Settings ***
Test Tags    e2e    bdd    cart        # every test in this file gets these

*** Test Cases ***
Test One
    [Tags]    smoke                    # → e2e, bdd, cart, smoke
Test Two
    [Tags]    negative                 # → e2e, bdd, cart, negative
```

| Tag | When |
| --- | --- |
| `e2e` | Full end-to-end workflow |
| `smoke` | Quick sanity check — the CI push set |
| `bdd` | Given/When/Then format |
| `<feature>` | `cart`, `login`, `checkout`, `search` |
| `negative` | Error and failure scenarios |
| `slow` | Deliberately excluded when speed matters |

Agree the vocabulary once and write it down. A suite carrying `e2e`, `E2E`, and
`end-to-end` cannot be sliced by tag, which is the only reason to tag at all.

## API and mobile suites

Same structure, different teardown:

- API: no browser — drop `Test Teardown    Close Browser`; clean up created data
  instead if the suite writes any
- Mobile: `Test Teardown    Close Application`

The Given/When/Then lines are identical. A reader should not be able to tell
which mechanism runs underneath.
