#!/bin/bash
# Douczanie Texo (B3c): jedno polecenie robi wszystko, a każde przerwanie jest bezpieczne (to samo polecenie wznawia).
#   scripts/scanner-train/start.sh pomiar [--gentle]   krótki pomiar szybkości (ok. 200 obrazów, 10 kroków) i czas całej próby; nic nie zostaje
#   scripts/scanner-train/start.sh start [--gentle]    budowa zbioru (wznawialna) + trening 1 epoka; --gentle = chłodniej, wolniej
#   scripts/scanner-train/start.sh pauza               zatrzymuje po bieżącym kroku, zapisuje punkt kontrolny (to samo robi Ctrl+C)
#   scripts/scanner-train/start.sh status              gdzie jest trening i ile jeszcze
#   scripts/scanner-train/start.sh ocena               po próbie: wszystkie zbiory, porównanie z bazą i progami
# Zmienne: SCANNER_TRAIN_DIR (domyślnie ~/datasets/scanner-train), SCANNER_TRAIN_N (50000), SCANNER_TRAIN_PY (venv poza repo).
set -euo pipefail
cd "$(dirname "$0")/../.."
PY="${SCANNER_TRAIN_PY:-$HOME/.venvs/texo-distill/bin/python}"
DIR="${SCANNER_TRAIN_DIR:-$HOME/datasets/scanner-train}"
N="${SCANNER_TRAIN_N:-50000}"
S=scripts/scanner-train
cmd="${1:-start}"; shift || true
GENTLE=""; WORKERS=4; NICE=0
for a in "$@"; do if [ "$a" = "--gentle" ]; then GENTLE="--gentle"; WORKERS=2; NICE=10; fi; done
[ -x "$PY" ] || { echo "Brak venv: $PY (wymagane: torch, transformers, safetensors, numpy, pillow; patrz scripts/scanner-train/README.md)"; exit 1; }
case "$cmd" in
  pomiar)
    T="$DIR/pomiar"; rm -rf "$T"; mkdir -p "$T"
    nice -n "$NICE" "$PY" -I $S/build.py --out "$T/data" --n 200 --valid 16 --workers "$WORKERS" --shard 50 --project "$N" | grep -E "BUDOWA|plan|UWAGA"
    nice -n "$NICE" "$PY" -I $S/train.py --data "$T/data" --run "$T/run" --bs 16 --measure 10 --project "$N" $GENTLE 2>&1 | grep POMIAR
    rm -rf "$T" ;;
  start)
    rm -f "$DIR/run1/PAUSE"; mkdir -p "$DIR"
    # caffeinate -i: Mac nie zasypia w trakcie; nice: niższy priorytet w trybie łagodnym
    caffeinate -i nice -n "$NICE" "$PY" -I $S/build.py --out "$DIR/data" --n "$N" --workers "$WORKERS"
    caffeinate -i nice -n "$NICE" "$PY" -I $S/train.py --data "$DIR/data" --run "$DIR/run1" --epochs 1 --bs 16 $GENTLE ;;
  pauza) touch "$DIR/run1/PAUSE"; echo "Zatrzyma się po bieżącym kroku (kilka sekund). Wznowienie: start.sh start" ;;
  status) cat "$DIR/run1/status.json" 2>/dev/null || echo "brak przebiegu"; echo; tail -n 3 "$DIR/run1/train.log" 2>/dev/null || true ;;
  ocena) "$PY" -I $S/evaluate.py --ckpt "$DIR/run1/model-final.pt" --base-cache "$DIR/baza-odczyty.json" --out "$DIR/run1/ocena.md" ;;
  *) sed -n 2,9p "$0"; exit 2 ;;
esac
