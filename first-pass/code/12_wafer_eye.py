"""Teach a small neural network to spot defect patterns on a wafer, then test it honestly.

Rules set before looking at results:
  Data     The 172,950 wafers that experts labelled: 8 defect patterns, or none.
  Split    By production lot, so wafers made together never sit on both sides. 60% of lots train the network,
           20% choose when to stop, 20% are the final test, opened once. Lots are dealt at random, seed 1.
  Trap     The same network is trained again with wafers dealt at random, ignoring lots, the way it is often done.
           If the score is higher, that gap is the part that comes from seeing sister wafers.
  Network  Four small convolution layers and an average, about 60,000 weights, so it can run in a web page. Trained
           on turned and flipped copies. At most 25,000 wafers with no pattern are used for training. The final test keeps them all.
  Scores   Macro F1 over the 9 classes (each counts the same, however rare). For the yes or no question, is there a
           pattern: share of patterned wafers caught and share of clean wafers flagged. 95% ranges come from
           resampling whole lots 1,000 times.
  Usage    python 12_wafer_eye.py lots | random | report | losses
"""
import json, sys, time
from pathlib import Path
import numpy as np, torch
from torch import nn
from sklearn.metrics import confusion_matrix, f1_score

H = Path(__file__).parent; D = H.parent / "data"; W = H / "work"
NAMES = ["none", "Center", "Donut", "Edge-Loc", "Edge-Ring", "Loc", "Near-full", "Random", "Scratch"]


def net():
    c = lambda a, b: [nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU()]
    return nn.Sequential(*c(2, 24), *c(24, 32), nn.MaxPool2d(2), *c(32, 48), nn.MaxPool2d(2), *c(48, 80), nn.Flatten(2), Mean(), nn.Dropout(.2), nn.Linear(80, 9))


class Mean(nn.Module):
    def forward(self, x): return x.mean(2)


def split(mode, z, label, lot):
    rng = np.random.default_rng(1); i = np.flatnonzero(label >= 0)
    if mode == "lots": lots = np.unique(lot[i]); g = dict(zip(lots, rng.random(len(lots)))); u = np.array([g[k] for k in lot[i]])
    else: u = rng.random(len(i))
    return i[u < .6], i[(u >= .6) & (u < .8)], i[u >= .8]


def scores(m, x, i):
    m.eval(); out = []
    with torch.no_grad():
        for a in range(0, len(i), 2048): out.append(torch.softmax(m(x[i[a:a + 2048]].float() / 255), 1).numpy())
    return np.concatenate(out)


