"""Can the sensors warn about a failing unit? Compare shuffled testing with testing on later units.

Rules set before looking at results:
  units    1 to  400  first training set
  units  401 to 1000  choose the model (walk forward: train on the past, score the next 100)
  units 1001 to 1567  final test, still walking forward
"""
import json, sqlite3, warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np, pandas as pd
from scipy import stats
from sklearn.decomposition import PCA
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HERE = Path(__file__).parent
DATA = HERE.parent / "data"
FIRST, SPLIT, STEP, BUDGET = 400, 1000, 100, 0.20


def load():
    db = sqlite3.connect(HERE / "work" / "first_pass.db")
    u = pd.read_sql("SELECT * FROM units ORDER BY unit_id", db)
    r = pd.read_sql("SELECT r.* FROM readings r JOIN sensor_quality q USING (sensor_id) WHERE q.status = 'usable'", db)
    return u, r.pivot(index="unit_id", columns="sensor_id", values="value")


def recentred(x, window=200):
    """Each reading compared with the 200 units before it, so slow drift is taken out. Uses the past only."""
    past = x.shift(1).rolling(window, min_periods=30)
    return ((x - past.median()) / (past.std() + 1e-9)).clip(-8, 8)


def fill(): return SimpleImputer(strategy="median", keep_empty_features=True)


def logistic(k): return lambda: make_pipeline(fill(), StandardScaler(), SelectKBest(f_classif, k=k), LogisticRegression(C=0.05, class_weight="balanced", max_iter=3000))


def forest(): return make_pipeline(fill(), SelectKBest(f_classif, k=40), RandomForestClassifier(300, min_samples_leaf=5, class_weight="balanced", random_state=1))


def boosted(): return make_pipeline(HistGradientBoostingClassifier(max_iter=120, learning_rate=0.05, max_leaf_nodes=8, min_samples_leaf=15, l2_regularization=5, class_weight="balanced", random_state=1))


class Unusual:
    """No labels: how far is a unit from the normal pattern of past units (PCA residual)?"""
    def fit(self, x, y):
        self.p = make_pipeline(fill(), StandardScaler(), PCA(0.8, svd_solver="full")).fit(x); return self
    def predict_proba(self, x):
        z = self.p[:-1].transform(x).clip(-8, 8); e = ((z - self.p[-1].inverse_transform(self.p[-1].transform(z))) ** 2).sum(1)
        return np.c_[-e, e]


MODELS = {
    "Logistic regression, 30 sensors": (logistic(30), False),
    "Logistic regression, all sensors": (logistic("all"), False),
    "Random forest": (forest, False),
    "Gradient boosting": (boosted, False),
    "Logistic regression, drift removed": (logistic(30), True),
    "Random forest, drift removed": (forest, True),
    "Unusual-unit score, no labels": (Unusual, False),
}


def run(name):
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    make, drift = MODELS[name]
    u, x = load(); y = u.failed.to_numpy()
    if drift: x = recentred(x)
    x = x.to_numpy()
    shuffled = []
    for seed in range(3):
        for a, b in StratifiedKFold(5, shuffle=True, random_state=seed).split(x, y):
            shuffled.append(roc_auc_score(y[b], make().fit(x[a], y[a]).predict_proba(x[b])[:, 1]))
    score = np.full(len(y), np.nan)
    for a in range(FIRST, len(y), STEP):
        b = min(a + STEP, len(y))
        if len(y) - b < STEP / 2: b = len(y)
        if np.isnan(score[a]): score[a:b] = make().fit(x[:a], y[:a]).predict_proba(x[a:b])[:, 1]
        if b == len(y): break
    return name, float(np.mean(shuffled)), score


def blocks(lo, hi, n=1567):
    out = [(a, min(a + STEP, n)) for a in range(FIRST, n, STEP)]
    if out[-1][1] - out[-1][0] < STEP / 2: out[-2:] = [(out[-2][0], n)]
    return [b for b in out if lo <= b[0] < hi]


def auc_within(y, s, bs):
    """Chance that a failing unit scores above a passing unit from the same block of 100."""
    w = t = 0
    for a, b in bs:
        p = y[a:b].sum(); q = b - a - p
        if p: w += roc_auc_score(y[a:b], s[a:b]) * p * q; t += p * q
    return w / t


def caught(y, s, bs, budget=BUDGET):
    c = n = 0
    for a, b in bs:
        k = round((b - a) * budget); c += int(y[a:b][np.argsort(-s[a:b], kind="stable")[:k]].sum()); n += k
    return c, n


def main():
    u, x = load(); y = u.failed.to_numpy(); dev, test = blocks(FIRST, SPLIT), blocks(SPLIT, 9999)
    with ProcessPoolExecutor(4) as pool: res = list(pool.map(run, MODELS))
    rng = np.random.default_rng(1); rows, scores = [], {}
    for name, shuffled, s in res:
        scores[name] = s
        boot = []
        for _ in range(1000):
            w = t = 0
            for a, b in test:
                f, p = s[a:b][y[a:b] == 1], s[a:b][y[a:b] == 0]
                if len(f): f, p = rng.choice(f, len(f)), rng.choice(p, len(p)); r = stats.rankdata(np.r_[f, p])[:len(f)].sum() - len(f) * (len(f) + 1) / 2; w += r; t += len(f) * len(p)
            boot.append(w / t)
        c, n = caught(y, s, test)
        rows.append(dict(model=name, shuffled_auc=shuffled, choose_auc=auc_within(y, s, dev), later_auc=auc_within(y, s, test), later_low=np.quantile(boot, .025), later_high=np.quantile(boot, .975), later_caught=c, later_checked=n))
    t = pd.DataFrame(rows).round(3); print(t.to_string(index=False))
    print("failures: choose", int(y[FIRST:SPLIT].sum()), "of", SPLIT - FIRST, "| test", int(y[SPLIT:].sum()), "of", len(y) - SPLIT, "| blocks", dev, test)
    pick = t.loc[t.choose_auc.idxmax(), "model"]; print("chosen on earlier units:", pick)
    t["chosen"] = t.model == pick
    t.to_csv(DATA / "model_comparison.csv", index=False)
    out = u.iloc[FIRST:].copy()
    for n in scores: out[n] = scores[n][FIRST:]
    out.to_csv(DATA / "scores.csv", index=False, float_format="%.6g")


if __name__ == "__main__": main()
