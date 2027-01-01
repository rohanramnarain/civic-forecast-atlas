import { MODELS, type ModelId } from "./models";
import { releaseKey } from "./release";

export type Forecast = { id: ModelId; value: number; ms?: number };
const documents = "https://firestore.googleapis.com/v1/projects/civicgrid-e8b69/databases/nycdata/documents";
const collection = `${documents}/forecasts_${releaseKey}`;

export async function readCoverage(signal: AbortSignal) {
  const response = await fetch(documents + "/config/coverage_2026_v2", { signal, cache: "no-cache" });
  if (!response.ok) throw new Error("Community coverage unavailable");
  const { fields } = await response.json();
  const count = Number(fields?.predicted?.integerValue);
  const measuredAt = new Date(fields?.measuredAt?.timestampValue);
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isFinite(measuredAt.getTime())) {
    throw new Error("Invalid community coverage");
  }
  return { count, measuredAt };
}

// Published documents are immutable for this model release.
const confirmed = new Map<string, Forecast[]>();

function documentUrl(zip: string, typeId: number) {
  return collection + "/" + zip + "_" + typeId;
}

export async function readForecast(zip: string, typeId: number, signal?: AbortSignal): Promise<Forecast[] | null> {
  const url = documentUrl(zip, typeId);
  const cached = confirmed.get(url);
  if (cached) return cached;
  const response = await fetch(url, { signal: signal ?? null, cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Shared prediction unavailable");
  const { fields } = await response.json();
  const results = MODELS.map(({ id }) => {
    const field = fields?.[id];
    const value = Number(field?.doubleValue ?? field?.integerValue);
    if (!Number.isFinite(value) || value < 0) throw new Error("Invalid shared prediction");
    return { id, value };
  });
  confirmed.set(url, results);
  return results;
}

export async function shareForecast(zip: string, typeId: number, results: Forecast[]) {
  const url = documentUrl(zip, typeId);
  const matches = (saved: Forecast[]) => saved.every(({ id, value }) => results.some(r => r.id === id && r.value === value));
  const cached = confirmed.get(url);
  if (cached && matches(cached)) return;
  const fields = Object.fromEntries(results.map(({ id, value }) => [id, { doubleValue: value }]));
  const response = await fetch(url + "?currentDocument.exists=false", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (response.ok) {
    confirmed.set(url, results.map(({ id, value }) => ({ id, value })));
    return;
  }
  // A prior run (possibly from another tab) may already have published these estimates.
  const previous = await readForecast(zip, typeId);
  if (!previous || !matches(previous)) {
    throw new Error("Could not share this prediction");
  }
}
