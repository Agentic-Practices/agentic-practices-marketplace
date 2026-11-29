# Dependency Set

The packages, and the reasoning behind the bounds. If the repo uses a
`pyproject.toml`, express the same constraints there instead of creating a
`requirements.txt` alongside it.

## Core

```
# Verified working set. Upper bounds are deliberate: Browser Library and rf-mcp
# both ship breaking changes in major releases, and a test suite is meant to
# still work months from now without a maintenance session. Raise a bound only
# after re-running the full verification.

# Test framework
robotframework>=7.0,<8.0

# Web automation via Playwright.
# After installing, run `rfbrowser init` to download the browser binaries.
# That step needs Node.js 20+ on PATH.
robotframework-browser>=20.0,<21.0

# Robot Framework MCP server (import name: robotmcp), for AI-assisted test
# development. Referenced by .mcp.json. Optional — drop it if the team does not
# use the MCP workflow.
# Source: https://github.com/manykarim/rf-mcp
rf-mcp>=0.35.0,<1.0
```

## Why upper bounds at all

The usual advice is not to cap dependencies in an application. A test suite is
different: it is infrastructure that has to keep working while nobody is
looking at it. An unpinned `robotframework-browser` will one day pull a new
major, change a keyword signature, and turn a green suite red for reasons that
have nothing to do with the application under test. The failure arrives at the
worst possible moment — during someone else's release.

Cap the majors, raise them deliberately, re-run the verification when you do.

## Optional extras

Install these **only when the team says they need them**. An unused
`robotframework-appiumlibrary` is 30 MB of dependency surface and one more thing
to keep current.

```
# REST / HTTP API testing
robotframework-requests>=0.9,<1.0

# JSON schema assertions for API responses
jsonschema>=4.0,<5.0

# Mobile testing via Appium (also needs an Appium server running)
robotframework-appiumlibrary>=2.0,<3.0
```

## pyproject.toml equivalent

For a PEP 621 project, as a dev dependency group:

```toml
[dependency-groups]
test = [
    "robotframework>=7.0,<8.0",
    "robotframework-browser>=20.0,<21.0",
    "rf-mcp>=0.35.0,<1.0",
]
```

For Poetry:

```toml
[tool.poetry.group.dev.dependencies]
robotframework = ">=7.0,<8.0"
robotframework-browser = ">=20.0,<21.0"
rf-mcp = ">=0.35.0,<1.0"
```

Test dependencies belong in a dev/test group in both cases. The application
does not need Robot Framework to run in production.
