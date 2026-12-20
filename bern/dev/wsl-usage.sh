#!/bin/bash
# Toont het echte Workers AI-verbruik van het account voor een UTC-dag (standaard vandaag), uit de analytics van Cloudflare. Kost geen neuronen.
# Gebruik (in WSL):  bash bern/dev/wsl-usage.sh [JJJJ-MM-DD]
# De analytics lopen enkele minuten (tot ±25) achter op de werkelijkheid.
set -u
export PATH="$HOME/ginfinai-cf/tools/node-v24.22.3-linux-x64/bin:$PATH"
WORK="${WORKCOPY:-$HOME/ginfinai-cf/app}"
cd "$WORK/bern" || exit 3
npx wrangler whoami > /dev/null 2>&1
TOKEN="$(grep -m1 '^oauth_token' "$HOME/.config/.wrangler/config/default.toml" | sed 's/.*= *"\(.*\)"/\1/')"
[ -n "$TOKEN" ] || { echo "GEEN TOKEN"; exit 4; }
export TOKEN DAY="${1:-$(date -u +%Y-%m-%d)}" WORK
cat > /tmp/wsl-usage.ts <<'TS'
const { neuronsUsedToday } = await import(process.env.WORK + '/bern/tests/usage.ts')
const n = await neuronsUsedToday('fab2c6f1c73df52bf2fc0300d70b483f', process.env.TOKEN!, process.env.DAY!)
console.log(`UTC-dag ${process.env.DAY}: ${n === null ? 'onbekend' : Math.round(n)} van 10000 neuronen (${new Date().toISOString().slice(11, 16)} UTC)`)
TS
node /tmp/wsl-usage.ts
