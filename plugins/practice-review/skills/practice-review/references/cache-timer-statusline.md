### See whether the session is still hot: a cache timer in your statusline

Claude Code keeps the start of your conversation in a short-lived cache (the *prompt cache*). While the cache is warm, each new message re-reads the conversation cheaply and quickly. When it expires, the next message pays full price to re-read everything, which is why "continue" after lunch can cost more than the work itself. Every message you send resets the timer. The timer lasts **one hour** on a Claude subscription and five minutes on API keys or usage credits.

The *statusline* is the line at the bottom of the Claude Code terminal. You can make it show the cache state, so you can see the timer before you type:

- **● hot 39m**: the cache is warm for another 39 minutes. Carry on.
- **◐ cooling 6:39**: under a fifth of the time is left. Send your next message now, or write a short handover note before stepping away.
- **❄ cold**: the cache has expired. Don't type "continue". Run `/clear` and start fresh with a short summary of where you are, or run `/compact` first if you need the history.

**Setup (Claude Code v2.1.251 or later; check with `claude --version`).**

macOS / Linux (needs `jq`): save the script below as `~/.claude/cache-timer.sh`, run `chmod +x ~/.claude/cache-timer.sh`, then add this to `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/cache-timer.sh",
    "refreshInterval": 10
  }
}
```

```bash
#!/usr/bin/env bash
# Claude Code statusline: shows whether this session's prompt cache is hot, cooling or cold.
input=$(cat)
model=$(echo "$input" | jq -r '.model.display_name // "?"')
expires=$(echo "$input" | jq -r '.prompt_cache.expires_at // empty')
ttl=$(echo "$input" | jq -r '.prompt_cache.ttl // "1h"')
now=$(date +%s)
case "$ttl" in 5m) ttl_s=300 ;; *) ttl_s=3600 ;; esac
cool_at=$(( ttl_s / 5 ))   # "cooling" in the last 20% of the cache lifetime
if [ -z "$expires" ]; then
  cache="cache: —"
else
  left=$(( ${expires%.*} - now ))
  if [ "$left" -le 0 ]; then
    cache=$'\e[34m❄ cold\e[0m – /clear, or /compact before continuing'
  elif [ "$left" -le "$cool_at" ]; then
    cache=$(printf '\e[33m◐ cooling %d:%02d\e[0m' $(( left / 60 )) $(( left % 60 )))
  else
    cache=$(printf '\e[31m● hot %dm\e[0m' $(( left / 60 )))
  fi
fi
echo "$model · $cache"
```

Windows: save the PowerShell version as `%USERPROFILE%\.claude\cache-timer.ps1` and set `"command": "powershell -NoProfile -File C:/Users/<you>/.claude/cache-timer.ps1"`:

```powershell
$in = [Console]::In.ReadToEnd() | ConvertFrom-Json
$model = if ($in.model.display_name) { $in.model.display_name } else { '?' }
$e = [char]27
$ttlS = if ($in.prompt_cache.ttl -eq '5m') { 300 } else { 3600 }
$coolAt = [int]($ttlS / 5)
if ($null -eq $in.prompt_cache.expires_at) {
  $cache = 'cache: -'
} else {
  $left = [int64]$in.prompt_cache.expires_at - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  if ($left -le 0) { $cache = "$e[34mcold$e[0m - /clear, or /compact before continuing" }
  elseif ($left -le $coolAt) { $cache = "$e[33mcooling {0}:{1:D2}$e[0m" -f [math]::Floor($left / 60), ($left % 60) }
  else { $cache = "$e[31mhot {0}m$e[0m" -f [math]::Floor($left / 60) }
}
Write-Output "$model · $cache"
```

**Already have a statusline?** Keep it, and add the cache part: read `prompt_cache.expires_at` (when the cache goes cold, in epoch seconds) and `prompt_cache.ttl` (`"5m"` or `"1h"`) from the same JSON your script already receives, and append the hot / cooling / cold text. The script also shows the current model, which helps with the model choices below.

Notes:
- `refreshInterval: 10` re-runs the statusline every 10 seconds, so the countdown keeps moving while you're away. Without it, the line only updates when Claude replies.
- The timer covers the main conversation. Subagents have their own five-minute caches, and they don't affect it.
- The statusline is part of the terminal app. The Claude Code docs don't say it appears in the desktop app, the VS Code panel or Cowork, so on those, use the rule of thumb instead: more than an hour away means start fresh.
