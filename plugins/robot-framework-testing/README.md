# robot-framework-testing

Set up Robot Framework test automation in an existing project, and keep it on a
strict three-layer architecture as it grows.

## Who this is for

A team that has an application and no acceptance tests, or has inherited a
Robot Framework suite that has become hard to change. The plugin encodes one
idea: **a change should have exactly one home.** A broken selector is one edit
in one file, not a grep through every test.

## What it does

| | |
| --- | --- |
| **`/rf-setup`** | Bootstraps a suite: preflight checks, permission-gated installs adapted to the repo's own package manager, the `tests/` + `pages/` + `elements/` scaffold, `robotmcp` MCP wiring, optional `CLAUDE.md`/`SETUP.md` and CI, and a verified run. |
| **rf-project-setup** | The skill behind the command. Also handles adding the MCP server or CI to a project that already has tests. |
| **rf-test-authoring** | Writing and refactoring `.robot` files — BDD keywords, page objects, locators, and the gotchas that bite everyone once. Covers web (Browser Library), API (RequestsLibrary), and mobile (AppiumLibrary). |
| **rf-suite-audit** | Grades an existing suite out of 100 and reports prioritised fixes. Read-only; applies nothing without explicit approval. |

## The architecture

```
tests/                                 business language only
resources/
  <app>_bdd_keywords.robot             Given/When/Then vocabulary
  pages/                               actions + assertions, one file per page
  elements/                            locators only, zero logic
```

Dependencies run one way and never back up:

```
tests/ → <app>_bdd_keywords.robot → pages/ → elements/
```

**Where a change goes:**

| Change | File |
| --- | --- |
| Selector broke after a UI change | `elements/` only |
| New interaction with a page | `pages/<page>.robot` |
| New sentence a test can say | `<app>_bdd_keywords.robot` |
| New scenario from existing sentences | `tests/` only |

The same shape applies to API tests (`services/` over `endpoints/`) and mobile
tests (`screens/` over `elements/`). The BDD layer and `tests/` are identical in
all three — a scenario should not reveal whether it runs against a browser, an
API, or a phone.

## Install

```bash
claude plugin install robot-framework-testing@agentic-practices-marketplace
```

Then, in the project you want to test:

```
/rf-setup
```

## What it will not do

- **Install anything without asking.** Checks run freely; installs are
  requested one tool at a time, with the command and the download size named.
- **Force a package manager.** A repo with a `poetry.lock` gets Poetry commands.
- **Scaffold over an existing suite.** If `.robot` files are already there, it
  hands over to the audit or authoring skill instead.
- **Claim a green run it did not see.** The setup skill pastes real output, and
  never writes a test count into a document that will outlive it.
