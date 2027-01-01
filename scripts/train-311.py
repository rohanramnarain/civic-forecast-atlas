"""Train and verify the active release from annual NYC 311 aggregates."""
import base64
import hashlib
import json
import sys
from datetime import date, datetime
from pathlib import Path

import numpy as np
import onnx
import onnxmltools
import onnxruntime as ort
import skl2onnx
from lightgbm import LGBMRegressor
from onnx import helper, numpy_helper
from onnxmltools.convert.common.data_types import FloatTensorType
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor

from forecast_release import FORECAST_YEAR, HISTORY_YEARS, RELEASE, SOURCE_FIRST_YEAR, SOURCE_YEARS

root = Path(__file__).resolve().parents[1]
data = root / "public/data"
dest = root / "public/models" / RELEASE
cache = Path(sys.argv[1])
dest.mkdir(exist_ok=True)
validation_year = FORECAST_YEAR - 1
training_targets = list(range(SOURCE_FIRST_YEAR + 3, FORECAST_YEAR))
validation_targets = training_targets[:-1]
source_metadata = json.loads((cache / f"{validation_year}-source.json").read_text())
if (date.fromisoformat(source_metadata["source_end_exclusive"]) != date(FORECAST_YEAR, 1, 1)
        or datetime.fromisoformat(source_metadata["latest_observation"]).year != validation_year
        or datetime.fromisoformat(source_metadata["retrieved_at"]).tzinfo is None
        or source_metadata["latest_day_requests"] <= 0):
    raise ValueError(f"Invalid source coverage metadata for {validation_year}")

legacy = json.loads((data / "records-2025.json").read_text())["types"]
added = json.loads((data / "nyc311-history-2023-2025.json").read_text())
types = sorted(legacy + list(added))
zips = sorted({f["properties"]["zipcode"] for f in json.loads((data / "nyc-zipcodes.geojson").read_text())["features"]})
type_ids = {t: i for i, t in enumerate(types)}
zip_ids = {z: i for i, z in enumerate(zips)}
counts = np.zeros((len(SOURCE_YEARS), len(types), len(zips)), dtype=np.int32)
for year in SOURCE_YEARS:
    for row in json.loads((cache / f"{year}.json").read_text()):
        t = type_ids.get(row["complaint_type"].strip())
        z = zip_ids.get(row["incident_zip"].strip())
        if t is not None and z is not None:
            counts[year-SOURCE_FIRST_YEAR, t, z] += int(row["total"])
assert len(types) == 186 and (counts.sum(axis=(1, 2)) > 0).all()

# Learn 16 coordinates for each category and ZIP from their 2020 co-occurrences.
# Freeze this representation before every training and validation target year.
u, s, vh = np.linalg.svd(np.log1p(counts[0]), full_matrices=False)
def quantize(rows):
    norms = np.maximum(np.linalg.norm(rows, axis=1, keepdims=True), 1e-10)
    return np.rint(127 * rows / norms).astype(np.int8)
type_emb = quantize(u[:, :16] * np.sqrt(s[:16]))
zip_emb = quantize(vh[:16].T * np.sqrt(s[:16]))

def features(year):
    index = year - SOURCE_FIRST_YEAR
    a, b, c = counts[index-2:index+1]
    t, z = np.indices(c.shape)
    cols = np.stack((c, b, a, c-b, b-a, (c+b+a)/3), axis=-1)
    return np.concatenate((cols, type_emb[t]/127, zip_emb[z]/127), axis=-1).astype("float32").reshape(-1, 38)

def models():
    return {
        "xgboost": XGBRegressor(n_estimators=75, max_depth=4, learning_rate=.05, objective="reg:absoluteerror", base_score=0.0, n_jobs=2, random_state=42),
        "random_forest": RandomForestRegressor(n_estimators=40, max_depth=9, min_samples_leaf=24, max_features=.8, n_jobs=2, random_state=42),
        "lightgbm": LGBMRegressor(n_estimators=85, num_leaves=23, learning_rate=.04, objective="regression_l1", verbosity=-1, n_jobs=2, random_state=42),
    }

def train(target_years):
    x = np.concatenate([features(y-1) for y in target_years])
    y = np.concatenate([counts[y-SOURCE_FIRST_YEAR].ravel() for y in target_years])
    # Include cold starts, but focus fitting on the histories selectable in the app.
    weights = np.where(x[:, :3].any(axis=1), 1., .05)
    response = np.log1p(y) - np.log1p(x[:, 0])
    fitted = models()
    for model in fitted.values():
        model.fit(x, response, sample_weight=weights)
    return fitted

def predict_count(model, x):
    return np.maximum(0, np.exp(model.predict(x)) * (1 + x[:, 0]) - 1)

held = features(validation_year - 1)
visible = held[:, :3].any(axis=1)
x = held[visible]
y = counts[validation_year-SOURCE_FIRST_YEAR].ravel()[visible]
estimates = {}
for key, model in train(validation_targets).items():
    estimates[key] = predict_count(model, x)
def mae(values):
    return round(float(np.abs(values-y).mean()), 4)

