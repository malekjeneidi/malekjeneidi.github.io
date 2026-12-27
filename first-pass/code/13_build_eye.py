"""Pack the wafer AI for the web: its weights, its test results and a few real wafers. Writes eye.js."""
import base64, json
from pathlib import Path
import numpy as np

R = Path(__file__).parent.parent; W = R / "code" / "work"; NAMES = ["none", "Center", "Donut", "Edge-Loc", "Edge-Ring", "Loc", "Near-full", "Random", "Scratch"]
s = np.load(W / "samples.npz"); z = np.load(W / "wafers.npz"); label = z["label"][s["kept"]]; lot = z["lot"][s["kept"]]
pack = lambda i: {"k": NAMES[label[i]], "w": int(s[f"m{s['idx'][i]}"].shape[1]), "h": int(s[f"m{s['idx'][i]}"].shape[0]), "lot": int(lot[i]), "d": "".join(map(str, s[f"m{s['idx'][i]}"].ravel()))}
out = {"names": NAMES}
if (W / "eye_lots.pt").exists() and (R / "data" / "wafer_eye.json").exists():
    import torch
    sd = torch.load(W / "eye_lots.pt"); layers = []
    for c, b in ((0, 1), (3, 4), (7, 8), (11, 12)):                       # fold batch norm into each convolution
        g = sd[f"{b}.weight"] / torch.sqrt(sd[f"{b}.running_var"] + 1e-5); layers.append([sd[f"{c}.weight"] * g[:, None, None, None], (sd[f"{c}.bias"] - sd[f"{b}.running_mean"]) * g + sd[f"{b}.bias"]])
    layers.append([sd["17.weight"], sd["17.bias"]]); out["net"] = [{"shape": list(w.shape), "w": base64.b64encode(w.numpy().astype(np.float16).tobytes()).decode(), "b": [round(float(v), 5) for v in q]} for w, q in layers]
    e = np.load(W / "eye_lots.npz"); test = set(e["test"].tolist()); prob = dict(zip(e["test"].tolist(), e["prob"])); ok = [i for i in range(len(label)) if int(s["kept"][i]) in test]      # only wafers from the final test, never trained on
    out["samples"] = []
    for k in range(9):
        for i in [i for i in ok if label[i] == k][:8]: out["samples"].append({**pack(i), "p": [round(float(v), 4) for v in prob[int(s["kept"][i])]]})
    out["results"] = json.loads((R / "data" / "wafer_eye.json").read_text())
i = next(i for i in range(len(label)) if label[i] == 4 and 26 <= s[f"m{s['idx'][i]}"].shape[0] <= 40 and .1 < (s[f"m{s['idx'][i]}"] == 2).sum() / (s[f"m{s['idx'][i]}"] > 0).sum() < .24)
out["hero"] = pack(i); (R / "eye.js").write_text("// Written by code/13_build_eye.py\nwindow.FPE=" + json.dumps(out, separators=(",", ":")) + ";\n"); print("eye.js", (R / "eye.js").stat().st_size, {k: v for k, v in out["hero"].items() if k != "d"}, len(out.get("samples", [])))
