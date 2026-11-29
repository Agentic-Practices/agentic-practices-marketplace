# Page File Template

**Location:** `resources/pages/<page>.robot`

```robot
*** Settings ***
Documentation    Keywords for <Page Name> functionality
Library          Browser
Resource         ../elements/<page>_elements.robot

*** Keywords ***
Verify <Page Name> Is Loaded
    [Documentation]    Verifies the page has loaded successfully
    Wait For Elements State    ${LOC_PAGE_TITLE}    visible    timeout=10s
    ${title}    Get Text    ${LOC_PAGE_TITLE}
    Should Be Equal    ${title}    <Expected Title>
```

## Rules

- **`Library    Browser`** always.
- **`Resource`** its own element file. Add `common_elements.robot` only if you
  reference its variables.
- **Extra libraries** (`Collections`, `String`) only when actually used.
- **Title Case imperative verb phrases** — `Get Cart Item Price`, not `Cart Price`.
- **`[Documentation]` on every keyword.**
- **`RETURN`**, not the deprecated `[Return]`.
- **One atomic interaction per keyword**, or one meaningful composite.
- **Never reference another page's locators.** Two pages means two page keywords
  called in sequence from the BDD layer.

## Example: login page — and the browser lifecycle

Exactly one page file opens the browser. Usually this one.

```robot
*** Settings ***
Documentation    Keywords for Login Page functionality
Library          Browser
Resource         ../elements/login_page_elements.robot
Resource         ../elements/common_elements.robot

*** Keywords ***
Open Application
    [Documentation]    Opens the browser and navigates to the application
    New Browser    chromium    headless=${HEADLESS}
    New Context
    New Page    ${APP_URL}

Login With Credentials
    [Documentation]    Logs into the application with given credentials
    [Arguments]    ${username}=${VALID_USERNAME}    ${password}=${VALID_PASSWORD}
    Fill Text    ${LOC_USERNAME_FIELD}    ${username}
    Fill Text    ${LOC_PASSWORD_FIELD}    ${password}
    Click    ${LOC_LOGIN_BUTTON}

Verify Login Error Message
    [Documentation]    Verifies the login error message matches expected text
    [Arguments]    ${expected_message}
    Wait For Elements State    ${LOC_LOGIN_ERROR}    visible    timeout=5s
    ${actual}    Get Text    ${LOC_LOGIN_ERROR}
    Should Be Equal    ${actual}    ${expected_message}
```

Default arguments (`${username}=${VALID_USERNAME}`) let the same keyword serve
the happy path with no arguments and negative tests with explicit ones.

## Example: parameterised over identity

This is the pattern that keeps a page object from growing one keyword per data
record.

```robot
*** Settings ***
Documentation    Keywords for Inventory Page functionality
Library          Browser
Library          Collections
Resource         ../elements/inventory_page_elements.robot

*** Keywords ***
Get Item Price By Index
    [Documentation]    Gets the price text of an inventory item by zero-based index
    [Arguments]    ${index}
    ${price}    Get Text    ${LOC_ITEM} >> nth=${index} >> ${LOC_ITEM_PRICE}
    RETURN    ${price}

Get Product Count
    [Documentation]    Gets the number of products currently displayed
    ${count}    Get Element Count    ${LOC_ITEM}
    RETURN    ${count}

Get All Displayed Prices
    [Documentation]    Returns the prices of every displayed product as numbers,
    ...                in the order they appear on the page
    ${count}     Get Product Count
    @{prices}    Create List
    FOR    ${index}    IN RANGE    ${count}
        ${price_text}    Get Item Price By Index    ${index}
        ${price}         Evaluate    float("${price_text}".replace("$", ""))
        Append To List    ${prices}    ${price}
    END
    RETURN    ${prices}

Sort Products By
    [Documentation]    Selects a sort option by its option value (az, za, lohi, hilo)
    [Arguments]    ${sort_value}
    Wait For Elements State    ${LOC_SORT_DROPDOWN}    visible    timeout=10s
    Select Options By    ${LOC_SORT_DROPDOWN}    value    ${sort_value}
```

`Get All Displayed Prices` is what makes a derived assertion possible: the BDD
layer can check the list is sorted without knowing how many products exist or
what they cost.

## The four keyword shapes

```robot
# Getter — reads and returns, asserts nothing
Get Product Name
    [Documentation]    Gets the product name text
    ${name}    Get Text    ${LOC_ITEM_NAME}
    RETURN    ${name}

# Action — changes state, returns nothing
Add Item To Cart By Index
    [Documentation]    Adds the item at the given index to the cart
    [Arguments]    ${index}
    Click    ${LOC_ITEM} >> nth=${index} >> ${LOC_ADD_BUTTON}

# Navigation
Navigate To Cart
    [Documentation]    Navigates to the shopping cart page
    Click    ${LOC_CART_LINK}

# Verification — waits, then asserts
Verify Page Is Loaded
    [Documentation]    Verifies the page has loaded by checking a key element
    Wait For Elements State    ${LOC_PAGE_TITLE}    visible    timeout=10s
```

Keep getters and verifiers separate. A getter that also asserts cannot be
reused by a test that wants to compute something from the value.

## Calculations belong here, not in the BDD layer

```robot
Parse Price
    [Documentation]    Removes the currency symbol and returns a number
    [Arguments]    ${price_text}
    ${price}    Evaluate    float("${price_text}".replace("$", ""))
    RETURN    ${price}
```

Remember: no f-strings in `Evaluate` — Robot resolves `${...}` before Python
sees the expression.
