"""Build quality-cost-model.xlsx. Results are live formulas over the unit list and the inputs, not pasted values."""
import json, re, subprocess, tempfile, zipfile
from pathlib import Path
import pandas as pd
from openpyxl import Workbook, load_workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).parent.parent; D = ROOT / "data"
u = pd.read_csv(D / "units.csv", parse_dates=["tested_at"]); mc = pd.read_csv(D / "model_comparison.csv"); mv = pd.read_csv(D / "sensor_moves.csv"); s = json.loads((D / "summary.json").read_text())
NAVY, BLUE, INK = "1A1710", "FFF0A8", "25221A"
F = lambda **k: Font(name="Arial", size=k.pop("size", 11), color=k.pop("color", INK), **k)
thin = Side(style="thin", color="DDD6C2"); wb = Workbook()


def sheet(name, title, note, widths):
    w = wb.create_sheet(name); w.sheet_view.showGridLines = False
    w["A1"] = title; w["A1"].font = F(size=18, bold=True, color=NAVY); w["A2"] = note; w["A2"].font = F(color="6B6553")
    w.row_dimensions[1].height = 28
    for i, x in enumerate(widths, 1): w.column_dimensions[L(i)].width = x
    w.page_setup.orientation = "landscape"; w.page_setup.fitToHeight = 1; w.sheet_properties.pageSetUpPr.fitToPage = True
    return w


def head(w, r, names, c=1):
    for i, n in enumerate(names):
        x = w.cell(r, c + i, n); x.font = F(bold=True, color="FFFFFF"); x.fill = PatternFill("solid", fgColor=NAVY); x.alignment = Alignment(wrap_text=True, vertical="center", horizontal="left" if i == 0 else "right")
    w.row_dimensions[r].height = 34


def put(w, r, vals, fmt=None, c=1, bold=False):
    for i, v in enumerate(vals):
        x = w.cell(r, c + i, v); x.font = F(bold=bold); x.border = Border(bottom=thin); x.alignment = Alignment(horizontal="left" if i == 0 else "right", vertical="top", wrap_text=isinstance(v, str) and not v.startswith("="))
        if fmt and fmt[i]: x.number_format = fmt[i]


wb.remove(wb.active)
# Cost model --------------------------------------------------------------------------------------
w = sheet("Cost model", "Is checking worth it?", "Change the yellow cells. Everything else recalculates. Costs are assumptions, not factory figures.", [44, 16, 16, 18, 18, 18, 22])
rows = [("Cost of checking one unit", 50, '"$"#,##0.00'), ("Cost of one missed failure", 600, '"$"#,##0.00'), ("Units to plan for", 1000, "#,##0"), ("Share of units checked in a partial plan", .2, "0%"), ("Failure rate", "=Yield!B13", "0.00%")]
for i, (a, b, f) in enumerate(rows, 4):
    w.cell(i, 1, a).font = F(); x = w.cell(i, 2, b); x.number_format = f; x.font = F(bold=True, color="14110A"); x.fill = PatternFill("solid", fgColor=BLUE); x.border = Border(thin, thin, thin, thin)
w["C8"] = "Later units, 1,001 to 1,567. Type over it to try another rate."; w["C8"].font = F(color="6B6553")
for ref, lo, hi, msg in (("B4", 0, 1e7, "Enter a cost above 0"), ("B5", 0, 1e9, "Enter a cost above 0"), ("B6", 1, 1e8, "Enter a number of units"), ("B7", 0, 1, "Enter 0% to 100%"), ("B8", 0, 1, "Enter 0% to 100%")):
    v = DataValidation(type="decimal", operator="between", formula1=str(lo), formula2=str(int(hi)), showErrorMessage=True, error=msg); w.add_data_validation(v); v.add(ref)
