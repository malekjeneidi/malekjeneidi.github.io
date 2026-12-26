"""Download the SECOM factory data and load it into SQLite."""
import io, sqlite3, urllib.request, zipfile
from pathlib import Path
import pandas as pd

HERE = Path(__file__).parent
DATA = HERE.parent / "data"
WORK = HERE / "work"
URL = "https://archive.ics.uci.edu/static/public/179/secom.zip"

WORK.mkdir(exist_ok=True)
DATA.mkdir(exist_ok=True)
raw = WORK / "secom.zip"
if not raw.exists():
    raw.write_bytes(urllib.request.urlopen(URL, timeout=60).read())
files = zipfile.ZipFile(io.BytesIO(raw.read_bytes()))
x = pd.read_csv(files.open("secom.data"), sep=" ", header=None)
y = pd.read_csv(files.open("secom_labels.data"), sep=" ", header=None, names=["label", "at"])
y["at"] = pd.to_datetime(y["at"], format="%d/%m/%Y %H:%M:%S")

# Put units in the order they were tested. Everything after this depends on it.
order = y["at"].argsort(kind="stable")
x, y = x.iloc[order].reset_index(drop=True), y.iloc[order].reset_index(drop=True)
units = pd.DataFrame({"unit_id": y.index + 1, "tested_at": y["at"].dt.strftime("%Y-%m-%d %H:%M:%S"), "failed": (y["label"] == 1).astype(int)})
x.columns = range(1, x.shape[1] + 1)
x.index = units["unit_id"]
long = x.stack(future_stack=True).rename_axis(["unit_id", "sensor_id"]).rename("value").reset_index()

db = sqlite3.connect(WORK / "first_pass.db")
db.executescript((HERE / "schema.sql").read_text())
units.to_sql("units", db, if_exists="append", index=False)
pd.DataFrame({"sensor_id": x.columns}).to_sql("sensors", db, if_exists="append", index=False)
long.to_sql("readings", db, if_exists="append", index=False)
db.commit()
units.to_csv(DATA / "units.csv", index=False)
pd.read_sql("SELECT * FROM weekly_yield", db).to_csv(DATA / "weekly_yield.csv", index=False)
pd.read_sql("SELECT * FROM sensor_quality", db).to_csv(DATA / "sensor_quality.csv", index=False)
print(pd.read_sql("SELECT status, COUNT(*) AS sensors FROM sensor_quality GROUP BY status", db).to_string(index=False))
print("identical timestamps:", int(units.tested_at.duplicated().sum()), "| exact duplicate rows:", int(x.duplicated().sum()))