def train(mode):
    torch.manual_seed(1); torch.set_num_threads(2); z = np.load(W / "wafers.npz"); label, lot = z["label"], z["lot"]; x = torch.from_numpy(z["x"]); rng = np.random.default_rng(2)
    tr, va, te = split(mode, z, label, lot); clean = tr[label[tr] == 0]; tr = np.r_[tr[label[tr] > 0], rng.choice(clean, min(25000, len(clean)), replace=False)]
    y = torch.from_numpy(label.astype(np.int64)); m = net(); E, B = 22, 256; print(mode, "weights", sum(p.numel() for p in m.parameters()), "train", len(tr), "choose", len(va), "test", len(te), flush=True)
    n = np.bincount(label[tr], minlength=9); wt = torch.tensor((n.max() / n) ** .4, dtype=torch.float32); loss = nn.CrossEntropyLoss(wt, label_smoothing=.03)
    opt = torch.optim.AdamW(m.parameters(), 3e-3, weight_decay=1e-3); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, E * (len(tr) // B)); best = 0
    for e in range(E):
        m.train(); p = rng.permutation(tr); t = time.time()
        for a in range(0, len(p) - B, B):
            b = x[p[a:a + B]].float() / 255; k = rng.integers(4); b = torch.rot90(b, int(k), (2, 3)); b = b.flip(3) if rng.random() < .5 else b
            opt.zero_grad(); loss(m(b), y[p[a:a + B]]).backward(); opt.step(); sch.step()
        f = f1_score(label[va], scores(m, x, va).argmax(1), average="macro")
        if f > best: best = f; torch.save(m.state_dict(), W / f"eye_{mode}.pt")
        print(e, round(f, 4), round(time.time() - t), "s", flush=True)
    m.load_state_dict(torch.load(W / f"eye_{mode}.pt")); np.savez(W / f"eye_{mode}.npz", test=te, prob=scores(m, x, te)); print(mode, "done")


def losses(z):
    """What each pattern costs: failed chips beyond the typical loss of the 200 clean wafers closest to it in size."""
    label = z["label"]; i = np.flatnonzero(label >= 0); y, dies, rate = label[i], z["dies"][i], z["bad"][i] / z["dies"][i]; clean = np.flatnonzero(y == 0); clean = clean[np.argsort(dies[clean], kind="stable")]; size = dies[clean]; base = np.zeros(len(i))
    for d in np.unique(dies):
        near = clean[np.argsort(np.abs(size - d), kind="stable")[:200]] if (size == d).sum() < 200 else clean[size == d]; base[dies == d] = np.median(rate[near])
    extra = (rate - base) * dies
    return {"normal_fail_rate": float(np.median(rate[clean])), "loss": {NAMES[k]: {"wafers": int((y == k).sum()), "fail_rate": float(rate[y == k].mean()), "normal": float(base[y == k].mean()), "extra_chips": float(extra[y == k].sum())} for k in range(1, 9)}}


def report():
    z = np.load(W / "wafers.npz"); label, lot, x = z["label"], z["lot"], torch.from_numpy(z["x"]); out = {"names": NAMES}
    for mode in ("lots", "random"):
        r = np.load(W / f"eye_{mode}.npz"); te, p = r["test"], r["prob"]; y, g = label[te], p.argmax(1); L = lot[te]; u, inv = np.unique(L, return_inverse=True); rng = np.random.default_rng(1); boot = []
        cm = np.zeros((len(u), 9, 9), np.int32); np.add.at(cm, (inv, y, g), 1); f1 = lambda c: np.mean([2 * c[k, k] / max(1, c[k].sum() + c[:, k].sum()) for k in range(9)])
        for _ in range(1000): boot.append(f1(cm[rng.integers(0, len(u), len(u))].sum(0)))
        c = cm.sum(0); out[mode] = {"wafers": len(te), "lots": len(u), "macro_f1": f1(c), "low": np.quantile(boot, .025), "high": np.quantile(boot, .975), "accuracy": np.trace(c) / c.sum(),
            "caught": 1 - c[1:, 0].sum() / c[1:].sum(), "patterned": int(c[1:].sum()), "missed": int(c[1:, 0].sum()), "false_alarms": 1 - c[0, 0] / c[0].sum(), "flagged_clean": int(c[0, 1:].sum()), "clean": int(c[0].sum()),
            "recall": {NAMES[k]: c[k, k] / c[k].sum() for k in range(9)}, "precision": {NAMES[k]: c[k, k] / max(1, c[:, k].sum()) for k in range(9)}, "confusion": c.tolist()}
    tr, _, te = split("random", z, label, lot); out["random_share_with_sister_in_training"] = float(np.isin(lot[te], lot[tr]).mean())
    out.update(losses(z))
    # Read every wafer nobody labelled, to time it
    m = net(); m.load_state_dict(torch.load(W / "eye_lots.pt")); rest = np.flatnonzero(label < 0); t = time.time(); g = scores(m, x, rest).argmax(1); out["unlabelled"] = {"wafers": len(rest), "seconds": time.time() - t, "found": {NAMES[k]: int((g == k).sum()) for k in range(9)}}
    (D / "wafer_eye.json").write_text(json.dumps(out, indent=1, default=float) + "\n"); print(json.dumps({k: v for k, v in out.items() if k != "names"}, default=lambda v: round(float(v), 4))[:3800])


def again():
    """Work out the losses again without rerunning the network."""
    f = D / "wafer_eye.json"; out = json.loads(f.read_text()); out.update(losses(np.load(W / "wafers.npz"))); f.write_text(json.dumps(out, indent=1) + "\n"); print(json.dumps({k: out[k] for k in ("normal_fail_rate", "loss")}, indent=0))


if __name__ == "__main__": again() if sys.argv[1] == "losses" else report() if sys.argv[1] == "report" else train(sys.argv[1])
