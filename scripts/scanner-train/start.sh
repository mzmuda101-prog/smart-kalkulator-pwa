#!/bin/bash
# Douczanie Texo (B3c): jedno polecenie robi wszystko, a każde przerwanie jest bezpieczne (to samo polecenie wznawia).
#   scripts/scanner-train/start.sh pomiar [--gentle]   krótki pomiar szybkości (ok. 200 obrazów, 10 kroków) i czas całej próby; nic nie zostaje
#   scripts/scanner-train/start.sh start [--gentle]    walidacja + budowa zbioru (wznawialna) + trening 1 epoka; --gentle = chłodniej, wolniej
#   scripts/scanner-train/start.sh pauza               zatrzymuje po bieżącym kroku, zapisuje punkt kontrolny (to samo robi Ctrl+C)
#   scripts/scanner-train/start.sh status              gdzie jest trening i ile jeszcze
#   scripts/scanner-train/start.sh ocena               po próbie: uśrednienie wag z bazą (udział z walidacji), potem pięć zbiorów i progi
# Zmienne: SCANNER_TRAIN_PROBA (numer próby, domyślnie 2: katalogi data2 i run2; próba 1 zostaje w data i run1),
#          SCANNER_TRAIN_DIR (domyślnie ~/datasets/scanner-train), SCANNER_TRAIN_N (50000), SCANNER_TRAIN_PY (venv poza repo).
set -euo pipefail
cd "$(dirname "$0")/../.."
PY="${SCANNER_TRAIN_PY:-$HOME/.venvs/texo-distill/bin/python}"
DIR="${SCANNER_TRAIN_DIR:-$HOME/datasets/scanner-train}"
N="${SCANNER_TRAIN_N:-50000}"
P="${SCANNER_TRAIN_PROBA:-2}"
[ "$P" != 1 ] || { echo "Próba 1 jest zamknięta (data, run1); ustaw SCANNER_TRAIN_PROBA=2 albo więcej"; exit 1; }
DATA="$DIR/data$P"; RUN="$DIR/run$P"; WAL="$DIR/walidacja"
S=scripts/scanner-train
cmd="${1:-start}"; shift || true
GENTLE=""; WORKERS=4; NICE=0
for a in "$@"; do if [ "$a" = "--gentle" ]; then GENTLE="--gentle"; WORKERS=2; NICE=10; fi; done
[ -x "$PY" ] || { echo "Brak venv: $PY (wymagane: torch, transformers, safetensors, numpy, pillow, pyarrow; patrz scripts/scanner-train/README.md)"; exit 1; }
case "$cmd" in
  pomiar)
    T="$DIR/pomiar"; rm -rf "$T"; mkdir -p "$T"
    nice -n "$NICE" "$PY" -I $S/build.py --out "$T/data" --n 200 --bez-kontroli --workers "$WORKERS" --shard 50 --project "$N" | grep -E "BUDOWA|plan|UWAGA"
    nice -n "$NICE" "$PY" -I $S/train.py --data "$T/data" --run "$T/run" --bs 16 --measure 10 --project "$N" $GENTLE 2>&1 | grep POMIAR
    rm -rf "$T" ;;
  start)
    mkdir -p "$RUN"; rm -f "$RUN/PAUSE"
    # caffeinate -i: Mac nie zasypia w trakcie; nice: niższy priorytet w trybie łagodnym
    caffeinate -i nice -n "$NICE" "$PY" -I $S/valid.py --out "$WAL"
    caffeinate -i nice -n "$NICE" "$PY" -I $S/build.py --out "$DATA" --valid "$WAL" --n "$N" --workers "$WORKERS"
    caffeinate -i nice -n "$NICE" "$PY" -I $S/train.py --data "$DATA" --valid "$WAL" --run "$RUN" --epochs 1 --bs 16 $GENTLE ;;
  pauza) touch "$RUN/PAUSE"; echo "Zatrzyma się po bieżącym kroku (kilka sekund). Wznowienie: start.sh start" ;;
  status) cat "$RUN/status.json" 2>/dev/null || echo "brak przebiegu"; echo; grep walidacja "$RUN/train.log" 2>/dev/null | tail -n 2 || true; tail -n 3 "$RUN/train.log" 2>/dev/null || true ;;
  ocena)
    "$PY" -I $S/blend.py --ckpt "$RUN/model-final.pt" --valid "$WAL" --out "$RUN/model-mix.pt" | tee "$RUN/mix.md"
    "$PY" -I $S/evaluate.py --ckpt "$RUN/model-mix.pt" --base-cache "$DIR/baza-odczyty.json" --out "$RUN/ocena.md" ;;
  *) sed -n 2,10p "$0"; exit 2 ;;
esac
