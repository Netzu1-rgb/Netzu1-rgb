#!/bin/bash
# Shows which security headers each URL sends. Usage: headers.sh https://app ...
for url in "$@"; do
  echo "== $url"
  h=$(curl -sI "$url")
  for k in Content-Security-Policy Strict-Transport-Security X-Frame-Options X-Content-Type-Options Referrer-Policy Permissions-Policy; do
    if echo "$h" | grep -qi "^$k:"; then echo "  ok     $k"; else echo "  FALTA  $k"; fi
  done
done
