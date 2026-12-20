#!/bin/bash
# Kopieert de repo (zonder node_modules, builds en .git) naar een werkkopie in WSL met Linux-afhankelijkheden, bouwt het kennisblok en CONTROLEERT
# dat de belangrijkste bestanden daarna identiek zijn. Faalt luid als dat niet zo is: een meting op verouderde code is waardeloos (gebeurde op 17 december 2026,
# toen een hulpscript in de tijdelijke map was verdwenen en de kopie stil niet bijgewerkt werd).
#
# Gebruik (in WSL):  bash /mnt/c/.../Ginfinai/bern/dev/wsl-sync.sh        Werkkopie: ~/ginfinai-cf/app (WORKCOPY=... om te wijzigen)
set -u
export PATH="$HOME/ginfinai-cf/tools/node-v24.22.3-linux-x64/bin:$PATH"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DST="${WORKCOPY:-$HOME/ginfinai-cf/app}"
[ -d "$DST" ] || { echo "SYNC-FOUT: werkkopie $DST bestaat niet (eerst aanmaken en 'npm ci' doen in bern/)" >&2; exit 3; }
[ -f "$SRC/bern/src/handler.ts" ] || { echo "SYNC-FOUT: bronmap $SRC lijkt niet de repo" >&2; exit 3; }

cd "$SRC" || exit 3
tar --exclude=./node_modules --exclude=./bern/node_modules --exclude=./.next --exclude=./.open-next --exclude=./.wrangler --exclude=./bern/.wrangler --exclude=./.git -cf - . | (cd "$DST" && tar -xf -) \
  || { echo "SYNC-FOUT: kopiëren mislukt" >&2; exit 3; }

cd "$DST/bern" || exit 3
[ -d node_modules/.bin ] || npm ci --no-audit --no-fund >&2 || { echo "SYNC-FOUT: npm ci mislukt" >&2; exit 3; }
node ../scripts/build-bern-knowledge.mjs >&2 || { echo "SYNC-FOUT: kennisblok bouwen mislukt" >&2; exit 3; }

# Controle: dezelfde bestanden als in de repo
bad=0
for f in src/handler.ts src/register.ts src/amounts.ts src/jevorm.ts src/prompt.ts src/knowledge.generated.ts tests/eval.ts tests/usage.ts tests/checks.ts tests/conversations.json; do
  if [ "$f" = "src/knowledge.generated.ts" ]; then
    # gegenereerd in beide mappen: vergelijk de inhoud na de bouw hierboven met een verse bouw in de bronmap niet nodig; controleer alleen dat de je-vorm bestaat
    grep -q "KNOWLEDGE_JE" "$DST/bern/$f" || { echo "SYNC-FOUT: $f mist KNOWLEDGE_JE" >&2; bad=1; }
    continue
  fi
  a=$(md5sum < "$SRC/bern/$f" | cut -d' ' -f1); b=$(md5sum < "$DST/bern/$f" 2>/dev/null | cut -d' ' -f1)
  [ "$a" = "$b" ] || { echo "SYNC-FOUT: $f in de werkkopie wijkt af van de repo" >&2; bad=1; }
done
[ "$bad" = 0 ] || exit 3
echo "sync ok: $(cd "$SRC" && git rev-parse --short HEAD 2>/dev/null || echo '?') -> $DST" >&2
