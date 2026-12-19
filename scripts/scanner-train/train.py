"""B3c: douczanie Texo na MPS (pełne wagi). Jedno polecenie robi wszystko (patrz start.sh); tu sam trening.
Przerwanie jest bezpieczne: Ctrl+C / SIGTERM / plik PAUSE w katalogu przebiegu kończą bieżący krok, zapisują punkt kontrolny i wychodzą kodem 0;
ten sam start wznawia od tego kroku (kolejność próbek wynika z ziarna, harmonogram uczenia z numeru kroku).
Tryb łagodny (--gentle): niższy priorytet procesu, przerwa po każdym kroku (praca GPU ok. 60% czasu) i dłuższa pauza, gdy macOS ogranicza procesor.
Użycie: python -I train.py --data DIR --run DIR [--valid DIR --epochs 1 --bs 16 --lr 5e-5 --gentle --max-steps N --measure N]"""
import argparse
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import data as D  # noqa: E402
import texo as T  # noqa: E402
import valid as V  # noqa: E402

STOP = {"flag": False, "why": ""}


def _stop(sig, _frm):
    STOP["flag"], STOP["why"] = True, signal.Signals(sig).name


def lr_at(step, total, base, warm):
    if step < warm:
        return base * (step + 1) / warm
    p = (step - warm) / max(total - warm, 1)
    return base * (0.1 + 0.9 * 0.5 * (1 + np.cos(np.pi * min(p, 1.0))))


def throttled():
    """macOS ogranicza procesor (nagrzany Mac)? `pmset -g therm` wypisuje CPU_Speed_Limit < 100."""
    try:
        o = subprocess.run(["pmset", "-g", "therm"], capture_output=True, text=True, timeout=5).stdout
        for line in o.splitlines():
            if "CPU_Speed_Limit" in line:
                return int(line.split("=")[1]) < 100
    except Exception:
        pass
    return False


def check(model, data, dev, step, hist, say):
    """Walidacja na wszystkich zbiorach z valid.py (pismo, crohme, druk, zdjecia). Pierwszy wpis to baza: starą umiejętność porównujemy z nią,
    żeby regres (jak w próbie 1: druk 5 -> 13%) było widać w trakcie, a nie po fakcie. Surowe wagi są trochę gorsze niż po uśrednieniu (blend.py)."""
    if not data:
        return
    model.eval()
    r = V.cer(model, data, dev)
    hist.append((step, r))
    b = hist[0][1]
    worse = [s for s in r if s != "pismo" and r[s] > 1.5 * b[s] + 1]
    say(f"  walidacja, krok {step}: " + ", ".join(f"{s} {c:.1f}% (baza {b[s]:.1f})" for s, c in r.items()) + (f"  UWAGA, REGRES: {', '.join(worse)}" if worse else ""))


