#!/bin/bash
# Draait het testharnas tegen echte Workers AI-modellen, in WSL, binnen het gratis dagbudget. Alles in één script, zodat het niet van losse hulpbestanden afhangt:
#   1. synchroniseert de werkkopie en controleert dat ze gelijk is aan de repo (bern/dev/wsl-sync.sh; faalt luid)
#   2. gebruikt het OAuth-token van `wrangler login` alleen in het geheugen van dit proces
#   3. draait bern/tests/eval.ts (dat zelf het echte accountverbruik opvraagt en onder het plafond blijft) en kopieert de uitkomst naar de repo
#
# Gebruik (in WSL):  bash bern/dev/wsl-eval.sh <naam> [argumenten voor eval.ts]
#   bv.  bash bern/dev/wsl-eval.sh volledig-gemma --models=@cf/google/gemma-4-26b-a4b-it
# Uitkomst: bern/tests/runs/<UTC-datum>/<naam>.md en <naam>.raw.json
# Afsluitcodes: 0 gelukt · 2 geen ruimte in het dagbudget (er is niets verbruikt) · 3 synchronisatie mislukt · 4 geen token · 5 uitkomst niet gevonden
set -u
export PATH="$HOME/ginfinai-cf/tools/node-v24.22.3-linux-x64/bin:$PATH"
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAME="${1:?naam van de run ontbreekt}"; shift
DAY="$(date -u +%Y-%m-%d)"

bash "$REPO/bern/dev/wsl-sync.sh" > /tmp/wsl-eval-sync.log 2>&1 || { echo "SYNC MISLUKT:"; tail -5 /tmp/wsl-eval-sync.log; exit 3; }
tail -1 /tmp/wsl-eval-sync.log

WORK="${WORKCOPY:-$HOME/ginfinai-cf/app}"
cd "$WORK/bern" || exit 3
npx wrangler whoami > /dev/null 2>&1   # ververst het token indien nodig
export CF_ACCOUNT_ID=fab2c6f1c73df52bf2fc0300d70b483f
CF_API_TOKEN="$(grep -m1 '^oauth_token' "$HOME/.config/.wrangler/config/default.toml" | sed 's/.*= *"\(.*\)"/\1/')"
[ -n "$CF_API_TOKEN" ] || { echo "GEEN TOKEN: eerst opnieuw 'npx wrangler login' doen"; exit 4; }
export CF_API_TOKEN

cd "$WORK" || exit 3
LOG="/tmp/wsl-eval-$NAME.log"
node bern/tests/eval.ts --ceiling=9000 --budget=9000 --out="$NAME" "$@" > "$LOG" 2>&1
status=$?
grep -m1 'Budget:' "$LOG" | cut -c1-260
if grep -q "mag hoogstens 0 neuronen" "$LOG"; then echo "GEEN RUIMTE in het dagbudget; er is niets verbruikt"; exit 2; fi

mkdir -p "$REPO/bern/tests/runs/$DAY"
for ext in md raw.json; do
  [ -f "bern/tests/$NAME.$ext" ] && cp "bern/tests/$NAME.$ext" "$REPO/bern/tests/runs/$DAY/$NAME.$ext" || { echo "UITKOMST NIET GEVONDEN: bern/tests/$NAME.$ext (eval.ts exit $status)"; tail -5 "$LOG"; exit 5; }
done
echo "klaar (eval.ts exit $status): bern/tests/runs/$DAY/$NAME.md"
echo "eigen telling: $(node -e "console.log(Math.round(require('./bern/tests/$NAME.raw.json').meta.spent))") neuronen; administratie: $(cat bern/tests/.usage-ledger.json)"
exit $status
