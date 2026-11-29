# Project `SETUP.md` Template

Written to the repository root when the user opts in. Its job is to get a
teammate from a bare machine to a green run without asking anyone for help.

Replace `{{RUNNER}}`, `{{MANAGER}}`, `{{INSTALL_CMD}}`, and `{{APP_URL}}` with
what the repository actually uses.

---

````markdown
# Setup

Gets this repo from a bare machine — no Python, no Node — to a green test run
and a working Robot Framework MCP server. Works on macOS, Windows, and Linux.

Everything installs into the project environment. Nothing here modifies a
system Python, a global `pip`, or an existing conda environment.

---

## Instructions for Claude

**Read this section before running any command in this file.**

You are allowed to *check* for dependencies freely. You are **not** allowed to
install anything without explicit permission.

### The protocol

1. **Check first.** Run every command in Step 0 and build a picture of what is
   already present. Checks are read-only and safe to run unprompted.
2. **Report what you found.** Show the user the full preflight table — what is
   present, what is missing, and which versions. Do not begin installing while
   the user is still reading.
3. **Ask before each install.** One request per tool. Name the exact command,
   what it writes to disk, and roughly how large the download is. Wait for a
   yes. "Install the missing dependencies?" is too coarse — the user may want
   the Python packages but not a Node install, or may need to route a download
   through a corporate proxy first.
4. **Never upgrade something that already passes its check.** If `node --version`
   reports 20.10 and the requirement is 20+, that passes — leave it alone. Do
   not "helpfully" bump it to the latest LTS.
5. **Never install into a system or global environment.** Every Python package
   goes into the project environment via {{MANAGER}}. If you catch yourself
   typing a bare `pip install`, stop.
6. **If the user declines, stop and explain the consequence.** Say plainly what
   will not work — "without Node, `rfbrowser init` cannot download the browsers,
   so tests will fail at `New Browser`" — and do not look for a workaround
   unless asked.
7. **Verify before claiming success.** Run Step 5 and paste the actual output.
   "Setup complete" without a passing dry run is not a claim you can make.

### What each check means if it fails

| Check | If missing |
| --- | --- |
| {{MANAGER}} | Nothing else can proceed. Ask first. |
| Node 20+ | `rfbrowser init` fails, so no browsers, so every test fails. |
| Project environment | Not created yet; Step 3 makes it. |
| `import robotmcp` | The MCP server will not start. Usually means Step 3 was skipped. |
| Playwright browsers | Tests fail at `New Browser`. Step 4 fixes it. |

---

## Step 0: Preflight check

Run all of these. Record the output; none of them change anything.

```bash
{{MANAGER}} --version                    # need: any recent version
node --version                           # need: v20.0.0 or higher
git --version                            # any
{{RUNNER}} python -c "import Browser; print('Browser OK')"
{{RUNNER}} python -c "import robotmcp; print('robotmcp OK')"
```

## Step 1: Install {{MANAGER}}

<!-- installer commands for the repo's manager, macOS / Windows / Linux -->

## Step 2: Install Node 20+

```bash
brew install node                        # macOS
winget install OpenJS.NodeJS.LTS         # Windows
sudo apt install nodejs npm              # Debian/Ubuntu
nvm install --lts                        # if nvm is already in use
```

Node is needed only to download the Playwright browser binaries. It is not a
runtime dependency of the tests.

## Step 3: Create the environment and install dependencies

```bash
{{INSTALL_CMD}}
```

## Step 4: Download the Playwright browsers

```bash
{{RUNNER}} rfbrowser init
```

This downloads 400–500 MB (Chromium, Firefox, WebKit). For less:

```bash
{{RUNNER}} rfbrowser init chromium
```

Behind a proxy:

```bash
export HTTPS_PROXY=http://your-proxy:port          # macOS/Linux
$env:HTTPS_PROXY="http://your-proxy:port"          # Windows PowerShell
```

## Step 5: Verify

```bash
{{RUNNER}} robot --dryrun tests/
{{RUNNER}} robot --variable HEADLESS:True --outputdir results tests/
```

A green run reports `0 failed`. Open `results/report.html` for the summary and
`results/log.html` for step detail and screenshots.

Check the MCP server starts:

```bash
{{RUNNER}} python -m robotmcp.server < /dev/null      # Windows: < NUL
```

Expect `RobotMCP <version> ready | transport=stdio`.

## Step 6: Enable the MCP server in Claude Code

`.mcp.json` defines a project-scoped `robotmcp` server. Claude Code asks each
user to approve it once, on first open in this directory. Approve it, then
confirm with `/mcp`.

Approval is stored in `.claude/settings.local.json`, which is per-user and
gitignored.

---

## Troubleshooting

**MCP server does not appear in Claude Code**
Three usual causes, in order: the server was never approved (Step 6); the
project environment does not exist yet (Step 3); or Claude Code was launched
from a directory other than the repo root. Check with the Step 5 command — if
it works in the terminal and not in Claude Code, it is one of the latter two.

**`ImportError: cannot import name 'main' from 'robotmcp.server'`**
An old `rf-mcp` (0.21 and earlier) shipped a broken console script. This is why
`.mcp.json` invokes `python -m robotmcp.server` instead of the `robotmcp`
script — do not "simplify" it back.

**`SeleniumLibrary not available. Install via pip install rf-mcp[web]`**
Harmless. rf-mcp probes for optional libraries at startup. This repo uses
Browser Library, not SeleniumLibrary.

**Tests fail immediately at `New Browser`**
Browsers were never downloaded, or the environment was rebuilt after
downloading them. Re-run `{{RUNNER}} rfbrowser init`.

**`rfbrowser init` fails with a Node error**
Node is missing or older than 20 — see Step 2.

**Tests pass locally but fail in CI**
CI has no display. Run headless: `--variable HEADLESS:True`. The default is
`False` (set in `resources/elements/common_elements.robot`) so local runs are
visible.

**A `robot` command works but picks up the wrong packages**
You are running the system `robot`, not the project's. Always prefix with
`{{RUNNER}}`.

---

## What you end up with

```
<environment>/          project-local Python + all dependencies (gitignored)
results/                test output — report.html, log.html (gitignored)
```

Both are disposable. To start over, delete the environment and repeat from
Step 3.
````

---

## When generating this file

Fill in Step 1 with the installer commands for the manager the repo actually
uses, and drop the steps that do not apply. A repo that already has a working
Poetry environment does not need a "install Poetry" step written as if the
reader has nothing.

Do not write a test count into the verification step.
