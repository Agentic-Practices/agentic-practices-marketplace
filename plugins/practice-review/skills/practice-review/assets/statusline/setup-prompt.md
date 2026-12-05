Add a prompt-cache timer to my Claude Code statusline, so I can see whether this session is still hot, cooling or cold before I type.

Facts to rely on (from https://code.claude.com/docs/en/statusline and /prompt-caching):
- The statusline command receives JSON on stdin. `prompt_cache.expires_at` is the epoch second when the cached conversation goes cold (null if the last reply had no cache tokens). `prompt_cache.ttl` is "5m" or "1h". Needs Claude Code v2.1.251 or later; check `claude --version` first and tell me if I need to update.
- `statusLine.refreshInterval` (seconds) re-runs the statusline on a timer, so the countdown moves while I'm idle. Use 10.

What to show (append to whatever my statusline already shows; don't remove anything):
- more than 20% of the TTL left: red "● hot <N>m"
- 20% or less left: yellow "◐ cooling <m>:<ss>"
- expired: blue "❄ cold – /clear, or /compact before continuing"
- no expires_at: "cache: —"

Steps:
1. Read `~/.claude/settings.json`. If a `statusLine` already exists, read its script and add the cache segment to it. Otherwise create `~/.claude/cache-timer.sh` (macOS/Linux, using jq) or `%USERPROFILE%\.claude\cache-timer.ps1` (Windows PowerShell) that prints `<model display name> · <cache segment>`.
2. Set `"refreshInterval": 10` on `statusLine`, keeping my other settings as they are.
3. Test the script by piping sample JSON with expires_at at now+2400, now+400 and now-5 and showing me the three outputs.
4. Tell me what you changed, and that the statusline only shows in the terminal (not the desktop app, the VS Code panel or Cowork).
