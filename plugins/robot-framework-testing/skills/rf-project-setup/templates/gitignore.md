# `.gitignore` Additions

**Append these; never overwrite an existing `.gitignore`.** Check for
duplicates first — most repos already ignore `__pycache__/` and `.DS_Store`.

```
# Robot Framework outputs
results/
log.html
report.html
output.xml
selenium-screenshot-*.png

# Browser Library / Playwright
browser/
node_modules/
playwright-log.txt

# MCP run artifacts
.robotmcp_artifacts/

# Claude Code per-user settings (MCP approvals live here)
.claude/settings.local.json
```

Plus the standard Python block, if the repo does not already have one:

```
__pycache__/
*.py[cod]
.venv/
venv/
ENV/
*.egg-info/
```

## Why each of these

| Entry | Reason |
| --- | --- |
| `results/` | Every run rewrites it. Committing it produces a merge conflict on every pull request. |
| `log.html`, `report.html`, `output.xml` | The same files when someone runs `robot` without `--outputdir`. |
| `browser/`, `node_modules/` | Browser Library's Playwright install. Hundreds of megabytes. |
| `playwright-log.txt` | Debug trace, written on failures. |
| `.robotmcp_artifacts/` | Scratch output from the MCP server's live sessions. |
| `.claude/settings.local.json` | Per-user MCP approvals and permissions. Committing it pushes one developer's local grants onto everyone else. |

`.mcp.json` is **not** in this list — that one is committed deliberately, so the
whole team gets the server definition.
