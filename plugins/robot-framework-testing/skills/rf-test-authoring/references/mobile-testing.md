# Mobile Testing on the Same Architecture

AppiumLibrary instead of Browser Library.

**Read this first:** the web and API guidance in this skill comes from a working
reference implementation. This page does not — it is the same architecture
applied to Appium by analogy. The layering holds; treat the specific keyword
choices as a starting point and adjust to what your app and Appium version
actually need.

```
tests/                                 business language only — identical
resources/
  <app>_bdd_keywords.robot             Given/When/Then vocabulary — identical
  screens/                             Layer 2: screen action keywords
    login_screen.robot
  elements/                            Layer 1: locators
    login_screen_elements.robot
    common_elements.robot              capabilities, app path, credentials
```

`screens/` maps to `pages/`. Everything else is the same, including the
`${LOC_*}` prefix.

## Install

```
robotframework-appiumlibrary>=2.0,<3.0
```

This also needs an Appium server running and a device or emulator available.
That infrastructure is the hard part of mobile automation, and it is outside
what this skill can set up for you.

## Layer 1 — Elements and capabilities

Locator priority, most to least stable:

1. **`accessibility_id=`** — the mobile equivalent of `data-test`. Ask the
   developers to set `accessibilityIdentifier` (iOS) / `contentDescription`
   (Android). Same argument as `data-test` on the web, and the same payoff.
2. **`id=`** — resource-id on Android, name on iOS
3. **`class=`** — the widget type; only useful combined with something else
4. **`xpath=`** — last resort, and slower on mobile than on the web

```robot
*** Settings ***
Documentation    Element locators for the Login screen

*** Variables ***
${LOC_USERNAME_FIELD}       accessibility_id=login_username
${LOC_PASSWORD_FIELD}       accessibility_id=login_password
${LOC_SIGN_IN_BUTTON}       accessibility_id=login_submit
${LOC_ERROR_BANNER}         accessibility_id=login_error
```

Capabilities belong in `common_elements.robot`, kept as variables so a CI run
can override them:

```robot
*** Variables ***
${APPIUM_URL}               http://localhost:4723
${PLATFORM_NAME}            Android
${PLATFORM_VERSION}         14
${DEVICE_NAME}              Pixel_7_API_34
${APP_PATH}                 ${CURDIR}/../../builds/app-debug.apk
${AUTOMATION_NAME}          UiAutomator2
```

Never commit a real credential here. Read it from an environment variable:
`${API_PASSWORD}    %{APP_TEST_PASSWORD}`.

## Layer 2 — Screens

One screen file owns the session, the way one page file owns the browser:

```robot
*** Settings ***
Documentation    Keywords for the Login screen
Library          AppiumLibrary
Resource         ../elements/login_screen_elements.robot
Resource         ../elements/common_elements.robot

*** Keywords ***
Open Application Under Test
    [Documentation]    Starts the Appium session against the configured device
    Open Application    ${APPIUM_URL}
    ...    platformName=${PLATFORM_NAME}
    ...    platformVersion=${PLATFORM_VERSION}
    ...    deviceName=${DEVICE_NAME}
    ...    app=${APP_PATH}
    ...    automationName=${AUTOMATION_NAME}

Sign In With Credentials
    [Documentation]    Signs in with the given credentials
    [Arguments]    ${username}=${VALID_USERNAME}    ${password}=${VALID_PASSWORD}
    Wait Until Element Is Visible    ${LOC_USERNAME_FIELD}    timeout=20s
    Input Text     ${LOC_USERNAME_FIELD}    ${username}
    Input Text     ${LOC_PASSWORD_FIELD}    ${password}
    Click Element  ${LOC_SIGN_IN_BUTTON}

Get Login Error Message
    [Documentation]    Reads the error banner text
    ${text}    Get Text    ${LOC_ERROR_BANNER}
    RETURN    ${text}
```

Teardown is `Close Application`, not `Close Browser`:

```robot
Test Teardown    Close Application
```

## Two differences that actually matter

**Appium does not auto-wait.** Unlike Browser Library, AppiumLibrary will
happily interact with an element that is not ready. Explicit waits are not
optional:

```robot
Wait Until Element Is Visible    ${LOC_SIGN_IN_BUTTON}    timeout=20s
```

Put the wait inside the screen keyword, so the BDD layer never has to think
about it. The `Sleep` prohibition still stands — a named wait beats a guessed
duration on every device.

**Timeouts are longer.** Emulators are slow and cold-starting an app can take
20–30 seconds. A 5-second timeout that is generous on the web is optimistic on
a mobile CI runner.

## Layers 3 and 4 — unchanged

The BDD file and the tests look exactly like the web version. That is the
payoff: a scenario reads the same whether it runs against a browser, an API, or
a phone.

```robot
*** Test Cases ***
User Can Sign In With Valid Credentials
    [Documentation]    Verifies a valid user reaches the home screen.
    [Tags]    smoke
    Given the app is running
    When the user signs in with valid credentials
    Then the home screen should be displayed
```

## Cross-platform suites

When one suite must run on both iOS and Android, keep the BDD and screen layers
shared and split only the elements:

```
resources/elements/
    android/login_screen_elements.robot
    ios/login_screen_elements.robot
```

Select at run time with `--variablefile` or `--variable PLATFORM:android`, and
import conditionally. If the screens diverge structurally rather than just in
identifiers, that is a sign they want separate screen files too — do not force
one keyword to branch on platform internally.
