---
name: rf-project-setup
description: Set up Robot Framework test automation from scratch in an existing project — preflight checks, permission-gated dependency installs adapted to the repo's own package manager, the three-layer tests/pages/elements scaffold, robotmcp MCP server wiring, optional CLAUDE.md/SETUP.md and CI generation, and a verified green run. Use when a team wants to add Robot Framework, Browser Library, or Playwright-based acceptance tests to a project that has none, when asked to bootstrap or scaffold an RF suite, when wiring the rf-mcp / robotmcp MCP server, or when the /rf-setup command is invoked.
---

# Robot Framework Project Setup

Takes an existing application repository from "no tests" to a passing,
correctly-layered Robot Framework suite with a working MCP server.

This skill installs things. Read *The protocol* below before running anything
that is not a read-only check.

## The protocol

**You are allowed to _check_ for dependencies freely. You are not allowed to
_install_ anything without explicit permission.**

1. **Check first.** Run every preflight command and build a picture of what is
   already present. Checks are read-only and safe to run unprompted.
2. **Report what you found.** Show the user the full preflight table — what is
   present, what is missing, which versions. Do not begin installing while the
   user is still reading.
3. **Ask before each install.** One request per tool. Name the exact command,
   what it writes to disk, and roughly how large the download is. Wait for a
   yes. "Install the missing dependencies?" is too coarse — the user may want
   the Python packages but not a Node install, or may need to route a download
   through a corporate proxy first.
4. **Never upgrade something that already passes its check.** If `node --version`
   reports 20.10 and the requirement is 20+, that passes — leave it alone. Do
   not "helpfully" bump it to the latest LTS.
5. **Never install into a system or global environment.** Every Python package
   goes into the project's own environment. If you catch yourself typing a bare
   `pip install`, stop.
6. **If the user declines, stop and explain the consequence.** Say plainly what
   will not work — "without Node, `rfbrowser init` cannot download the browsers,
   so tests will fail at `New Browser`" — and do not look for a workaround
   unless asked.
7. **Verify before claiming success.** Run the verification step and paste the
   actual output. "Setup complete" without a passing dry run is not a claim you
   can make.

**Never hardcode a test count** anywhere you write — not in a README, not in a
CLAUDE.md, not in a summary. Counts go stale the first time someone adds a test.
Report what the run actually printed.

## Workflow

### Step 1 — Preflight (read-only)

Run the checks in [references/preflight-and-install.md](references/preflight-and-install.md)
and report the results as a table before doing anything else. You are
establishing four things:

| Question | Why it matters |
| --- | --- |
| Which Python dependency manager does this repo already use? | Determines every install command from here on. Never force a manager on a repo that has one. |
| Is Node 20+ on PATH? | `rfbrowser init` needs it. No Node → no browsers → every test fails at `New Browser`. |
| Does any test structure already exist? | If `tests/` or `resources/` exist, this is an extension job — hand over to the **rf-test-authoring** skill instead of scaffolding over the top. |
| Is there an existing `.mcp.json`, `.gitignore`, `CLAUDE.md`? | These get merged, never overwritten. |

**If the repo already has a Robot Framework suite**, stop scaffolding. Say so,
and offer the **rf-suite-audit** skill to grade what is there, or the
**rf-test-authoring** skill to extend it.

### Step 2 — Install dependencies, adapted to the repo

Detection order and the matching commands are in
[references/preflight-and-install.md](references/preflight-and-install.md).
The short version:

| What preflight found | What you use |
| --- | --- |
| `uv.lock`, or `[tool.uv]` in `pyproject.toml` | `uv add` |
| `poetry.lock`, or `[tool.poetry]` in `pyproject.toml` | `poetry add` |
| `Pipfile` | `pipenv install` |
| `requirements.txt` and a `.venv/` | append to the file, install into the existing venv |
| Nothing Python-shaped at all | `uv` — ask permission to install it first |

Dependency set and the reasoning behind the version bounds are in
[templates/requirements-txt.md](templates/requirements-txt.md). Add the API or
mobile extras only if the team says they need them — do not install
`robotframework-requests` "just in case".

