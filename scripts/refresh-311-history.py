"""Build the historical-count snapshot from NYC Open Data using only Python's standard library."""
import json
import subprocess
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
SOURCE = "https://data.cityofnewyork.us/resource/erm2-nwe9.json"
old_types = {name.casefold() for name in json.loads((ROOT / "records-2025.json").read_text())["types"]}
zips = {str(f["properties"]["zipcode"]) for f in json.loads((ROOT / "nyc-zipcodes.geojson").read_text())["features"]}
counts = {}
for year in (2023, 2024, 2025):
    query = {
        "$select": "complaint_type,incident_zip,count(*) AS total",
        "$where": f"created_date >= '{year}-01-01T00:00:00' AND created_date < '{year+1}-01-01T00:00:00' AND incident_zip IS NOT NULL AND complaint_type IS NOT NULL",
        "$group": "complaint_type,incident_zip",
        "$order": "complaint_type,incident_zip",
        "$limit": 50000,
    }
    offset = 0
    while True:
        url = SOURCE + "?" + urlencode({**query, "$offset": offset})
        raw = subprocess.check_output(["curl", "-fsSL", "--retry", "3", "--max-time", "180", url])
        rows = json.loads(raw)
        for row in rows:
            name = row["complaint_type"].strip()
            zipcode = row["incident_zip"].strip()
            if zipcode in zips and name and name.casefold() not in old_types:
                counts.setdefault(name, {}).setdefault(zipcode, [0, 0, 0])[year-2023] += int(row["total"])
        print(year, offset, len(rows), flush=True)
        if len(rows) < query["$limit"]:
            break
        offset += len(rows)
# Include categories still represented in the map in the reference year.
snapshot = {name: [[zip_, *series] for zip_, series in sorted(records.items())]
            for name, records in sorted(counts.items()) if any(series[2] for series in records.values())}
if not snapshot:
    raise ValueError("Empty snapshot")
path = ROOT / "nyc311-history-2023-2025.json"
temp = path.with_suffix(".tmp")
temp.write_text(json.dumps(snapshot, separators=(",", ":")) + "\n")
temp.replace(path)
print(len(snapshot), "additional complaint types")
