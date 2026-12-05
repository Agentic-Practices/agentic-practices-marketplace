#!/usr/bin/env bash
# Claude Code statusline: shows whether this session's prompt cache is hot, cooling or cold.
# Needs Claude Code v2.1.251+ (prompt_cache field) and jq.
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
