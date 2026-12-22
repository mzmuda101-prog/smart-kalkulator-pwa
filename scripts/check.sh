#!/usr/bin/env bash
# Szybka bramka przed PR: lint, typy i testy Node (bez przeglądarki, ok. 2 min).
# Uruchamia wszystkie kroki, na końcu drukuje listę porażek; kod != 0, gdy cokolwiek padło.
# Używana lokalnie, w Stop hooku agenta i w CI (.github/workflows/check.yml).
# Poza bramką (celowo): npm run test:e2e (Playwright, wolne; pełny zestaw robi CI — patrz skill verify)
# i npm run check:steps (wymaga SymPy w .venv; odpalaj ręcznie po zmianach w krokach).
set -u
cd "$(dirname "$0")/.."

FAILED=()
LOG="$(mktemp -t check.XXXXXX)"
trap 'rm -f "$LOG"' EXIT

step() { # step "nazwa" polecenie...
  local name="$1"; shift
  local t0=$SECONDS
  echo "== $name"
  if "$@"; then
    echo "-- $name: OK ($((SECONDS - t0)) s)"
  else
    echo "-- $name: BŁĄD ($((SECONDS - t0)) s)"
    FAILED+=("$name")
  fi
}

T0=$SECONDS
step "lint (biome)" npm run lint --silent
step "typy (tsc, // @ts-check)" npm run check --silent
# Runner repo: strażniki wydania pierwsi, zestawy równolegle, każdy z limitem czasu.
step "testy Node (scripts/run-tests.mjs)" bash -c 'node scripts/run-tests.mjs 2>&1 | tee "$0"; exit "${PIPESTATUS[0]}"' "$LOG"
# Każdy plik z scripts/ci/ to krok bramki (opis w scripts/ci/README.md). Nowy test dodaje się, wrzucając
# plik do scripts/ci/, bez zmian tutaj.
for f in scripts/ci/*.js scripts/ci/*.mjs; do
  [ -e "$f" ] && step "ci: $(basename "$f")" node "$f"
done

echo
echo "== czas bramki: $((SECONDS - T0)) s"
if [ "${#FAILED[@]}" -eq 0 ]; then
  echo "check.sh: wszystko przechodzi"
  exit 0
fi
echo "check.sh: NIE PRZESZŁO:"
for f in "${FAILED[@]}"; do echo "  - $f"; done
# Które zestawy testów padły (linie z podsumowania run-tests.mjs).
grep -E '^ +test/.*\(exit ' "$LOG" | sed 's/^ */    zestaw: /' || true
exit 1
