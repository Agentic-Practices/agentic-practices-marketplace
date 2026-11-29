# Service File Template (API)

**Location:** `resources/services/<service>.robot`

The API equivalent of a page file. Its element-layer counterpart is
`resources/endpoints/<service>_endpoints.robot`.

```robot
*** Settings ***
Documentation    Keywords for the <Service Name> API
Library          RequestsLibrary
Library          Collections
Library          String
Resource         ../endpoints/<service>_endpoints.robot
Resource         ../endpoints/common_endpoints.robot

*** Keywords ***
Open API Session
    [Documentation]    Creates the HTTP session used by every request
    [Arguments]    ${token}=${EMPTY}
    ${headers}    Create Dictionary    &{HDR_JSON}
    IF    "${token}" != "${EMPTY}"
        Set To Dictionary    ${headers}    Authorization=Bearer ${token}
    END
    Create Session    ${API_SESSION}    ${API_BASE_URL}    headers=${headers}

Create Order
    [Documentation]    POSTs a new order and returns the full response
    [Arguments]    ${payload}
    ${response}    POST On Session    ${API_SESSION}    ${EP_ORDERS}
    ...    json=${payload}    expected_status=any
    RETURN    ${response}

Get Order By Id
    [Documentation]    Fetches a single order by its identifier
    [Arguments]    ${order_id}
    ${path}        Replace String    ${EP_ORDER_BY_ID}    {id}    ${order_id}
    ${response}    GET On Session    ${API_SESSION}    ${path}    expected_status=any
    RETURN    ${response}
```

## Rules

- **`Library    RequestsLibrary`** always.
- **`Resource`** its own endpoint file plus `common_endpoints.robot`.
- **One file per resource** or bounded context.
- **Title Case imperative verb phrases**, same as page keywords.
- **Session lifecycle lives in exactly one service file**, the way
  `Open Application` does for the browser.
- **Never build a URL from a literal.** Paths come from the endpoint file.

## Return the whole response

```robot
# Good — the BDD layer decides what matters
Create Order
    [Arguments]    ${payload}
    ${response}    POST On Session    ${API_SESSION}    ${EP_ORDERS}
    ...    json=${payload}    expected_status=any
    RETURN    ${response}

# Bad — unusable by a test that asserts on the status code
Create Order
    [Arguments]    ${payload}
    ${response}    POST On Session    ${API_SESSION}    ${EP_ORDERS}    json=${payload}
    RETURN    ${response.json()}[id]
```

The second version forces a second keyword the moment someone writes a negative
test, and now one request has two implementations.

## `expected_status=any`

RequestsLibrary raises on a non-2xx by default, so the request fails before
your assertion runs — which makes negative tests impossible to write.

Set `expected_status=any` in the service layer and assert on the status in the
BDD layer, where the test can say what it expects:

```robot
the response should be rejected as unprocessable
    [Documentation]    Assertion: The API rejects the request with 422
    Should Be Equal As Integers    ${last_response.status_code}    ${STATUS_UNPROCESSABLE}
    ...    msg=Expected ${STATUS_UNPROCESSABLE}, got ${last_response.status_code}: ${last_response.text}
```

Include `${last_response.text}` in the message. "Expected 201, got 422" costs a
debugging round trip; the body usually names the offending field.

## The endpoint file

```robot
*** Settings ***
Documentation    Endpoint paths and payload shapes for the Orders API

*** Variables ***
# Paths — relative to ${API_BASE_URL}
${EP_ORDERS}                /orders
${EP_ORDER_BY_ID}           /orders/{id}

# Headers
&{HDR_JSON}                 Content-Type=application/json    Accept=application/json

# Named status codes
${STATUS_CREATED}           201
${STATUS_UNPROCESSABLE}     422
```

`common_endpoints.robot` holds `${API_BASE_URL}`, `${API_SESSION}`, and timeout
configuration — the API equivalent of `common_elements.robot`.

Read credentials from the environment, never from a committed literal:

```robot
${API_PASSWORD}             %{API_TEST_PASSWORD}
```

## Cleaning up

An API suite that creates data should remove it. Robot's teardown runs whether
the test passed or failed:

```robot
*** Settings ***
Test Teardown    Delete Created Orders
```

```robot
Delete Created Orders
    [Documentation]    Removes any orders created during the test
    ${ids}    Get Variable Value    ${created_order_ids}    ${EMPTY}
    IF    "${ids}" != "${EMPTY}"
        FOR    ${id}    IN    @{ids}
            Delete Order By Id    ${id}
        END
    END
```

A suite that leaves records behind eventually fails on a listing assertion, and
the cause looks like a product bug.
