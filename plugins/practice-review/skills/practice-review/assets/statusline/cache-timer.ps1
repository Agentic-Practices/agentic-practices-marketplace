# Claude Code statusline: shows whether this session's prompt cache is hot, cooling or cold.
# Needs Claude Code v2.1.251+ (prompt_cache field). Windows PowerShell 5.1 or PowerShell 7.
$in = [Console]::In.ReadToEnd() | ConvertFrom-Json
$model = if ($in.model.display_name) { $in.model.display_name } else { '?' }
$e = [char]27
$ttlS = if ($in.prompt_cache.ttl -eq '5m') { 300 } else { 3600 }
$coolAt = [int]($ttlS / 5)
if ($null -eq $in.prompt_cache.expires_at) {
  $cache = 'cache: -'
} else {
  $left = [int64]$in.prompt_cache.expires_at - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  if ($left -le 0) {
    $cache = "$e[34mcold$e[0m - /clear, or /compact before continuing"
  } elseif ($left -le $coolAt) {
    $cache = "$e[33mcooling {0}:{1:D2}$e[0m" -f [math]::Floor($left / 60), ($left % 60)
  } else {
    $cache = "$e[31mhot {0}m$e[0m" -f [math]::Floor($left / 60)
  }
}
Write-Output "$model · $cache"
