"""Why did the usual test flatter the model? Follow-up to 2_models.py.

Rules set before looking at results. Everything uses the model 2_models.py chose and its same shuffled folds.
  1 Clock only   Score each unit by the failure rate of the 50 training units tested closest to it in time.
                 No sensors at all. If this beats 0.5 in the shuffled test, that test rewards knowing the date.
  2 Same period  Take the model's shuffled scores, but only compare units from the same 100 tested in a row,
                 the same way the later-units result is scored. What is left is not the date.
  3 Then or now  Can a model tell the first 400 units from the last 567 by sensors alone? Five shuffled folds.
                 0.5 means the process reads the same; 1.0 means it reads completely differently.
  4 Same units   Rank units 1001 to 1567 by the shuffled scores and by the later-units scores, in the same
                 batches, and count failures in the riskiest 20% each time. Average of the three shuffles.
"""
import importlib.util, json, warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

HERE = Path(__file__).parent; DATA = HERE.parent / "data"
spec = importlib.util.spec_from_file_location("models", HERE / "2_models.py"); M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)


def data():
    warnings.filterwarnings("ignore"); u, x = M.load(); return x.to_numpy(), u.failed.to_numpy()


def shuffled(seed):
    x, y = data(); s = np.zeros(len(y)); c = np.zeros(len(y)); t = np.arange(len(y)); auc = []; clock = []
    for a, b in StratifiedKFold(5, shuffle=True, random_state=seed).split(x, y):
        s[b] = M.boosted().fit(x[a], y[a]).predict_proba(x[b])[:, 1]
        near = np.argsort(np.abs(t[b][:, None] - t[a][None]), axis=1, kind="stable")[:, :50]; c[b] = y[a][near].mean(1)
        auc.append(roc_auc_score(y[b], s[b])); clock.append(roc_auc_score(y[b], c[b]))
    return s, np.mean(auc), np.mean(clock)


def then_or_now(_):
    x, _ = data(); keep = np.r_[0:400, 1000:len(x)]; z = (keep >= 1000).astype(int); x = x[keep]
    return np.mean([roc_auc_score(z[b], M.boosted().fit(x[a], z[a]).predict_proba(x[b])[:, 1]) for a, b in StratifiedKFold(5, shuffle=True, random_state=0).split(x, z)])


def main():
    assert pd.read_csv(DATA / "model_comparison.csv").set_index("model").chosen["Gradient boosting"]
    x, y = data(); every = [(a, min(a + 100, 1500) if a < 1400 else len(y)) for a in range(0, 1500, 100)]
    test = M.blocks(M.SPLIT, 9999); later = pd.read_csv(DATA / "scores.csv").set_index("unit_id")["Gradient boosting"].reindex(range(1, len(y) + 1)).to_numpy()
    with ProcessPoolExecutor(4) as p: tn = p.submit(then_or_now, 0); r = list(p.map(shuffled, range(3))); tn = tn.result()
    out = {"shuffled_auc": np.mean([k[1] for k in r]), "clock_only_auc": np.mean([k[2] for k in r]),
           "shuffled_auc_same_period": np.mean([M.auc_within(y, k[0], every) for k in r]), "first400_vs_last567_auc": tn,
           "later_units_shuffled_auc": np.mean([M.auc_within(y, k[0], test) for k in r]), "later_units_real_auc": M.auc_within(y, later, test),
           "later_units_caught_shuffled": [M.caught(y, k[0], test)[0] for k in r], "later_units_caught_real": M.caught(y, later, test)[0], "checked": M.caught(y, later, test)[1],
           "all_units_caught_shuffled": [int(y[np.argsort(-k[0])[:313]].sum()) for k in r], "all_units_checked": 313}
    out = json.loads(json.dumps(out, default=lambda v: round(float(v), 4))); print(json.dumps(out, indent=1))
    (DATA / "why.json").write_text(json.dumps(out, indent=1) + "\n")
    pd.DataFrame({"unit_id": np.arange(1, len(y) + 1), "failed": y, **{f"shuffle_{i+1}": k[0] for i, k in enumerate(r)}, "later_units": later}).to_csv(DATA / "chosen_model_scores.csv", index=False, float_format="%.5g")


if __name__ == "__main__": main()