head(w, 10, ["Plan", "Units checked", "Failures caught", "Failures missed", "Cost of checks", "Cost of misses", "Total cost"])
fmt = [None, "#,##0", "#,##0.0", "#,##0.0", '"$"#,##0', '"$"#,##0', '"$"#,##0']
plan = [("Check nothing", "=0", "=0"), ("Check some, picked at random", "=B6*B7", "=B12*B8"), ("Check the model's riskiest 20%", "=B6*Models!H4/Models!I4", "=B13*Models!G4/Models!H4*B8/Yield!B13"), ("Check everything", "=B6", "=B6*B8")]
for i, (n, k, c) in enumerate(plan, 11): put(w, i, [n, k, c, f"=$B$6*$B$8-C{i}", f"=B{i}*$B$4", f"=D{i}*$B$5", f"=E{i}+F{i}"], fmt)
w.conditional_formatting.add("A11:G14", FormulaRule(formula=["$G11=MIN($G$11:$G$14)"], fill=PatternFill("solid", bgColor="FFD21F"), font=Font(bold=True)))
w["A15"] = "The cheapest plan is highlighted. The model's edge over random is 7 catches against 5.6 expected, which luck can explain."; w["A15"].font = F(color="6B6553")
w["A17"] = "Best plan without a proven alarm"; w["B17"] = '=IF(B5*B8>B4,"Check everything","Check nothing")'
w["A18"] = "One missed failure costs as much as"; w["B18"] = "=B5/B4"; w["B18"].number_format = '0.0" checks"'
w["A19"] = "Checking everything pays above"; w["B19"] = "=1/B8"; w["B19"].number_format = '0.0" checks"'
for r in (17, 18, 19): w.cell(r, 1).font = F(bold=True); w.cell(r, 2).font = F(bold=True, size=12, color=NAVY)
w["A21"] = "Total cost as a miss gets more expensive"; w["A21"].font = F(size=14, bold=True, color=NAVY)
head(w, 22, ["One miss costs this many checks", "Check nothing", "Check everything", "Cheaper plan"])
for i in range(9):
    r = 23 + i; put(w, r, [5 * i, f"=A{r}*$B$4*$B$6*$B$8", "=$B$4*$B$6", f'=IF(B{r}=C{r},"Same",IF(B{r}<C{r},"Check nothing","Check everything"))'], ["0", '"$"#,##0', '"$"#,##0', None])
ch = LineChart(); ch.title = "Where the lines cross, checking starts to pay"; ch.height, ch.width = 8.5, 17; ch.add_data(Reference(w, min_col=2, max_col=3, min_row=22, max_row=31), titles_from_data=True); ch.set_categories(Reference(w, min_col=1, min_row=23, max_row=31))
ch.x_axis.title = "One miss costs this many checks"; ch.y_axis.title = "Total cost"; ch.x_axis.delete = ch.y_axis.delete = False; ch.y_axis.number_format = '"$"#,##0'; ch.legend.position = "b"
for q, c in zip(ch.series, ("D9301C", "14110A")): q.graphicalProperties.line.solidFill = c; q.graphicalProperties.line.width = 28000; q.smooth = False
w.add_chart(ch, "F21"); w.freeze_panes = "A4"
# Yield -------------------------------------------------------------------------------------------
y = sheet("Yield", "How well does the line run?", "Formulas count the Units sheet.", [44, 18, 18, 18])
head(y, 4, ["Measure", "All units", "Before the change", "After the change"]); y["A11"] = "First unit after the change (from the R script)"; y["B11"] = int(pd.read_csv(D / "yield_changes.csv").new_level_starts[0]); y["A13"] = "Failure rate, units 1,001 to 1,567"; y["B13"] = '=SUMIFS(Units!C:C,Units!A:A,">1000")/COUNTIFS(Units!A:A,">1000")'; y["B13"].number_format = "0.00%"
for c in ("A11", "B11", "A13", "B13"): y[c].font = F()
cnt = ["=COUNT(Units!A:A)", '=COUNTIFS(Units!A:A,"<"&$B$11)', '=COUNTIFS(Units!A:A,">="&$B$11)']; fl = ["=SUM(Units!C:C)", '=SUMIFS(Units!C:C,Units!A:A,"<"&$B$11)', '=SUMIFS(Units!C:C,Units!A:A,">="&$B$11)']
put(y, 5, ["Units tested"] + cnt, [None] + ["#,##0"] * 3); put(y, 6, ["Units that failed"] + fl, [None] + ["#,##0"] * 3)
put(y, 7, ["First pass yield"] + [f"=1-{c}6/{c}5" for c in "BCD"], [None] + ["0.0%"] * 3); put(y, 8, ["Failures per million (DPMO, one chance per unit)"] + [f"={c}6/{c}5*1000000" for c in "BCD"], [None] + ["#,##0"] * 3)
put(y, 9, ["Sigma level (with the usual 1.5 shift)"] + [f"=NORMSINV({c}7)+1.5" for c in "BCD"], [None] + ["0.0"] * 3)
# Weekly chart ------------------------------------------------------------------------------------
k = sheet("Weekly chart", "Weekly control chart", "p chart with exact limits. A point outside them deserves a hunt for a cause. A point inside does not.", [16, 12, 12, 14, 16, 14, 14, 14, 14])
head(k, 4, ["Week of", "Units", "Failures", "Failure rate", "Units before the change", "Center line", "Lower limit", "Upper limit", "Outside?"])
u["week"] = (u.tested_at.dt.normalize() - pd.to_timedelta(u.tested_at.dt.weekday, unit="D")); wk = sorted(u.week.unique())
for i, d in enumerate(wk):
    r = 5 + i; put(k, r, [pd.Timestamp(d).to_pydatetime(), f"=COUNTIFS(Units!D:D,A{r})", f"=SUMIFS(Units!C:C,Units!D:D,A{r})", f"=C{r}/B{r}", f'=COUNTIFS(Units!D:D,A{r},Units!A:A,"<"&Yield!$B$11)',
        f"=(E{r}*Yield!$C$6/Yield!$C$5+(B{r}-E{r})*Yield!$D$6/Yield!$D$5)/B{r}", f"=CRITBINOM(B{r},F{r},0.00135)/B{r}", f"=CRITBINOM(B{r},F{r},0.99865)/B{r}", f'=IF(OR(D{r}<G{r},D{r}>H{r}),"Outside","Inside")'], ["mmm d", "0", "0", "0.0%", "0", "0.0%", "0.0%", "0.0%", None])
