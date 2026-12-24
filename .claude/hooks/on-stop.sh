#!/usr/bin/env bash
# Stop hook: gdy w repo są zmiany względem origin/main, uruchamia scripts/check.sh.
# exit 0 = wolno skończyć; exit 2 = wróć do poprawek (stderr trafia do agenta). Nigdy exit 1.
# Limit: 3 nieudane próby na sesję (licznik w $TMPDIR po session_id), potem komunikat i exit 0.
set -u
MAX=3

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" 2>/dev/null || exit 0

# session_id ze stdin (JSON); bez niego licznik wspólny dla repo.
SID="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(String(JSON.parse(s).session_id||"").replace(/[^A-Za-z0-9_-]/g,""))}catch(e){console.log("")}})' 2>/dev/null)"
COUNTER="${TMPDIR:-/tmp}/smart-kalkulator-stop-${SID:-nosession}"

# Zmiany względem origin/main (zacommitowane lub nie). js/vendor/decimal.js zmienia sam npm install.
BASE=origin/main
git rev-parse --verify -q "$BASE" >/dev/null || BASE=main
if git rev-parse --verify -q "$BASE" >/dev/null; then
  CHANGED="$( { git diff --name-only "$BASE" -- . ':!js/vendor/decimal.js' || echo 'błąd gita'; git ls-files -o --exclude-standard; } 2>/dev/null)"
  if [ -z "$CHANGED" ]; then rm -f "$COUNTER"; exit 0; fi
fi

# Odcisk całego kodu (pliki śledzone i nowe, bez ignorowanych), liczony na kopii indeksu, więc nie rusza repo.
# Kod, który już raz przeszedł, nie jest sprawdzany ponownie; każda zmiana pliku daje nowy odcisk.
PASSED="$(git rev-parse --git-path check-passed)"
fingerprint() (
  T="$(mktemp -d "${TMPDIR:-/tmp}/stop-odcisk.XXXXXX")" || exit 1
  trap 'rm -rf "$T"' EXIT
  mkdir "$T/obj" && cp -p "$(git rev-parse --git-path index)" "$T/index" || exit 1
  GIT_ALTERNATE_OBJECT_DIRECTORIES="$(git rev-parse --path-format=absolute --git-path objects)"
  export GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_OBJECT_DIRECTORY="$T/obj" GIT_INDEX_FILE="$T/index"
  git add -A 2>/dev/null && git write-tree
)
FP="$(fingerprint)"
if [ -n "$FP" ] && [ "$FP" = "$(cat "$PASSED" 2>/dev/null)" ]; then rm -f "$COUNTER"; exit 0; fi

# Trzy przypadki bez ponownych testów, wszystkie tylko dla wypchniętego kodu bez niezapisanych zmian
# (nowe pliki .md to notatki i raporty, nie idą do wydania). Każda wątpliwość = testy.
SHA="$(git rev-parse HEAD 2>/dev/null)"
if ST="$(git status --porcelain --untracked-files=all -- . ':!js/vendor/decimal.js' 2>/dev/null)" && [ -z "$(printf '%s' "$ST" | grep -vE '^\?\? .*\.md"?$')" ] && [ -n "$(git branch -r --contains HEAD 2>/dev/null)" ]; then
  # 1. Nic tu nie powstało (np. recenzja): historia HEAD tej kopii to samo przełączanie gałęzi.
  # Bez „Fast-forward”: tak wchodzi też praca z drugiej kopii repo.
  MOVES="$(git log -g --format='[%gs]' HEAD 2>/dev/null)"
  if [ -n "$MOVES" ] && ! printf '%s\n' "$MOVES" | grep -qvE '^\[((reset|checkout|clone|branch): .*)?\]$'; then rm -f "$COUNTER"; exit 0; fi
  # 2. CI (ten sam check.sh) jest już zielone dla tego commita.
  # 3. CI właśnie go sprawdza: bez zielonego CI i tak nic nie wejdzie do main. Porażkę CI odsyła ten, kto pilnuje PR.
  # Awaria GitHuba, brak przebiegu, porażka, przerwanie i przebieg starszy niż 30 min = testy tutaj.
  # Tuż po pushu przebieg pojawia się po chwili, stąd trzy próby.
  for TRY in 1 2 3; do
    CI="$(timeout 20 gh run list --workflow check.yml --commit "$SHA" --limit 1 --json headSha,status,conclusion,createdAt --jq '.[] | .headSha + " " + (if .conclusion == "success" or ((.status == "queued" or .status == "pending" or .status == "in_progress") and now - (.createdAt | fromdate) < 1800) then "ok" else "nie" end)' 2>/dev/null)" || break
    if [ "$CI" = "$SHA ok" ]; then rm -f "$COUNTER"; exit 0; fi
    [ -z "$CI" ] && [ "$TRY" -lt 3 ] || break
    sleep 5
  done
fi

TRIES="$(cat "$COUNTER" 2>/dev/null || echo 0)"
case "$TRIES" in ''|*[!0-9]*) TRIES=0 ;; esac
if [ "$TRIES" -ge "$MAX" ]; then
  printf '{"systemMessage":"scripts/check.sh nie przechodzi po %s próbach w tej sesji. Hook przestaje blokować. Uruchom scripts/check.sh ręcznie i popraw przed PR."}\n' "$MAX"
  exit 0
fi

OUT="$(mktemp -t on-stop.XXXXXX)"
trap 'rm -f "$OUT"' EXIT
if scripts/check.sh >"$OUT" 2>&1; then
  rm -f "$COUNTER"
  # Zapisz odcisk tylko, gdy kod nie zmienił się w trakcie testów.
  if [ -n "$FP" ] && [ "$FP" = "$(fingerprint)" ]; then echo "$FP" >"$PASSED"; fi
  exit 0
fi

echo $((TRIES + 1)) >"$COUNTER"
{
  echo "scripts/check.sh nie przechodzi (próba $((TRIES + 1)) z $MAX). Popraw przyczynę, nie sprawdzenie; nie edytuj check.sh ani hooków."
  sed -n '/^== czas bramki/,$p' "$OUT"
  echo "--- szczegóły ---"
  { awk '/^== (lint|typy)/{buf="";inb=1} inb{buf=buf $0 "\n"} /^-- (lint|typy).*BŁĄD/{printf "%s", buf} /^-- /{inb=0}' "$OUT"
    sed -n '/^✗ test/,/^✗ koniec/p' "$OUT"; } | head -60
} >&2
exit 2
