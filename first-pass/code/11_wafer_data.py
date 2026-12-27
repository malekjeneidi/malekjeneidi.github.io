"""Load the WM-811K wafer maps: 811,457 real wafers, each a picture of which chips passed and which failed.

The file is a Python pickle, which can run code when opened, so only the handful of types it needs are allowed.
Source: Wu, Jang and Chen (2015), MIR Lab, National Taiwan University. Kaggle copy, CC0: kaggle.com/datasets/qingyi/wm811k-wafer-map
Each map is shrunk to 32 x 32 with two layers: the share of chips that failed in each cell, and where the wafer is.
"""
import codecs, io, pickle, urllib.request, zipfile
from pathlib import Path
import numpy as np

WORK = Path(__file__).parent / "work"; WORK.mkdir(exist_ok=True)
URL = "https://www.kaggle.com/api/v1/datasets/download/qingyi/wm811k-wafer-map"
NAMES = ["none", "Center", "Donut", "Edge-Loc", "Edge-Ring", "Loc", "Near-full", "Random", "Scratch"]; S = 32


class Stub:
    def __init__(self, *a, **k): self.args = a
    def __setstate__(self, s): self.state = s


class Safe(pickle.Unpickler):
    def find_class(self, m, n):
        if m.startswith("numpy") and n in ("_reconstruct", "scalar", "ndarray", "dtype"):
            c = np._core.multiarray; return {"_reconstruct": c._reconstruct, "scalar": c.scalar, "ndarray": np.ndarray, "dtype": np.dtype}[n]
        if m in ("__builtin__", "builtins") and n == "slice": return slice
        if m in ("copy_reg", "copyreg"): return lambda *a: Stub()
        if m == "_codecs" and n == "encode": return codecs.encode
        if m.startswith("pandas"): return (lambda *a, **k: Stub(*a)) if n.startswith("_") else Stub
        raise pickle.UnpicklingError(f"not allowed: {m}.{n}")


def shrink(m):
    """Average over cells of the 32 x 32 grid. Returns the failed share and the share covered by wafer, 0 to 255."""
    h, w = m.shape; on = (m > 0).astype(np.float32); bad = (m == 2).astype(np.float32)
    def pull(n):                       # how much of each source row lands in each target row
        e = np.linspace(0, n, S + 1); a = np.maximum(0, np.minimum(e[1:, None], np.arange(1, n + 1)) - np.maximum(e[:-1, None], np.arange(n))); return (a / a.sum(1, keepdims=True)).astype(np.float32)
    r, c = pulls.setdefault(h, pull(h)), pulls.setdefault(w, pull(w)); on, bad = r @ on @ c.T, r @ bad @ c.T
    return np.stack([np.where(on > .01, bad / np.maximum(on, .01), 0), on]) * 255


pulls = {}


def main():
    f = WORK / "wm811k.zip"
    if not f.exists(): urllib.request.urlretrieve(URL, f)
    z = zipfile.ZipFile(f).open("LSWMD.pkl"); _, blocks, _, _ = Safe(io.BufferedReader(z, 1 << 22), encoding="latin1").load().state["_data"].state
    maps, lot, _, kind = blocks[1]; label = np.array([NAMES.index(str(k.ravel()[0])) if k.size else -1 for k in kind], np.int8)
    lot = np.array([int(str(v)[3:]) for v in lot], np.int32); ok = np.array([min(m.shape) >= 15 for m in maps])
    x = np.zeros((len(maps), 2, S, S), np.uint8); dies = np.zeros(len(maps), np.int32); bad = dies.copy()
    for i, m in enumerate(maps):
        if ok[i]: x[i] = shrink(m).round()
        dies[i], bad[i] = (m > 0).sum(), (m == 2).sum()
    np.savez(WORK / "wafers.npz", x=x[ok], label=label[ok], lot=lot[ok], slot=blocks[0][1][ok].astype(np.int8), dies=dies[ok], bad=bad[ok])
    import collections
    print("wafers", len(maps), "| too small to use", int((~ok).sum()), "| labelled", int((label[ok] >= 0).sum()), "| lots", len(set(lot)), {NAMES[k]: v for k, v in sorted(collections.Counter(label[ok].tolist()).items()) if k >= 0})
    # a few real maps at full size, for the web pages: the picks are random, 9 of each pattern
    rng = np.random.default_rng(1); pick = [i for k in range(9) for i in rng.choice(np.flatnonzero(ok & (label == k) & (np.array([m.size for m in maps]) < 4200)), 40, replace=False)]
    np.savez(WORK / "samples.npz", idx=np.array(pick), kept=np.cumsum(ok)[pick] - 1, **{f"m{i}": maps[i] for i in pick})


if __name__ == "__main__": main()
