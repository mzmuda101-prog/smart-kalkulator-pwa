"""Klient prep.mjs: obrazy PIL -> tablice uint8 384x384 przygotowane kodem apki (Node + WASM), przez potoki."""
import struct
import subprocess
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]


class Prep:
    def __init__(self):
        self.p = subprocess.Popen(["node", str(ROOT / "scripts/scanner-train/prep.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()

    def _send(self, im):
        im = im.convert("RGBA")
        self.p.stdin.write(struct.pack("<II", *im.size) + im.tobytes())

    def _recv(self):
        n = struct.unpack("<I", self.p.stdout.read(4))[0]
        return self.p.stdout.read(n)  # zlib(384*384 uint8): trzymamy skompresowane (zbiór na dysku), rozpakowuje unpack()

    def blobs(self, images):
        """Lista obrazów PIL -> lista bajtów (zlib). Wysyłka i odbiór naprzemiennie w małych paczkach (bufory potoków są skończone)."""
        out = []
        for i in range(0, len(images), 4):
            chunk = images[i:i + 4]
            for im in chunk:
                self._send(im)
            self.p.stdin.flush()
            out += [self._recv() for _ in chunk]
        return out

    def close(self):
        if self.p.poll() is None:
            self.p.stdin.close()
            self.p.wait(timeout=30)


def unpack(blob):
    return np.frombuffer(zlib.decompress(blob), np.uint8).reshape(384, 384)
