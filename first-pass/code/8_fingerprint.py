"""Put every unit on a map by its sensor readings alone. Do dates cluster? Do failures?

Rules set before looking at results:
  Readings  All 446 usable sensors, blanks filled with the median, centred on the median, scaled by the middle
            half of the readings (or the standard deviation when that is zero), capped at 5 either way.
  Map       PCA down to 30 directions, then UMAP to 3 with 15 neighbours, min distance 0.3, seed 1. One run, no tuning.
            The map is only a picture. The numbers below come from the 30 PCA directions, not from the map.
  Dates     For each unit, take its 15 nearest units. How many days apart are they, against random pairs?
  Failures  Among the 15 nearest units of a failed unit, what share failed, against the same for a passed unit?
            Compared fairly in time: shuffle the failures among units from the same 100, 2,000 times.
"""
import importlib.util, json
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.decomposition import PCA
from sklearn.neighbors import NearestNeighbors
import umap

H = Path(__file__).parent; D = H.parent / "data"
spec = importlib.util.spec_from_file_location("models", H / "2_models.py"); M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
u, x = M.load(); y = u.failed.to_numpy(); n = len(y); x = x.fillna(x.median())
iqr = (x.quantile(.75) - x.quantile(.25)) / 1.349; x = ((x - x.median()) / iqr.where(iqr > 0, x.std())).clip(-5, 5).to_numpy()
pc = PCA(30, random_state=1).fit(x); z = pc.transform(x)
near = NearestNeighbors(n_neighbors=16).fit(z).kneighbors(z, return_distance=False)[:, 1:]
day = pd.to_datetime(u.tested_at).to_numpy().astype("datetime64[s]").astype(float) / 86400; rng = np.random.default_rng(1)
apart = np.median(np.abs(day[near] - day[:, None])); rand = np.median(np.abs(day[rng.integers(0, n, 200000)] - day[rng.integers(0, n, 200000)]))
share = lambda v: v[near].mean(1)[v == 1].mean() - v[near].mean(1)[v == 0].mean()
g = np.minimum(np.arange(n) // 100, 14); real = share(y); null = []
for _ in range(2000):
    v = y.copy()
    for i in range(15): j = np.flatnonzero(g == i); v[j] = rng.permutation(v[j])
    null.append(share(v))
m = umap.UMAP(n_components=3, n_neighbors=15, min_dist=.3, random_state=1).fit_transform(z)
m = (m - m.mean(0)) / np.abs(m - m.mean(0)).max(); m = PCA(3, random_state=1).fit_transform(m)
out = {"variance_kept": pc.explained_variance_ratio_.sum(), "neighbour_days_apart": apart, "random_days_apart": rand, "failed_neighbour_share": y[near].mean(1)[y == 1].mean(),
       "passed_neighbour_share": y[near].mean(1)[y == 0].mean(), "gap": real, "gap_expected_from_dates": np.mean(null), "p": (1 + np.sum(np.array(null) >= real)) / 2001}
(D / "fingerprint.json").write_text(json.dumps(out, indent=1, default=float) + "\n"); print(json.dumps(out, indent=1, default=float))
pd.DataFrame(m, columns=list("xyz")).round(4).assign(unit_id=u.unit_id).to_csv(D / "fingerprint_map.csv", index=False)
