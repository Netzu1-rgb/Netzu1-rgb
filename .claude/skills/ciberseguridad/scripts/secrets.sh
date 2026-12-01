#!/bin/bash
# Looks for secrets in the git history and in the public code of each URL given. Prints only
# WHERE something looks like a secret, never the value. Usage: secrets.sh [https://app ...]
PAT='service_role|sb_secret_[A-Za-z0-9]{8}|SERVICE_ROLE_KEY=[^y ]{20}|VAPID_PRIVATE_KEY=.{10}|PUSH_SECRET=.{8}|-----BEGIN [A-Z ]*PRIVATE KEY|sbp_[a-f0-9]{20}|vercel_[A-Za-z0-9]{20}|AUTO_LOGIN_PASSWORD=.+'
echo "== historial de git"
git log --all -p 2>/dev/null | grep -nE "$PAT" | grep -vE "your-|example|YOUR-|process\.env|import\.meta" | cut -d: -f1 | head -20 | sed 's/^/línea del historial: /'
echo "== archivos .env versionados"
git ls-files | grep -E '(^|/)\.env' | grep -v '\.example$'
for url in "$@"; do
  echo "== código publicado de $url"
  tmp=$(mktemp -d); curl -s "$url" > "$tmp/index.html"
  for js in $(grep -oE '/assets/[^"]+\.js' "$tmp/index.html" | sort -u); do curl -s "$url$js" >> "$tmp/all.js"; done
  for c in $(grep -oE 'assets/[A-Za-z0-9_-]+\.js' "$tmp/all.js" 2>/dev/null | sort -u); do curl -s "$url/$c" >> "$tmp/all.js"; done
  # a sign-in with a fixed password inside the public code (e.g. "single-person mode")
  python3 -I - "$tmp/all.js" <<'PY'
import re, sys
js = open(sys.argv[1], encoding='utf8', errors='ignore').read()
lits = dict(re.findall(r'\b([A-Za-z_$][\w$]{1,3})\s*=\s*[`"\']([^`"\']{6,})[`"\']', js))
for m in re.finditer(r'signInWithPassword\(\{email:[^,]+,password:([^}]+)\}', js):
    v = m.group(1).strip()
    # a literal, or a variable whose fixed value looks like a key (12+ letters and digits)
    val = v[1:-1] if v[:1] in '`"\'' else lits.get(v, '')
    fixed = bool(re.fullmatch(r'[A-Za-z0-9_-]{12,}', val)) and re.search(r'\d', val) and re.search(r'[A-Za-z]', val)
    if fixed:
        print('  CRÍTICO: inicio de sesión con contraseña FIJA dentro del código público (valor oculto)')
PY
  grep -oE 'service_role|sb_secret_[A-Za-z0-9]{4}' "$tmp/all.js" | sort -u | sed 's/$/ <- no debería estar en el navegador/'
  rm -rf "$tmp"
done
