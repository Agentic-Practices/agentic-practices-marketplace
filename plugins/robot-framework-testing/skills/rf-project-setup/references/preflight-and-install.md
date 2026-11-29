# Preflight and Install

Read-only checks first, then permission-gated installs adapted to whatever the
repository already uses.

## Step 0 — Preflight

None of these change anything. Run them all, then report a table.

### Toolchain

```bash
python3 --version           # need: 3.10+ (3.11+ preferred)
node --version              # need: v20.0.0 or higher
git --version               # any
uv --version                # optional — only if the repo uses uv, or has no manager
```

### Which dependency manager does this repo use?

Check in this order and stop at the first hit:

```bash
ls uv.lock poetry.lock Pipfile requirements.txt pyproject.toml 2>/dev/null
grep -l "tool.uv\|tool.poetry\|\[project\]" pyproject.toml 2>/dev/null
ls -d .venv venv env 2>/dev/null
```

| Found | Manager | Runner prefix for every command afterwards |
| --- | --- | --- |
| `uv.lock`, or `[tool.uv]` in `pyproject.toml` | uv | `uv run` |
| `poetry.lock`, or `[tool.poetry]` in `pyproject.toml` | Poetry | `poetry run` |
| `Pipfile` / `Pipfile.lock` | Pipenv | `pipenv run` |
| `requirements.txt` + a venv directory | pip/venv | `.venv/bin/` (or `.venv\Scripts\` on Windows) |
| `pyproject.toml` with only `[project]` | pip, PEP 621 | as above |
| Nothing | none yet | propose `uv` |

**This choice is not yours to override.** A repo with a `poetry.lock` gets
Poetry commands. Introducing a second manager alongside an existing one is how
you end up with two environments and a team that cannot reproduce a failure.

The only exception: if the repo has no Python tooling at all — for example a
JavaScript or Java application that just needs an acceptance-test suite bolted
on — propose `uv`, because it provisions Python itself and needs no
pre-existing interpreter. Ask before installing it.

### Does test structure already exist?

```bash
ls -d tests test resources robot_tests acceptance 2>/dev/null
find . -name "*.robot" -not -path "./.venv/*" -not -path "./node_modules/*" 2>/dev/null | head -20
```

If `.robot` files already exist, **stop**. This is not a bootstrap job. Tell the
user what you found and offer:

- **rf-suite-audit** — grade the existing suite against the architecture
- **rf-test-authoring** — extend it, following whatever conventions it already has

### Files that will be merged rather than created

```bash
ls .mcp.json .gitignore CLAUDE.md .github/workflows 2>/dev/null
```

### Reporting the preflight

Present it as a table. Something like:

| Check | Result |
| --- | --- |
| Python | 3.12.4 ✓ |
| Node | not found ✗ — needed for browser download |
| Dependency manager | Poetry (`poetry.lock`) |
| Existing tests | none |
| `.gitignore` | present — will merge, not overwrite |
| `CLAUDE.md` | present — will ask before touching |

Then stop and let the user read it. Do not roll straight into installing.

## What each check means if it fails

| Check | If missing |
| --- | --- |
| Python 3.10+ | Nothing can proceed. With `uv`, uv provides Python itself; otherwise the user installs it. |
| A dependency manager | Nothing to install into. Propose `uv` and ask. |
| Node 20+ | `rfbrowser init` fails, so no browsers, so every test fails at `New Browser`. |
| Project virtualenv | Not created yet; the install step makes it. |
| `import robotmcp` | The MCP server will not start. Usually means the install step was skipped. |
| Playwright browsers | Tests fail at `New Browser`. `rfbrowser init` fixes it. |

## Step 1 — Install uv (only when there is no manager at all)

Ask first. Name the command and where it writes.

```bash
# macOS / Linux
curl -LsSf https://astral.sh/uv/install.sh | sh

# Windows PowerShell
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
```

Alternatives if the user prefers their own package manager: `brew install uv`,
`winget install astral-sh.uv`, `pipx install uv`, or a release binary from
GitHub.

If `uv: command not found` afterwards, the installer put it in `~/.local/bin`
(or `%USERPROFILE%\.local\bin`). A new terminal, or adding that directory to
`PATH`, fixes it.

## Step 2 — Install Node 20+

Ask first. Only if it is missing or below 20 — an existing 20.x passes, leave
it alone.

```bash
brew install node                        # macOS
winget install OpenJS.NodeJS.LTS         # Windows
sudo apt install nodejs npm              # Debian/Ubuntu
nvm install --lts                        # if nvm is already in use
```

Node is needed **only** to download the Playwright browser binaries. It is not
a runtime dependency of the tests. If the user declines, say exactly that:
`rfbrowser init` will fail, so `New Browser` will fail, so every test will fail.

## Step 3 — Install the Python dependencies

Package set and version-bound reasoning: [../templates/requirements-txt.md](../templates/requirements-txt.md).

Ask before running any of these. Name the packages.

### uv, with a pyproject

```bash
uv add "robotframework>=7.0,<8.0" "robotframework-browser>=20.0,<21.0" "rf-mcp>=0.35.0,<1.0"
```

### uv, with a requirements.txt

```bash
uv venv --python 3.13          # only if there is no venv yet
uv pip install -r requirements.txt
```

### Poetry

```bash
poetry add --group dev "robotframework>=7.0,<8.0" "robotframework-browser>=20.0,<21.0" "rf-mcp>=0.35.0,<1.0"
```

Test dependencies belong in a dev group, not the main dependencies — the
application does not need Robot Framework at runtime.

### Pipenv

```bash
pipenv install --dev "robotframework>=7.0,<8.0" "robotframework-browser>=20.0,<21.0" "rf-mcp>=0.35.0,<1.0"
```

### pip / venv

```bash
python3 -m venv .venv                       # only if there is no venv yet
.venv/bin/pip install -r requirements.txt   # .venv\Scripts\pip on Windows
```

**Never a bare `pip install`.** Never `sudo pip`. Never into a system,
Homebrew, or conda environment. If the repo has a venv, install into that venv;
if it does not, create one first.

### Optional extras — only when asked for

| Need | Package |
| --- | --- |
| REST/HTTP API tests | `robotframework-requests>=0.9,<1.0` |
| Mobile (Appium) tests | `robotframework-appiumlibrary>=2.0,<3.0` |
| JSON schema assertions | `jsonschema>=4.0,<5.0` |

## Step 4 — Download the browsers

```bash
<runner> rfbrowser init
```

Warn about the size before running it: **400–500 MB**, downloading Chromium,
Firefox, and WebKit. If that is a problem:

```bash
<runner> rfbrowser init chromium          # just one engine, much smaller
```

Behind a corporate proxy:

```bash
export HTTPS_PROXY=http://your-proxy:port          # macOS/Linux
$env:HTTPS_PROXY="http://your-proxy:port"          # Windows PowerShell
```

## Step 5 — Verify

```bash
<runner> python -c "import Browser; print('Browser OK')"
<runner> python -c "import robotmcp; print('robotmcp OK')"
<runner> robot --dryrun tests/
<runner> robot --outputdir results --variable HEADLESS:True tests/
```

Paste the real output. Do not summarise a run you did not do, and do not state
a test count as if it were a fixed property of the suite.

## Troubleshooting

**`uv: command not found` after installing uv**
The installer adds it to `~/.local/bin` (or `%USERPROFILE%\.local\bin`). Open a
new terminal, or add that directory to `PATH`.

**Tests fail immediately at `New Browser`**
Browsers were never downloaded, or the environment was rebuilt after
downloading them. Re-run `rfbrowser init`.

**`rfbrowser init` fails with a Node error**
Node is missing or older than 20. Check with `node --version`.

**`SeleniumLibrary not available. Install via pip install rf-mcp[web]`**
Harmless. rf-mcp probes for optional libraries at startup. A Browser Library
project does not need SeleniumLibrary.

**A `robot` command works but picks up the wrong packages**
That is the system `robot`, not the project's. Always use the runner prefix —
`uv run robot`, `poetry run robot`, or `.venv/bin/robot`.

**Tests pass locally but fail in CI**
CI has no display. Run headless: `--variable HEADLESS:True`. `${HEADLESS}`
defaults to `False` so local demos are visible — see [ci-workflow.md](ci-workflow.md).

**MCP server does not appear**
See [mcp-server-setup.md](mcp-server-setup.md) — three usual causes, all fixable.
