# API Testing on the Same Architecture

RequestsLibrary instead of Browser Library. The layering does not change — only
what the bottom two layers contain.

```
tests/                                 business language only — identical to web
resources/
  <app>_bdd_keywords.robot             Given/When/Then vocabulary — identical
  services/                            Layer 2: request/response keywords
    orders_service.robot
  endpoints/                           Layer 1: paths, headers, payload shapes
    orders_endpoints.robot
    common_endpoints.robot             ${API_BASE_URL}, auth config
```

`services/` maps to `pages/`; `endpoints/` maps to `elements/`. Same one-way
dependency: `tests/ → bdd → services/ → endpoints/`.

## Install

```
robotframework-requests>=0.9,<1.0
jsonschema>=4.0,<5.0        # only if you assert against schemas
```

## Layer 1 — Endpoints

Data only, exactly like an element file. The naming prefix is `${EP_*}` rather
than `${LOC_*}` so the audit can tell them apart.

```robot
*** Settings ***
Documentation    Endpoint paths and payload shapes for the Orders API

*** Variables ***
# Paths — relative to ${API_BASE_URL}
${EP_ORDERS}                /orders
${EP_ORDER_BY_ID}           /orders/{id}
${EP_ORDER_ITEMS}           /orders/{id}/items

# Headers
&{HDR_JSON}                 Content-Type=application/json    Accept=application/json

# Status codes worth naming
${STATUS_CREATED}           201
${STATUS_UNPROCESSABLE}     422
```

`common_endpoints.robot` holds `${API_BASE_URL}`, the session alias, and
timeout configuration — the API equivalent of `common_elements.robot`.

## Layer 2 — Services

One file per resource or bounded context. Session lifecycle lives in exactly one
of them, the way `Open Application` does for the browser.

```robot
*** Settings ***
Documentation    Keywords for the Orders API
Library          RequestsLibrary
Library          Collections
Library          String
Resource         ../endpoints/orders_endpoints.robot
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

### Return the response, not a fragment

Service keywords return the whole response object. The BDD layer decides what
matters — status for one scenario, a body field for another. A keyword that
returns only `response.json()["id"]` cannot be used by a test that asserts on
the status code, and you end up with two keywords doing one request.

### `expected_status=any`

RequestsLibrary raises on a non-2xx by default. That makes negative tests
impossible to write, because the request fails before your assertion runs. Use
`expected_status=any` in the service layer and assert on the status in the BDD
layer, where the test can say what it expects.

## Layer 3 — BDD keywords

Identical in shape to the web version. Business language, no HTTP vocabulary.

```robot
*** Settings ***
Documentation    BDD keywords for the Orders API
Resource         services/orders_service.robot

*** Keywords ***
the client is authenticated
    [Documentation]    Precondition: An authenticated API session exists
    ${token}    Fetch Access Token    ${API_USERNAME}    ${API_PASSWORD}
    Open API Session    ${token}

the client submits an order for ${quantity} units
    [Documentation]    Action: Creates an order with the given quantity
    ${payload}     Create Dictionary    sku=${DEFAULT_SKU}    quantity=${quantity}
    ${response}    Create Order    ${payload}
    Set Test Variable    \${last_response}    ${response}

the order should be created successfully
    [Documentation]    Assertion: The API reports the order was created
    Should Be Equal As Integers    ${last_response.status_code}    ${STATUS_CREATED}
    ...    msg=Expected ${STATUS_CREATED}, got ${last_response.status_code}: ${last_response.text}

the response should be rejected as unprocessable
    [Documentation]    Assertion: The API rejects the request with 422
    Should Be Equal As Integers    ${last_response.status_code}    ${STATUS_UNPROCESSABLE}
```

Note `${last_response.text}` in the failure message. A bare "expected 201, got
422" costs you a debugging round trip; the body usually names the field that
was wrong.

## Tests

Indistinguishable from a UI test at this level, which is the point:

```robot
*** Settings ***
Documentation    Verifies order creation rules on the Orders API.
Resource         ../resources/acme_bdd_keywords.robot
Test Tags        api    bdd    orders

*** Test Cases ***
Client Can Submit A Valid Order
    [Documentation]    Verifies a well-formed order is accepted.
    [Tags]    smoke
    Given the client is authenticated
    When the client submits an order for 3 units
    Then the order should be created successfully

Order With Zero Quantity Is Rejected
    [Documentation]    Verifies the API rejects a zero-quantity order.
    [Tags]    negative
    Given the client is authenticated
    When the client submits an order for 0 units
    Then the response should be rejected as unprocessable
```

**No `Test Teardown    Close Browser`** — there is no browser. If the suite
creates data, teardown should clean it up instead.

## Asserting on response bodies

```robot
# A single field
${body}    Set Variable    ${last_response.json()}
Should Be Equal    ${body}[status]    confirmed

# Nested, with Collections
${items}    Get From Dictionary    ${body}    items
Length Should Be    ${items}    3

# Against a schema — catches shape changes a field check misses
${schema}    Load JSON From File    ${CURDIR}/../schemas/order.json
Validate Json    ${schema}    ${body}
```

Schema assertions are worth it on responses that other teams consume. A field
check passes happily while a producer renames three fields you did not assert
on.

## Derive expectations here too

The rule survives the change of protocol:

```robot
# Good — round-trips what the API returned
the fetched order should match the submitted order
    ${created}    Set Variable    ${last_response.json()}
    ${fetched}    Get Order By Id    ${created}[id]
    Should Be Equal    ${fetched.json()}[quantity]    ${created}[quantity]

# Bad — asserts against a record someone will eventually delete
Should Be Equal    ${body}[id]    ORD-00042
```

## Mixing API and UI in one suite

Common and useful: set state up over the API, assert on it through the UI.

```robot
Given an order exists for 3 units          # API — fast, reliable
And the user is logged in                  # UI
When the user opens the order history      # UI
Then the order should be listed with 3 units
```

Keep them in separate resource trees (`services/` and `pages/`) and let the BDD
layer be the only place they meet. That layer is exactly where the seam belongs
— a test should not reveal which mechanism set its precondition up.
