"""Fetch annual NYC 311 aggregates and the latest year's coverage metadata."""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

from forecast_release import FORECAST_YEAR, SOURCE_YEARS

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)

def where_period(start, end):
    return (f"created_date >= '{start}T00:00:00' AND created_date < '{end}T00:00:00' "
            "AND incident_zip IS NOT NULL AND complaint_type IS NOT NULL")

def query_source(query):
    url = "https://data.cityofnewyork.us/resource/erm2-nwe9.json?" + urlencode(query)
    return json.loads(subprocess.check_output(["curl", "-fsSL", "--retry", "3", "--max-time", "180", url]))

def fetch_period(start, end):
    rows = []
    while True:
        query = {"$select": "complaint_type,incident_zip,count(*) AS total",
                 "$where": where_period(start, end),
                 "$group": "complaint_type,incident_zip", "$order": "complaint_type,incident_zip",
                 "$limit": 50000, "$offset": len(rows)}
        page = query_source(query)
        rows.extend(page)
        if len(page) < 50000:
            break
    if not rows:
        raise ValueError(f"Missing data for {start} through {end}")
    return rows

def source_metadata(start, end):
    latest = query_source({"$select": "created_date", "$where": where_period(start, end),
                           "$order": "created_date DESC", "$limit": 1})[0]["created_date"]
    latest_day = latest.split("T")[0]
    total = query_source({"$select": "count(*) AS total",
                          "$where": where_period(latest_day, end)})[0]["total"]
    return {"retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "latest_observation": latest, "source_end_exclusive": end,
            "latest_day_requests": int(total)}

def write_json(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, separators=(",", ":")) + "\n")
    tmp.replace(path)

def fetch_year(year):
    path = cache / f"{year}.json"
    source = cache / f"{year}-source.json"
    latest_year = year == FORECAST_YEAR - 1
    if path.exists() and (not latest_year or source.exists()):
        return
    start, end = f"{year}-01-01", f"{year+1}-01-01"
    if year < 2022:
        dates = [f"{year}-{month:02d}-01" for month in (1, 4, 7, 10)] + [end]
        totals = {}
        for quarter_start, quarter_end in zip(dates, dates[1:]):
            for row in fetch_period(quarter_start, quarter_end):
                key = (row["complaint_type"], row["incident_zip"])
                totals[key] = totals.get(key, 0) + int(row["total"])
        rows = [{"complaint_type": t, "incident_zip": z, "total": n} for (t, z), n in totals.items()]
    else:
        rows = fetch_period(start, end)

    metadata = source_metadata(start, end) if latest_year else None
    write_json(path, rows)
    if metadata is not None:
        write_json(source, metadata)
    print(year, len(rows), flush=True)

with ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(fetch_year, SOURCE_YEARS))
