# Naming Conventions

## Variables

### Constants and configuration — UPPER_SNAKE_CASE

```robot
*** Variables ***
# URLs
${APP_URL}                  https://example.com
${API_BASE_URL}             https://api.example.com/v1

# Credentials
${VALID_USERNAME}           standard_user
${VALID_PASSWORD}           secret_sauce

# Test data defaults
${DEFAULT_FIRST_NAME}       John
${DEFAULT_LAST_NAME}        Doe

# Configuration
${TAX_RATE}                 0.08
${TIMEOUT}                  10s
${BROWSER}                  chromium
${HEADLESS}                 False
```

### Locators — `${LOC_*}` prefix

The prefix is not decoration. It makes "is this a locator?" answerable by
looking at the name, which is what lets the audit skill — and a reviewer —
catch a locator that has escaped into the wrong layer.

```robot
*** Variables ***
# Login form
${LOC_USERNAME_FIELD}       data-test=username
${LOC_PASSWORD_FIELD}       data-test=password
${LOC_LOGIN_BUTTON}         data-test=login-button

# Errors
${LOC_LOGIN_ERROR}          data-test=error
```

### Local variables — lower_snake_case

```robot
*** Keywords ***
Calculate Total
    ${subtotal}     Evaluate    ${price1} + ${price2}
    ${tax_amount}   Evaluate    round(${subtotal} * ${TAX_RATE}, 2)
    ${total}        Evaluate    round(${subtotal} + ${tax_amount}, 2)
    RETURN    ${total}
```

### Lists and dictionaries

```robot
@{VALID_BROWSERS}           chromium    firefox    webkit
&{DEFAULT_USER}             name=John    email=john@test.com    role=admin
```

## Keywords

### Page keywords — Title Case, imperative verb first

```robot
# Actions
Login With Credentials
Add Item To Cart
Navigate To Product Page

# Getters
Get Item Price By Index
Get Cart Item Count

# Verifiers
Verify Order Success
Verify Inventory Page Is Loaded
```

Start with a verb. `Product Price` is a noun and tells the reader nothing about
whether it reads, sets, or checks something.

### BDD keywords — lowercase natural language, no prefix

```robot
the user is logged in
the shopping cart is empty
the user adds the first product to the cart
the order confirmation is displayed
the error message says "${expected_message}"
```

Phrase them so they read correctly under *any* prefix. `the user navigates to
the cart` works after both `When` and `And`; `user navigates to cart` reads
badly after either.

If the project already defines keywords with explicit prefixes, follow that —
consistency beats correctness-in-the-abstract.

### Documentation

Page keywords get an imperative description. BDD keywords get a type prefix,
so a reader can see the Given/When/Then role without finding the test:

```robot
Login With Credentials
    [Documentation]    Logs into the application with the given credentials

the user is logged in
    [Documentation]    Precondition: User is authenticated and on the landing page

the user submits the order
    [Documentation]    Action: Submits the order from the checkout page

the order confirmation is displayed
    [Documentation]    Assertion: Order success message is shown
```

## Files

All `.robot` files use `snake_case`.

| File type | Pattern | Example |
| --- | --- | --- |
| Element locators | `<page>_elements.robot` | `login_page_elements.robot` |
| Page keywords | `<page>.robot` | `login_page.robot` |
| BDD keywords | `<app>_bdd_keywords.robot` | `acme_portal_bdd_keywords.robot` |
| Test suites | `<feature>_test.robot` | `checkout_flow_test.robot` |
| Shared config | `common_elements.robot` | `common_elements.robot` |

## Test case names

Title Case, stating the scenario and its expected outcome.

```robot
# Good
User Can Complete Purchase With Two Items
Sorting By Price Low To High Orders Products Ascending
Login Fails With Invalid Password

# Bad
Test 1
Purchase Test
Check Cart
```

A good test name means a failure report is readable without opening the log.

## Tags

Lowercase, hyphenated for multi-word: `e2e`, `smoke`, `product-detail`.

| Category | Examples |
| --- | --- |
| Test type | `smoke`, `regression`, `e2e`, `integration` |
| Feature area | `login`, `cart`, `checkout`, `search` |
| Priority | `critical`, `high` |
| Style | `bdd` |
| Speed | `slow` |
| Outcome | `negative` |

**Suite level (`Test Tags`)** for tags shared by every test in the file.
**Test level (`[Tags]`)** only for what is unique to one test. Never repeat a
tag in both — Robot merges them, so the duplicate is noise that makes the
suite look more tagged than it is.

Agree the vocabulary once and write it down. A suite with `e2e`, `E2E`,
`end-to-end`, and `endtoend` cannot be sliced by tag, which defeats the point.

## Formatting

- 4 spaces for indentation, never tabs
- At least 4 spaces between a keyword and its arguments — 2 is not a separator
  in Robot Framework and will be read as part of the name
- Align values in element files; they are read as a table
- Blank lines between logical groups
