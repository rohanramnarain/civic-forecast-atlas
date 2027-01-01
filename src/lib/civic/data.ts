import type * as GeoJSON from "geojson";
import { inputSnapshotUrl, modelCard } from "./release";
import zipBoroughs from "./zip-boroughs.json";

// Assigned by greatest overlap with NYC Open Data borough land polygons (gthc-hcne).
const boroughByZip: Readonly<Record<string, string>> = zipBoroughs;

export type ComplaintHistory = {
  zipcode: string;
  type: string;
  current: number;
  lag1: number;
  lag2: number;
};

export type ZipRecord = ComplaintHistory & {
  typeId: number;
  typeEmbedding: Int8Array;
  zipEmbedding: Int8Array;
};

export type Dataset = {
  forecastablePairs: number;
  types: string[];
  byType: Map<string, Map<string, ZipRecord>>;
  geo: GeoJSON.FeatureCollection;
  zipMeta: Map<string, { lat: number; lon: number; borough: string }>;
};

type Snapshot = {
  release: string;
  history_years: number[];
  types: string[];
  zips: string[];
  typeEmb: string[];
  zipEmb: string[];
  rows: [number, number, number, number, number][];
};

function decodeEmbedding(value: string) {
  const bytes = Int8Array.from(atob(value), c => c.charCodeAt(0));
  if (bytes.length !== 16) throw new Error("Invalid forecast embedding");
  return bytes;
}

let cache: Promise<Dataset> | null = null;

export function loadDataset(): Promise<Dataset> {
  if (cache) return cache;
  cache = (async () => {
    const [snapshot, geo] = await Promise.all([
      fetch(inputSnapshotUrl).then(r => r.json() as Promise<Snapshot>),
      fetch("/data/nyc-zipcodes.geojson").then(r => r.json() as Promise<GeoJSON.FeatureCollection>),
    ]);
    if (snapshot.release !== modelCard.release || snapshot.history_years.length !== modelCard.history_years.length ||
        modelCard.history_years.some((year, index) => snapshot.history_years[index] !== year)) {
      throw new Error("Forecast inputs do not match the model release");
    }
    const typeEmb = snapshot.typeEmb.map(decodeEmbedding);
    const zipEmb = snapshot.zipEmb.map(decodeEmbedding);
    const byType = new Map<string, Map<string, ZipRecord>>();
    for (const [typeId, zipId, lag2, lag1, current] of snapshot.rows) {
      const type = snapshot.types[typeId]!;
      const zipcode = snapshot.zips[zipId]!;
      let records = byType.get(type);
      if (!records) byType.set(type, records = new Map());
      records.set(zipcode, { type, typeId, zipcode, current, lag1, lag2,
        typeEmbedding: typeEmb[typeId]!, zipEmbedding: zipEmb[zipId]! });
    }
    const zipMeta = new Map<string, { lat: number; lon: number; borough: string }>();
    for (const f of geo.features) {
      const p = f.properties ?? {};
      const zip = String(p["zipcode"]);
      zipMeta.set(zip, { borough: boroughByZip[zip] ?? "Outside NYC", lat: Number(p["INTPTLAT10"]), lon: Number(p["INTPTLON10"]) });
    }
    const types = [...byType.keys()].sort((a, b) => prettyType(a).localeCompare(prettyType(b)));
    const forecastablePairs = [...byType.values()].reduce((total, pairs) => total + pairs.size, 0);
    return { types, byType, geo, zipMeta, forecastablePairs };
  })();
  return cache;
}

export function prettyType(t: string) {
  // NYC reports these as distinct, case-sensitive problem labels.
  if (["asbestos", "elevator", "plumbing"].includes(t.toLowerCase())) return t;
  return t.toLowerCase().replace(/(^|[\s/-])\w/g, (s) => s.toUpperCase()).replace("Hot Water", "Hot Water");
}

export function featureVector(r: ZipRecord): Float32Array {
  const out = new Float32Array(38);
  out.set([r.current, r.lag1, r.lag2, r.current - r.lag1, r.lag1 - r.lag2, (r.current + r.lag1 + r.lag2) / 3]);
  for (let i = 0; i < 16; i++) {
    out[6 + i] = r.typeEmbedding[i]! / 127;
    out[22 + i] = r.zipEmbedding[i]! / 127;
  }
  return out;
}