Then `rfbrowser init` to download the Playwright browsers. Flag the size
(~400–500 MB) and offer `rfbrowser init chromium` if that is a problem.

### Step 3 — Scaffold the three layers

```
tests/                                  business language only
resources/
  <app>_bdd_keywords.robot              Given/When/Then vocabulary
  pages/                                actions + assertions, one file per page
  elements/                             locators only, zero logic
    common_elements.robot               ${APP_URL}, credentials, ${HEADLESS}
results/                                gitignored
```

`<app>` comes from the repository or application name — derive it, never
hardcode it. The dependency direction is strictly one-way:

```
tests/ → <app>_bdd_keywords.robot → pages/ → elements/
```

Write the scaffold using the templates in the **rf-test-authoring** skill so
the generated files match the conventions the team will be held to afterwards.
Scaffold one real page — usually a login or landing page — end to end across all
four files, so the team has a worked example rather than empty directories.

Merge `.gitignore` additions from [templates/gitignore.md](templates/gitignore.md);
never overwrite an existing `.gitignore`.

### Step 4 — Wire the MCP server

Follow [references/mcp-server-setup.md](references/mcp-server-setup.md). This
writes or merges `.mcp.json`, and ends with the one-time per-user approval step
that the user has to perform themselves — the server does not exist for Claude
until they approve it.

### Step 5 — Ask about project documentation

Ask the user whether to write `CLAUDE.md` and `SETUP.md` into the repo, and
give them the trade-off rather than a bare yes/no:

> **If you write them:** the conventions survive for teammates who never install
> this plugin, and they are enforced on every Claude Code session in this repo —
> including sessions run by people who have never heard of the three-layer rule.
> The cost is two more files to keep current.
>
> **If you don't:** the repo stays untouched, but the architecture only exists
> for people who have the plugin installed. A teammate without it will get
> generic Robot Framework advice and will put locators in test files.

Offer all three answers: both files, `CLAUDE.md` only (setup steps live in this
skill anyway, so `SETUP.md` is the more skippable of the two), or neither.

Templates: [templates/project-claude-md.md](templates/project-claude-md.md) and
[templates/project-setup-md.md](templates/project-setup-md.md).

If a `CLAUDE.md` already exists, **merge a Robot Framework section into it** —
do not overwrite. Show the user the diff before writing.

### Step 6 — Offer CI

Ask; do not assume. If yes, use
[templates/github-actions-workflow.md](templates/github-actions-workflow.md) and
read [references/ci-workflow.md](references/ci-workflow.md) first — the headless
default is the trap that catches every team on their first CI run.

### Step 7 — Verify, and report real output

```bash
<runner> robot --dryrun tests/                                    # resolves without a browser
<runner> robot --outputdir results --variable HEADLESS:True tests/  # real run
```

Paste what it actually printed. If it failed, say it failed and show the error.
A summary that says "setup complete" over a red run is a false claim.

Close by telling the user:

- the command to run the suite, with the correct runner prefix for their repo
- that `results/report.html` is the summary and `results/log.html` has step
  detail and screenshots
- that the MCP server needs their one-time approval before Claude can use it
- which files you created or modified

## References

- [references/preflight-and-install.md](references/preflight-and-install.md) — checks, detection order, per-manager install commands, troubleshooting
- [references/mcp-server-setup.md](references/mcp-server-setup.md) — `.mcp.json`, approval, the robotmcp workflow and its flat-suite caveat
- [references/ci-workflow.md](references/ci-workflow.md) — headless, browser caching, artefacts

## Templates

- [templates/requirements-txt.md](templates/requirements-txt.md)
- [templates/mcp-json.md](templates/mcp-json.md)
- [templates/gitignore.md](templates/gitignore.md)
- [templates/project-claude-md.md](templates/project-claude-md.md)
- [templates/project-setup-md.md](templates/project-setup-md.md)
- [templates/github-actions-workflow.md](templates/github-actions-workflow.md)
