# Browser Library (Playwright) Patterns

## Lifecycle: Browser > Context > Page

```robot
New Browser    chromium    headless=${HEADLESS}    # browser process
New Context                                        # isolated session: cookies, storage
New Page       ${APP_URL}                          # navigates
# ... test actions ...
Close Browser                                      # closes everything
```

Each `New Context` gets its own cookies, local storage, and cache. That is test
isolation without the cost of launching another browser process.

**One page file owns this.** Usually the login or landing page, as
`Open Application`:

```robot
*** Settings ***
Library          Browser
Resource         ../elements/login_page_elements.robot
Resource         ../elements/common_elements.robot

*** Keywords ***
Open Application
    [Documentation]    Opens the browser and navigates to the application
    New Browser    chromium    headless=${HEADLESS}
    New Context
    New Page    ${APP_URL}
```

Closing happens in `Test Teardown    Close Browser` at suite level — one browser
per test, torn down whether the test passed or failed.

`${HEADLESS}` lives in `common_elements.robot` and defaults to `False` so local
runs are visible. CI overrides it with `--variable HEADLESS:True`.

## Locators

### Priority, most to least stable

1. **`data-test=` / `data-testid=`** — built for testing, immune to CSS and
   layout changes
   ```robot
   ${LOC_SUBMIT_BUTTON}    data-test=submit-button
   ```
2. **`id=`** — stable when unique
   ```robot
   ${LOC_EMAIL_FIELD}      id=email
   ```
3. **`text=`** — good for buttons and links
   ```robot
   ${LOC_CHECKOUT}         text=Checkout
   ```
4. **CSS** — structural
   ```robot
   ${LOC_PRICE_LIST}       .product-price
   ```
5. **`xpath=`** — last resort, when CSS cannot express the query
   ```robot
   ${LOC_ROW_BY_CHILD}     xpath=//tr[.//span[text()='Overdue']]
   ```

If the application has no test attributes, ask the developers to add them. It is
a small change that removes a whole category of flaky test, and it is far
cheaper than maintaining XPath expressions against someone else's markup.

### Chaining with `>>`

Descendant selection, and the way to reach the nth of a repeated element:

```robot
Get Text    ${LOC_CART_ITEM} >> ${LOC_CART_ITEM_PRICE}
Get Text    ${LOC_INVENTORY_ITEM} >> nth=0 >> ${LOC_ITEM_PRICE}
Get Text    ${LOC_INVENTORY_ITEM} >> nth=${index} >> ${LOC_ITEM_PRICE}
```

`nth=` composes with the element-level locators you already have, which is what
lets a page keyword be index-parameterised without a locator per row.

### What to avoid

- CSS classes used for styling — they change on a restyle
- Deep chains — `.container > .row > .col > .card > .card-body > button`
- `:nth-child()` baked into a locator variable — it breaks when list order
  changes; pass the index as an argument instead
- Anything matching on user-visible copy that marketing might reword, unless
  the copy *is* what you are asserting

## Common keywords

Browser Library's names differ from SeleniumLibrary's. These are the ones people
get wrong:

| Do | Not |
| --- | --- |
| `Fill Text` | `Input Text` |
| `Click` | `Click Element` |
| `Get Text` | `Get Element Text` |
| `Get Element Count` | `Get Matching Xpath Count` |
| `Select Options By` | `Select From List By Value` |

### Input

```robot
Fill Text     ${LOC_USERNAME_FIELD}    ${username}
Clear Text    ${LOC_SEARCH_FIELD}
Type Text     ${LOC_SEARCH_FIELD}      ${term}    delay=50ms   # when the app listens per-keystroke
```

### Clicking

```robot
Click    ${LOC_LOGIN_BUTTON}
Click    ${LOC_MENU_ITEM}    button=right
Click    ${LOC_LINK}         force=True        # skips actionability checks — a smell, use sparingly
```

### Reading

```robot
${text}     Get Text         ${LOC_PRODUCT_NAME}
${value}    Get Attribute    ${LOC_INPUT}       value
${count}    Get Element Count    ${LOC_INVENTORY_ITEM}
```

### Dropdowns

```robot
Select Options By    ${LOC_SORT_DROPDOWN}       value    lohi
Select Options By    ${LOC_COUNTRY_DROPDOWN}    label    United States
Select Options By    ${LOC_MONTH_DROPDOWN}      index    3
```

Prefer `value` over `label` — option labels are user-visible copy and change;
values usually do not.

### Collections of elements

```robot
# Good — count-driven, works with any number of items
Get All Displayed Prices
    [Documentation]    Returns the prices of every displayed product as numbers,
    ...                in the order they appear on the page
    ${count}    Get Product Count
    @{prices}   Create List
    FOR    ${index}    IN RANGE    ${count}
        ${price_text}    Get Item Price By Index    ${index}
        ${price}         Evaluate    float("${price_text}".replace("$", ""))
        Append To List    ${prices}    ${price}
    END
    RETURN    ${prices}

# Bad — hardcoded positions
${price1}    Get Text    .item:nth-child(1) .price
${price2}    Get Text    .item:nth-child(2) .price
```

The good version is what makes `the products should be ordered by price from low
to high` possible without knowing how many products exist.

## Waiting

**Browser Library auto-waits.** Every interaction waits for the element to be
actionable first. `Sleep` is almost always wrong:

```robot
# Wrong — slow when it works, still flaky when it does not
Click    ${LOC_SUBMIT}
Sleep    2s
Get Text    ${LOC_RESULT}

# Right — Playwright waits
Click    ${LOC_SUBMIT}
Get Text    ${LOC_RESULT}
```

Explicit waits are for state changes that are not tied to an interaction:

```robot
Wait For Elements State    ${LOC_LOADING_SPINNER}    hidden     timeout=10s
Wait For Elements State    ${LOC_SUCCESS_MESSAGE}    visible    timeout=5s
Wait For Elements State    ${LOC_PAGE_TITLE}         visible    timeout=10s
```

A `Wait For Elements State ... visible` at the top of a `Verify ... Is Loaded`
keyword is good practice — it turns "the assertion raced the page load" into a
clear timeout with a named element.

Timeouts:

```robot
Set Browser Timeout    10s              # global, in setup
Click    ${LOC_SLOW_BUTTON}    timeout=15s   # per action
```

## Assertions

Browser Library getters take an optional assertion, which produces a better
failure message than a separate `Should Be Equal`:

```robot
Get Text    ${LOC_HEADER}     ==             Welcome
Get Text    ${LOC_MESSAGE}    contains       successfully
Get Url                       contains       /dashboard
Get Element States   ${LOC_MODAL}     contains       visible
Get Element States   ${LOC_SPINNER}   not contains   visible
```

Use plain Robot assertions when you are comparing two values you computed:

```robot
Should Be Equal As Numbers    ${actual_total}    ${expected_total}
...    msg=Cart sum '${actual_total}' does not match expected '${expected_total}'
```

Always add `msg=` on a derived comparison. Two bare numbers in a failure report
do not say which was which.

## Screenshots

```robot
Take Screenshot
Take Screenshot    filename=login_error
```

Failure screenshots are embedded in `log.html` automatically, which is usually
enough to diagnose a CI failure without reproducing it.

## Keyboard

```robot
Keyboard Key    press    Enter
Keyboard Key    press    Tab
Keyboard Key    press    Control+a
Keyboard Key    press    Meta+c        # Cmd+C on macOS
```