inputs = features(FORECAST_YEAR - 1)
active = inputs[:, :3].any(axis=1)
card = {"release": RELEASE, "source": "https://data.cityofnewyork.us/d/erm2-nwe9",
        "forecast_year": FORECAST_YEAR, "history_years": list(HISTORY_YEARS), "source_years": list(SOURCE_YEARS),
        "category_count": len(types), "forecastable_pairs": int(active.sum()),
        "data_snapshot": source_metadata, "validation_year": validation_year, "validation_rows": len(y),
        "validation_training_targets": validation_targets, "final_training_targets": training_targets,
        "validation_categories": int(visible.reshape(len(types), -1).any(axis=1).sum()),
        "carry_forward_mae": mae(x[:, 0]), "ensemble_mae": mae(np.mean(list(estimates.values()), axis=0)),
        "models": {}}
ensemble = np.mean(list(estimates.values()), axis=0)
type_indices = np.repeat(np.arange(len(types)), len(zips))[visible]
card["cohorts"] = {}
for label, names in [("original", legacy), ("additional", list(added))]:
    mask = np.isin(type_indices, [type_ids[name] for name in names])
    card["cohorts"][label] = {"rows": int(mask.sum()),
        "ensemble_mae": float(np.abs(ensemble[mask] - y[mask]).mean()),
        "carry_forward_mae": float(np.abs(x[mask, 0] - y[mask]).mean())}
def error_distribution(predictions):
    errors = np.abs(predictions - y)
    return {
        "median_absolute_error": round(float(np.median(errors)), 3),
        "within_five_pct": round(float(100 * np.mean(errors <= 5)), 2),
        "p90_absolute_error": round(float(np.percentile(errors, 90)), 3),
    }

if "--validation-only" in sys.argv:
    released = json.loads((dest / "model-card.json").read_text())
    assert card["validation_rows"] == released["validation_rows"]
    assert card["ensemble_mae"] == released["ensemble_mae"]
    assert card["carry_forward_mae"] == released["carry_forward_mae"]
    assert all(mae(v) == released["models"][k]["mae"] for k, v in estimates.items())

distribution = {"ensemble": error_distribution(ensemble), "prior_year": error_distribution(x[:, 0])}
distribution_path = root / "src/lib/civic/validation-errors.json"
if "--validation-only" in sys.argv:
    distribution_path.write_text(json.dumps(distribution, indent=2) + "\n")
    sys.exit(0)
print(card, flush=True)

def export(key, model):
    shape = [("features", FloatTensorType([None, 38]))]
    if key == "random_forest":
        graph = skl2onnx.to_onnx(model, np.zeros((1, 38), dtype=np.float32), target_opset=15)
    elif key == "xgboost":
        graph = onnxmltools.convert_xgboost(model, initial_types=shape, target_opset=15)
    else:
        graph = onnxmltools.convert_lightgbm(model, initial_types=shape, target_opset=15)
    # Package the learned log-change and its inverse transform in one ONNX graph.
    if not any(op.domain == "" for op in graph.opset_import):
        graph.opset_import.append(helper.make_opsetid("", 15))
    out = graph.graph.output[0]
    residual = out.name
    out.name = "forecast"
    graph.graph.initializer.extend([numpy_helper.from_array(np.array([0], dtype=np.int64), "first"),
                                    numpy_helper.from_array(np.array([1], dtype=np.float32), "one"),
                                    numpy_helper.from_array(np.array([0], dtype=np.float32), "zero")])
    graph.graph.node.extend([
        helper.make_node("Gather", [graph.graph.input[0].name, "first"], ["current"], axis=1),
        helper.make_node("Add", ["current", "one"], ["offset"]),
        helper.make_node("Exp", [residual], ["ratio"]),
        helper.make_node("Mul", ["ratio", "offset"], ["scaled"]),
        helper.make_node("Sub", ["scaled", "one"], ["raw"]),
        helper.make_node("Max", ["raw", "zero"], ["forecast"])])
    onnx.checker.check_model(graph)
    return graph.SerializeToString()

exports = {}
for key, model in train(training_targets).items():
    raw = export(key, model)
    session = ort.InferenceSession(raw, providers=["CPUExecutionProvider"])
    actual = session.run(None, {session.get_inputs()[0].name: inputs[active]})[0].ravel()
    np.testing.assert_allclose(actual, predict_count(model, inputs[active]), rtol=2e-5, atol=.002)
    exports[key] = raw
    card["models"][key] = {"mae": mae(estimates[key]), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
    print(key, card["models"][key], flush=True)

def encoded(rows):
    return [base64.b64encode(row.tobytes()).decode() for row in rows]
snapshot = {"release": RELEASE, "history_years": list(HISTORY_YEARS),
            "types": types, "zips": zips, "typeEmb": encoded(type_emb), "zipEmb": encoded(zip_emb),
            "rows": [[int(t), int(z), *map(int, counts[-len(HISTORY_YEARS):, t, z])]
                     for t, z in zip(*np.where(active.reshape(len(types), -1)))]}
for key, raw in exports.items():
    (dest / f"{key}.onnx").write_bytes(raw)
(data / f"forecast-inputs-{RELEASE}.json").write_text(json.dumps(snapshot, separators=(",", ":")) + "\n")
distribution_path.write_text(json.dumps(distribution, indent=2) + "\n")
(dest / "model-card.json").write_text(json.dumps(card, indent=2) + "\n")
