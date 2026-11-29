# robotmcp MCP Server Setup

`rf-mcp` ships an MCP server (import name `robotmcp`) that drives a real browser
one keyword at a time. It lets Claude validate a locator against the live page
*before* a `.robot` file is written, instead of guessing a selector and finding
out at run time.

It is optional. A suite works fine without it. It is worth having because
guessed locators are the single biggest source of flaky first-draft tests.

## 1. Write or merge `.mcp.json`

At the repository root. If the file already exists, **add the `robotmcp` key to
the existing `mcpServers` object** — do not replace the file.

```json
{
  "mcpServers": {
    "robotmcp": {
      "type": "stdio",
      "command": "uv",
      "args": ["run", "--directory", ".", "python", "-m", "robotmcp.server"],
      "env": {}
    }
  }
}
```

### Why `python -m robotmcp.server` and not the `robotmcp` script

Older `rf-mcp` releases (0.21 and earlier) shipped a broken console script that
fails with:

```
ImportError: cannot import name 'main' from 'robotmcp.server'
```

The `-m` form works on every version. **Do not "simplify" this back to a bare
`robotmcp` command** — it looks redundant and is not. Pinning `rf-mcp>=0.35.0`
avoids the broken releases, but the `-m` form costs nothing and removes the
failure mode entirely.

### The command for other dependency managers

Match the runner the repo actually uses:

```jsonc
// Poetry
{ "command": "poetry", "args": ["run", "python", "-m", "robotmcp.server"] }

// Pipenv
{ "command": "pipenv", "args": ["run", "python", "-m", "robotmcp.server"] }

// pip / venv — absolute or repo-relative path to the venv interpreter
{ "command": ".venv/bin/python", "args": ["-m", "robotmcp.server"] }

// Windows pip / venv
{ "command": ".venv\\Scripts\\python.exe", "args": ["-m", "robotmcp.server"] }
```

The `--directory .` argument in the uv form matters: it pins resolution to the
repository root regardless of where Claude Code was launched from.

## 2. The user approves it — you cannot

A project-scoped MCP server needs a **one-time approval per user** before its
tools exist. Claude Code prompts on the next start in that directory.

Tell the user explicitly:

> I've written `.mcp.json`. Restart Claude Code in this directory and approve
> the `robotmcp` server when prompted. Until you do, the `mcp__robotmcp__*`
> tools won't exist. Confirm with `/mcp`.

Approval is recorded in `.claude/settings.local.json`, which is per-user and
should stay **uncommitted** — add it to `.gitignore`. The `.mcp.json` file
itself *is* committed; that is what makes the server available to the whole
team.

## 3. Verify

From the terminal, independent of Claude Code:

```bash
uv run --directory . python -m robotmcp.server < /dev/null      # Windows: < NUL
```

Expect roughly:

```
RobotMCP <version> ready | transport=stdio
```

Inside Claude Code, `/mcp` should list `robotmcp` as connected.

### When it does not appear

Three usual causes, in this order:

1. **Never approved.** The commonest by far. See step 2.
2. **No project environment.** The dependencies were never installed, so
   `import robotmcp` fails. Re-run the install step.
3. **Wrong working directory.** Claude Code was launched from somewhere other
   than the repository root, so `--directory .` resolves somewhere unexpected.

The discriminator: if the terminal command above works and `/mcp` still shows
nothing, it is cause 1 or 3.

## 4. Using it — and the one thing to watch

Typical flow:

```
analyze_scenario        →  creates the session, returns session_id (call once)
execute_step            →  one keyword at a time, against a live browser
get_session_state       →  inspect the page when a locator is uncertain
get_locator_guidance    →  library-specific locator rules
build_test_suite        →  emit a .robot file
```

Reuse the `session_id` from `analyze_scenario` in every later call. Look up
unknown keywords with `find_keywords` or `get_keyword_info` rather than guessing
names and arguments.

**`build_test_suite` emits a flat suite.** Everything lands in one file:
locators inline, no page objects, no BDD vocabulary. That output is a *starting
point*, not a deliverable.

Refactor it into the three layers before committing:

| From the flat suite | Goes to |
| --- | --- |
| Every selector string | `resources/elements/<page>_elements.robot` as `${LOC_*}` |
| Each interaction sequence | `resources/pages/<page>.robot` as a Title Case keyword |
| Each business step | `resources/<app>_bdd_keywords.robot` as a lowercase sentence |
| The scenario itself | `tests/<feature>_test.robot` in Given/When/Then |

The **rf-test-authoring** skill covers that refactor in detail.
