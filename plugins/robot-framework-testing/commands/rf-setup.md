---
description: Set up Robot Framework test automation in this project — preflight, permission-gated installs, the three-layer scaffold, and MCP server wiring.
argument-hint: "(no arguments)"
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

# /rf-setup

Bootstrap Robot Framework + Browser Library (Playwright) acceptance tests in the
current repository.

Use the **rf-project-setup** skill and follow it in order. In particular:

- Run the preflight checks and **report them to the user before installing
  anything**. Checks are read-only; installs are not.
- **Ask before each install**, one tool at a time, naming the command and the
  download size.
- **Adapt to the repository's existing dependency manager.** Do not introduce
  `uv` into a Poetry project.
- If the repo already has `.robot` files, **stop scaffolding** — offer the
  **rf-suite-audit** skill to grade what exists, or **rf-test-authoring** to
  extend it.
- **Ask** before writing `CLAUDE.md` or `SETUP.md`, and explain the trade-off
  rather than just asking yes or no.
- **Offer** the CI workflow; do not create it unprompted.
- Finish by running the suite and pasting the real output. Never state a test
  count as a fixed property of the suite.
