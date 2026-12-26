"""What is checking worth? Follow-up to 2_models.py, using only the pass/fail record.

Question: failures bunch up in time. Does Dodge's continuous sampling plan (CSP-1, 1943) use that better
than checking at random? CSP-1: check every unit until i in a row pass, then check a share f of units,
and go back to checking every unit as soon as one fails.

Rules set before looking at results:
  Plans tried: i in 10, 20, 30, 50 and f in 5%, 10%, 20%.
  Units 1 to 1000 choose the plan: biggest (share of failures caught - share of units checked).
  Checking at random scores zero on that measure whatever the level, so zero means no better than random.
  Units 1001 to 1567 are the test, run once with the chosen plan, starting again from "check every unit".
  Random picks are averaged over 400 repeats. The p value shuffles the test units 2,000 times.
  A checked failure counts as caught. Unchecked failures are missed and the plan never learns of them.
"""
import json
from pathlib import Path
import numpy as np, pandas as pd
from scipy.stats import binomtest, norm

DATA = Path(__file__).parent.parent / "data"
SPLIT, BUDGET = 1000, .20


def csp1(y, i, f, repeats, rng):
    """y: (repeats, units). Returns share of units checked and share of failures caught, per repeat."""
    y = np.broadcast_to(y, (repeats, y.shape[-1])); full = np.ones(repeats, bool); run = np.zeros(repeats, int)
    seen = np.zeros(repeats); hit = np.zeros(repeats)
    for t in range(y.shape[1]):
        c = full | (rng.random(repeats) < f); bad = c & (y[:, t] == 1)
        seen += c; hit += bad
        run = np.where(full & ~bad, run + 1, 0); full = (full & (run < i)) | bad
    return seen / y.shape[1], hit / y.sum(1)


def units_for_auc(auc, fail_rate, alpha=.05, power=.8):
    """Units needed to show an AUC is better than 0.5 (Hanley and McNeil 1982, two-sided)."""
    q1, q2 = auc / (2 - auc), 2 * auc**2 / (1 + auc)
    for f in range(5, 5000):
        p = f * (1 - fail_rate) / fail_rate
        v0 = (.25 + (f + p - 2) * (1 / 12)) / (f * p)
        v1 = (auc * (1 - auc) + (f - 1) * (q1 - auc**2) + (p - 1) * (q2 - auc**2)) / (f * p)
        if auc - .5 >= norm.ppf(1 - alpha / 2) * v0**.5 + norm.ppf(power) * v1**.5: return f, round(f + p)


def main():
    rng = np.random.default_rng(1)
    u = pd.read_csv(DATA / "units.csv"); y = u.failed.to_numpy(); a, b = y[:SPLIT], y[SPLIT:]
    rows = []
    for i in (10, 20, 30, 50):
        for f in (.05, .10, .20):
            s, h = csp1(a, i, f, 400, rng); rows.append(dict(i=i, f=f, choose_checked=s.mean(), choose_caught=h.mean(), choose_gain=(h - s).mean()))
    t = pd.DataFrame(rows); best = t.choose_gain.idxmax(); t["chosen"] = t.index == best
    i, f = int(t.i[best]), float(t.f[best])
    s, h = csp1(b, i, f, 400, rng); gain = (h - s).mean()
    null = []
    for _ in range(2000):
        s0, h0 = csp1(rng.permutation(b), i, f, 20, rng); null.append((h0 - s0).mean())
    p = (1 + sum(np.array(null) >= gain)) / 2001
    print(t.round(3).to_string(index=False))
    print(f"chosen i={i}, f={f}: test checked {s.mean():.3f}, caught {h.mean():.3f}, gain {gain:.3f}, p={p:.4f}")
    t.round(4).to_csv(DATA / "sampling_plans.csv", index=False)

    # Yield in Six Sigma terms, one chance to fail per unit
    r = y.mean(); fails = int(y.sum())
    sc = pd.read_csv(DATA / "model_comparison.csv"); m = sc[sc.chosen].iloc[0]
    lo, hi = binomtest(int(b.sum()), len(b)).proportion_ci(method="wilson")
    out = {"units": len(y), "failures": fails, "yield": 1 - r, "dpmo": r * 1e6, "sigma_level": norm.ppf(1 - r) + 1.5,
           "test_units": len(b), "test_failures": int(b.sum()), "test_fail_rate": b.mean(),
           "model": m.model, "model_checked": int(m.later_checked), "model_caught": int(m.later_caught),
           "csp_i": i, "csp_f": f, "csp_checked": s.mean(), "csp_caught": h.mean(), "csp_gain": gain, "csp_p": p,
           "csp_checked_units": s.mean() * len(b), "csp_caught_units": h.mean() * b.sum(),
           "breakeven_all_or_random": 1 / b.mean(), "breakeven_model": m.later_checked / m.later_caught,
           "fail_rate_low": lo, "fail_rate_high": hi, "units_to_prove_auc": {str(k): dict(zip(("failures", "units"), units_for_auc(k, b.mean()))) for k in (.60, .65, .70)}}
    (DATA / "summary.json").write_text(json.dumps(out, indent=1, default=float) + "\n"); print(json.dumps(out, indent=1, default=float))


if __name__ == "__main__": main()
