# `.mcp.json` Template

Repository root. **Merge** into an existing file rather than replacing it —
other MCP servers may already be registered.

## uv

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

## Poetry

```json
{
  "mcpServers": {
    "robotmcp": {
      "type": "stdio",
      "command": "poetry",
      "args": ["run", "python", "-m", "robotmcp.server"],
      "env": {}
    }
  }
}
```

## pip / venv

```json
{
  "mcpServers": {
    "robotmcp": {
      "type": "stdio",
      "command": ".venv/bin/python",
      "args": ["-m", "robotmcp.server"],
      "env": {}
    }
  }
}
```

On Windows the command is `.venv\\Scripts\\python.exe`.

## Two things not to change

- **`python -m robotmcp.server`**, not a bare `robotmcp` command. Older
  `rf-mcp` shipped a broken console script; the `-m` form works on every
  version.
- **`--directory .`** in the uv form. It pins resolution to the repository root
  regardless of where Claude Code was launched from.

See [../references/mcp-server-setup.md](../references/mcp-server-setup.md) for
the approval step and troubleshooting.
