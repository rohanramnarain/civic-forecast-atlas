import type { Dataset } from "./data";

type Published = { ids: Record<string, number[]>; measuredAt: Date };

export async function loadCoverageMap(signal: AbortSignal): Promise<Published> {
  const response = await fetch("https://firestore.googleapis.com/v1/projects/civicgrid-e8b69/databases/nycdata/documents/config/coverage_map_2026_v2", { signal, cache: "no-cache" });
  if (!response.ok) throw new Error("Coverage map unavailable");
  const { fields } = await response.json();
  const ids = JSON.parse(fields.byZip.stringValue);
  const measuredAt = new Date(fields.measuredAt.timestampValue);
  if (!ids || typeof ids !== "object" || Array.isArray(ids) || !Number.isFinite(measuredAt.getTime())) throw new Error("Invalid coverage map");
  return { ids, measuredAt };
}

export function coverageByZip(data: Dataset, published: Published) {
  const coverage = new Map<string, { total: number; done: number; missing: string[] }>();
  for (const type of data.types) {
    for (const record of data.byType.get(type)!.values()) {
      let group = coverage.get(record.zipcode);
      if (!group) {
        group = { total: 0, done: 0, missing: [] };
        coverage.set(record.zipcode, group);
      }
      group.total++;
      if (published.ids[record.zipcode]?.includes(record.typeId)) group.done++;
      else group.missing.push(type);
    }
  }
  return coverage;
}
