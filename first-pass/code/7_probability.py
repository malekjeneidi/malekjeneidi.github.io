"""How sure are we? The change date and the checking rule as probabilities (Bayesian).

Rules set before looking at results:
  Change date  One change, equally likely to start at any unit from 31 to 1,537. Failure rates before and after
               are unknown, with flat Beta(1, 1) priors, summed out exactly. Report the 95% most likely units.
  Checking     The later failure rate has a Beta(0.5 + failures, 0.5 + passes) posterior from units 1,001 to 1,567.
               Checking everything pays when one miss costs more than 1 / rate checks. For each cost, report the
               probability that checking pays, and the average loss from picking the likelier side and being wrong.
"""
import json
from pathlib import Path
import numpy as np, pandas as pd
from scipy.special import betaln
from scipy.stats import beta

D = Path(__file__).parent.parent / "data"
u = pd.read_csv(D / "units.csv"); y = u.failed.to_numpy(); n = len(y); f = np.r_[0, y.cumsum()]
k = np.arange(30, n - 30)                                      # units before the change
a, b = f[k], f[-1] - f[k]
lp = betaln(1 + a, 1 + k - a) + betaln(1 + b, 1 + (n - k) - b); p = np.exp(lp - lp.max()); p /= p.sum()
order = np.argsort(-p); keep = np.sort(order[: np.searchsorted(p[order].cumsum(), .95) + 1])
first = k + 1                                                  # first unit at the new level
no_change = betaln(1 + f[-1], 1 + n - f[-1]); bf = np.exp(np.log(np.mean(np.exp(lp - lp.max()))) + lp.max() - no_change)
day = u.tested_at.str[:10]; by_day = pd.Series(p).groupby(day.to_numpy()[first - 1]).sum()
t = y[1000:]; post = beta(.5 + t.sum(), .5 + len(t) - t.sum())
r = np.arange(1, 61); pays = post.sf(1 / r); x = post.rvs(200000, random_state=1)
regret = [float(np.mean(np.maximum(0, (x * c - 1) * (-1 if q > .5 else 1)))) for c, q in zip(r, pays)]
out = {"most_likely_unit": int(first[p.argmax()]), "unit_low": int(first[keep[0]]), "unit_high": int(first[keep[-1]]), "date_low": day[first[keep[0]] - 1], "date_high": day[first[keep[-1]] - 1],
       "days": {d: round(float(v), 4) for d, v in by_day.items() if v > .002}, "times_more_likely_than_no_change": float(bf),
       "rate_low": post.ppf(.025), "rate_mid": post.ppf(.5), "rate_high": post.ppf(.975), "pays": [round(float(v), 4) for v in pays], "regret_per_unit": [round(v, 4) for v in regret],
       "surely_not_below": int(r[pays < .05].max()), "surely_above": int(r[pays > .95].min())}
(D / "probability.json").write_text(json.dumps(out, indent=1, default=float) + "\n")
print({q: v for q, v in out.items() if q not in ("pays", "regret_per_unit")})