ch = LineChart(); ch.title = "Units that failed each week"; ch.height, ch.width = 9.5, 24
for c in (4, 6, 7, 8): ch.add_data(Reference(k, min_col=c, min_row=4, max_row=18), titles_from_data=True)
ch.set_categories(Reference(k, min_col=1, min_row=5, max_row=18)); ch.x_axis.number_format = "mmm d"; ch.y_axis.number_format = "0%"; ch.x_axis.delete = ch.y_axis.delete = False; ch.legend.position = "b"; ch.y_axis.scaling.min = 0
for q, (c, wd) in zip(ch.series, (("D9301C", 30000), ("14110A", 15000), ("C99B00", 12000), ("C99B00", 12000))): q.graphicalProperties.line.solidFill = c; q.graphicalProperties.line.width = wd; q.smooth = False
ch.series[0].marker.symbol = "circle"; ch.series[0].marker.size = 7; ch.series[0].marker.graphicalProperties.solidFill = "D9301C"
k.add_chart(ch, "A21")
# Models ------------------------------------------------------------------------------------------
m = sheet("Models", "Seven models, two tests", "50% is a coin flip. The first row is the model the rules picked before the final test.", [36, 16, 18, 16, 14, 14, 18, 16, 14])
head(m, 3, ["Model", "Usual shuffled test", "Units used to choose", "Later units", "Range, low", "Range, high", "Failures caught, later units", "Units checked", "Later units"])
for i, r in enumerate(mc.sort_values(["chosen", "shuffled_auc"], ascending=False).itertuples(), 4): put(m, i, [r.model, r.shuffled_auc, r.choose_auc, r.later_auc, r.later_low, r.later_high, r.later_caught, r.later_checked, s["test_units"]], [None] + ["0.0%"] * 5 + ["0"] * 3, bold=r.chosen)
# Sensors -----------------------------------------------------------------------------------------
z = sheet("Sensors that moved", "Nine sensors that really moved", "Out of 432 charted. Limits allow a 5% chance of one false alarm across all of them. Names are hidden in the data.", [14, 18, 16, 14, 26])
head(z, 4, ["Sensor", "First unit outside", "Date", "Direction", "Furthest from normal (standard deviations)"])
for i, r in enumerate(mv[mv.moved].sort_values(["moved_at_unit", "sensor_id"]).itertuples(), 5): put(z, i, [r.sensor_id, r.moved_at_unit, pd.Timestamp(r.moved_on).to_pydatetime(), r.direction, r.biggest_sd], ["0", "#,##0", "mmm d", None, "0.0"])
# Wafer patterns ----------------------------------------------------------------------------------
if (D / "wafer_eye.json").exists():
    e = json.loads((D / "wafer_eye.json").read_text()); q = sheet("Wafer patterns", "Which defect pattern do you fix first?", "Extra failed chips beyond a normal wafer, from 172,950 labeled wafers. Change the value of a chip to see it in money.", [22, 14, 22, 16, 18, 20, 22])
    q["A4"] = "Value of one chip (made up)"; q["B4"] = 5; q["B4"].number_format = '"$"#,##0.00'; q["B4"].fill = PatternFill("solid", fgColor=BLUE); q["A4"].font = F(); q["B4"].font = F(bold=True)
    head(q, 6, ["Pattern", "Wafers", "Extra chips lost", "Share of loss", "Running total", "Loss in money", "AI names it correctly"]); L_ = sorted(e["loss"].items(), key=lambda v: -v[1]["extra_chips"])
    for i, (k_, v) in enumerate(L_, 7): put(q, i, [k_, v["wafers"], round(v["extra_chips"]), f"=C{i}/SUM($C$7:$C$14)", f"=SUM($C$7:C{i})/SUM($C$7:$C$14)", f"=C{i}*$B$4", e["lots"]["recall"][k_]], [None, "#,##0", "#,##0", "0%", "0%", '"$"#,##0', "0%"])
    b = BarChart(); b.title = "Extra chips lost, by pattern"; b.height, b.width = 8.5, 20; b.add_data(Reference(q, min_col=3, min_row=6, max_row=14), titles_from_data=True); b.set_categories(Reference(q, min_col=1, min_row=7, max_row=14)); b.legend = None; b.x_axis.delete = b.y_axis.delete = False; b.y_axis.number_format = "#,##0"; b.series[0].graphicalProperties.solidFill = "FFD21F"; q.add_chart(b, "A17")
