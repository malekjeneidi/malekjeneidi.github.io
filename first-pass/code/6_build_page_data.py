"""Pack the results the web pages draw into two small script files, so no number is typed by hand twice."""
import json
from pathlib import Path
import numpy as np, pandas as pd

ROOT = Path(__file__).parent.parent; D = ROOT / "data"
read = lambda f: pd.read_csv(D / f)
u, yc, ch, sc, mv, pt = map(read, ["units.csv", "yield_chart.csv", "yield_changes.csv", "chosen_model_scores.csv", "sensor_moves.csv", "sensor_points.csv"])
mc, mo = read("model_comparison.csv"), read("scores.csv").drop(columns=["tested_at", "failed"])
at = pd.to_datetime(u.tested_at); week = pd.to_datetime(yc.week_start)
n, names = len(u), list(mc.model)


def batch_rank(s, blocks):
    """Rank inside each batch, riskiest first, as a share from 0 to 1. The same batches 2_models.py scores."""
    out = np.full(n, np.nan)
    for a, b in blocks:
        o = np.argsort(-s[a:b], kind="stable"); r = np.empty(b - a); r[o] = (np.arange(b - a) + .5) / (b - a); out[a:b] = r
    return out


blocks = [(a, a + 100) for a in range(400, 1500, 100)] + [(1500, 1567)]
scores = mo.set_index("unit_id").reindex(range(1, n + 1))
ranks = {m: batch_rank(scores[m].to_numpy(), blocks) for m in names}
test = slice(1000, n)
for m in names:                                      # the page's counts must equal the study's counts
    c = sum(int(u.failed[a:b].to_numpy()[np.argsort(-scores[m].to_numpy()[a:b], kind="stable")[:round((b - a) * .2)]].sum()) for a, b in blocks if a >= 1000)
    assert c == int(mc.set_index("model").later_caught[m]), m
order1 = np.argsort(-sc.shuffle_1.to_numpy(), kind="stable")
FP = {
    "failed": "".join(map(str, u.failed)), "week": [int(w) for w in np.searchsorted(week, at.dt.normalize(), side="right") - 1],
    "minute": [int(m) for m in (at - at[0]).dt.total_seconds() // 60], "start": u.tested_at[0],
    "shuffledOrder": [int(i) for i in order1],
    "ranks": {m: [None if np.isnan(v) else round(float(v), 4) for v in ranks[m][400:]] for m in names},
    "blocks": blocks, "weeks": json.loads(yc.round(5).to_json(orient="records")), "changes": json.loads(ch.round(5).to_json(orient="records")),
    "models": json.loads(mc.to_json(orient="records")), "why": json.loads((D / "why.json").read_text()), "summary": json.loads((D / "summary.json").read_text()),
    "points": {"date": [d[:10] for d in pt.date], "first": pt.first_unit.tolist(), "fail": pt.failures.tolist(), "out": pt.sensors_out.tolist(), "units": pt.units.tolist()},
}
(ROOT / "data.js").write_text("// Written by code/6_build_page_data.py\nwindow.FP=" + json.dumps(FP, separators=(",", ":")) + ";\n")
z = read("sensor_chart_points.csv").pivot(index="sensor_id", columns="point", values="sd_from_baseline")
S = {"limit": float(mv.limit_sd[mv.charted].median()), "sensors": {}}
for r in mv[mv.charted].itertuples():
    S["sensors"][r.sensor_id] = {"z": [None if np.isnan(v) else round(float(v), 1) for v in z.loc[r.sensor_id]], "lim": r.limit_sd, "q": r.q_same_period, **({"moved": int((r.moved_at_unit - 1) // 25), "on": r.moved_on, "dir": r.direction} if r.moved else {})}
(ROOT / "sensors.js").write_text("// Written by code/6_build_page_data.py\nwindow.FPS=" + json.dumps(S, separators=(",", ":")) + ";\n")
print("data.js", (ROOT / "data.js").stat().st_size, "sensors.js", (ROOT / "sensors.js").stat().st_size)