def save_ckpt(path, model, opt, step, extra):
    tmp = str(path) + ".tmp"
    torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "step": step, **extra}, tmp)
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--run", required=True)
    ap.add_argument("--epochs", type=float, default=1.0)
    ap.add_argument("--bs", type=int, default=16)
    ap.add_argument("--valid", help="katalog z valid.py (walidacja w trakcie)")
    ap.add_argument("--lr", type=float, default=5e-5, help="próba 1 miała 1e-4 i przestrzeliła: uśrednione w połowie drogi wagi były lepsze także na arkuszu-01")
    ap.add_argument("--warmup", type=int, default=100)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--ckpt-every", type=int, default=200)
    ap.add_argument("--val-every", type=int, default=500)
    ap.add_argument("--gentle", action="store_true")
    ap.add_argument("--max-steps", type=int, default=0, help="zatrzymaj po tylu krokach (test); harmonogram dalej liczony do końca epoki")
    ap.add_argument("--project", type=int, default=50000, help="przy --measure: dla ilu obrazów podać czas całej próby")
    ap.add_argument("--measure", type=int, default=0, help="tylko zmierz szybkość na N krokach i wypisz czas całej próby (bez zapisu punktów)")
    a = ap.parse_args()
    run = Path(a.run)
    run.mkdir(parents=True, exist_ok=True)
    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)
    if a.gentle:
        os.nice(10)
    torch.manual_seed(a.seed)
    dev = T.device()
    ds, vs = D.Shards(a.data, "train"), V.load(a.valid) if a.valid and not a.measure else {}
    n = len(ds)
    per_epoch = n // a.bs
    total = int(per_epoch * a.epochs)
    perm = np.concatenate([np.random.default_rng(a.seed + e).permutation(n) for e in range(int(np.ceil(a.epochs)))])
    model = T.Texo.pretrained().to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=0.01)
    step = 0
    ck = run / "ckpt.pt"
    hist = []
    if ck.exists() and not a.measure:
        c = torch.load(ck, map_location="cpu")
        model.load_state_dict(c["model"])
        opt.load_state_dict(c["opt"])
        step, hist = c["step"], c.get("hist", [])
        print(f"wznawiam od kroku {step}/{total}", flush=True)
    t0, s0 = time.time(), step
    warm_t = None
    ema = None
    log = open(run / "train.log", "a")

    def say(msg):
        print(msg, flush=True)
        log.write(msg + "\n")
        log.flush()

    say(f"próbek {n}, krok {a.bs}, kroków {total}, urządzenie {dev}, tryb {'łagodny' if a.gentle else 'pełny'}")
    stop_at = (step + a.measure) if a.measure else (a.max_steps or total)
    stop_at = min(stop_at, total)
    if step == 0 and not hist:
        check(model, vs, dev, 0, hist, say)
        t0 = time.time()
    while step < stop_at and not STOP["flag"]:
        if (run / "PAUSE").exists():
            STOP["flag"], STOP["why"] = True, "plik PAUSE"
            break
        ts = time.time()
        idx = perm[step * a.bs:(step + 1) * a.bs]
        u8, dec, lab = D.batch(ds, idx)
        for g in opt.param_groups:
            g["lr"] = lr_at(step, total, a.lr, a.warmup)
        model.train()
        for m in model.enc.modules():  # statystyki BatchNorm zamrożone: mała paczka i inny rozkład obrazów zepsułyby je
            if isinstance(m, torch.nn.BatchNorm2d):
                m.eval()
        logits = model(torch.from_numpy(u8).to(dev), torch.from_numpy(dec).to(dev))
        loss = torch.nn.functional.cross_entropy(logits.reshape(-1, logits.shape[-1]), torch.from_numpy(lab).to(dev).reshape(-1), ignore_index=-100)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        step += 1
        if a.measure and step - s0 == 2:
            warm_t, warm_s = time.time(), step  # rozruch (kompilacja shaderów MPS) poza pomiarem
        lv = float(loss.item())  # synchronizuje GPU: czas kroku jest prawdziwy
        ema = lv if ema is None else 0.98 * ema + 0.02 * lv
        dt = time.time() - ts
        if a.gentle:
            time.sleep(dt * 0.67)
            if step % 25 == 0:
                while throttled() and not STOP["flag"]:
                    say("  Mac się grzeje (macOS ogranicza procesor), czekam 30 s")
                    time.sleep(30)
        if step % 10 == 0 or step == stop_at:
            el = time.time() - t0
            sps = (step - s0) / max(el, 1e-9)
            eta = (total - step) / max(sps, 1e-9)
            mem = torch.mps.driver_allocated_memory() / 1e9 if dev == "mps" else 0
            say(f"krok {step}/{total}  strata {ema:.3f}  {sps:.2f} kr/s ({sps * a.bs:.1f} obr/s)  do końca ok. {eta / 60:.0f} min  pamięć GPU {mem:.1f} GB")
            (run / "status.json").write_text(json.dumps({"step": step, "total": total, "loss": ema, "steps_per_s": sps, "eta_min": eta / 60, "state": "działa"}))
        if not a.measure and (step % a.ckpt_every == 0):
            save_ckpt(ck, model, opt, step, {"hist": hist})
        if not a.measure and step % a.val_every == 0 and step < total:
            check(model, vs, dev, step, hist, say)
    if a.measure:
        el = time.time() - (warm_t or t0)
        sps = (step - (warm_s if warm_t else s0)) / el
        say(f"POMIAR: {sps:.3f} kr/s, {sps * a.bs:.1f} obr/s, pamięć GPU {torch.mps.driver_allocated_memory() / 1e9:.1f} GB; {a.project} obrazów × {a.epochs:g} epoka = {a.project * a.epochs / (sps * a.bs) / 60:.0f} min treningu (tryb {'łagodny' if a.gentle else 'pełny'})")
        return
    if step >= total and (not hist or hist[-1][0] < total):
        check(model, vs, dev, step, hist, say)
    save_ckpt(ck, model, opt, step, {"hist": hist})
    state = "pauza" if STOP["flag"] else ("gotowe" if step >= total else f"zatrzymane na {step}")
    if step >= total:
        torch.save(model.state_dict(), run / "model-final.pt")
    (run / "status.json").write_text(json.dumps({"step": step, "total": total, "loss": ema, "state": state, "why": STOP["why"]}))
    say(f"{state} (krok {step}/{total}){' przyczyna: ' + STOP['why'] if STOP['why'] else ''}. Punkt kontrolny: {ck}")


if __name__ == "__main__":
    main()