# Control plan ------------------------------------------------------------------------------------
p = sheet("Control plan", "Suggested control plan", "A recommendation. Nothing was put in place at the factory.", [26, 34, 34, 24, 46]); head(p, 4, ["What to watch", "How", "Limit", "How often", "What to do when it is outside"])
for i, r in enumerate([("Units that fail", "p chart (Weekly chart sheet) and a CUSUM", "Exact 3-sigma limits for that week's units", "Every week", "Hold the newest units, then compare what changed in that window. If a real change is confirmed, start new limits."),
    ("Sensors that moved", "Median of 25 units in a row", "About 7.5 standard deviations, two points in a row", "Every 25 units", "Ask whether a tool, setting or sensor was changed. Recalibrate or start a new baseline."),
    ("Inspection level", "Cost model sheet", "Failure rate times cost of a miss against cost of a check", "Every month, or after a confirmed change", "Switch between checking everything and checking nothing."),
    ("Any new alarm", "Run it silently next to production", "Score on later units clearly above 50%", "About 1,440 units", "Do not act on it until it passes. Test again after a process change.")], 5): put(p, i, r); p.row_dimensions[i].height = 64
for r in p["A4:E8"]:
    for c in r: c.alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
# Units and notes ---------------------------------------------------------------------------------
n = wb.create_sheet("Units"); n.append(["Unit", "Tested at", "Failed", "Week of"])
for r in u.itertuples(): n.append([r.unit_id, r.tested_at.to_pydatetime(), r.failed, r.week.to_pydatetime()])
for c in n[1]: c.font = F(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor=NAVY)
for r in range(2, len(u) + 2): n.cell(r, 2).number_format = "mmm d, yyyy h:mm"; n.cell(r, 4).number_format = "mmm d, yyyy"
for c, x in zip("ABCD", (10, 22, 10, 16)): n.column_dimensions[c].width = x
n.freeze_panes = "A2"; n.auto_filter.ref = f"A1:D{len(u)+1}"
t = sheet("Notes", "Notes", "", [110])
for i, v in enumerate(["Unit results are real and public: McCann, M. and Johnston, A. (2008), SECOM, UCI Machine Learning Repository, https://doi.org/10.24432/C54305, CC BY 4.0. Sorted by test time.", "All costs are assumptions. A check is assumed to always find the failure.", "Later units are 1,001 to 1,567. No model saw them before it was scored on them.", "Wafer patterns: Wu, Jang and Chen (2015), WM-811K, public domain.", "This is an independent study with no connection to the factory. Built with AI assistance."], 3): t.cell(i, 1, v).font = F(); t.cell(i, 1).alignment = Alignment(wrap_text=True); t.row_dimensions[i].height = 32
out = ROOT / "quality-cost-model.xlsx"; wb.save(out)

# Excel shows blanks in Protected View when formulas have no stored results. LibreOffice works them out, and they are stored beside each formula.
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["soffice", "--headless", "--convert-to", "xlsx", "--outdir", tmp, str(out)], check=True, capture_output=True, timeout=100)
    done = load_workbook(Path(tmp) / out.name, data_only=True)
with zipfile.ZipFile(out) as q: parts = {i: q.read(i.filename) for i in q.infolist()}
count = 0
for info, body in parts.items():
    g = re.fullmatch(r"xl/worksheets/sheet(\d+)\.xml", info.filename)
    if not g: continue
    ws = done[wb.sheetnames[int(g[1]) - 1]]
    def fill(mm):
        global count; v = ws[mm[1]].value; count += 1
        assert v is not None and not str(v).startswith("#"), (ws.title, mm[1], v)
        return f'<c r="{mm[1]}"{mm[2]}{" t=" + chr(34) + "str" + chr(34) if isinstance(v, str) else ""}>{mm[3]}<v>{v}</v></c>'
    parts[info] = re.sub(r'<c r="([A-Z]+\d+)"((?: s="\d+")?)>(<f>[^<]*</f>)<v ?/?>(?:</v>)?</c>', fill, body.decode()).encode()
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as q:
    for info, body in parts.items(): q.writestr(info.filename, body)
print("formulas with stored results:", count)
