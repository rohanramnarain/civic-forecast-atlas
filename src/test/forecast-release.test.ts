import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { featureVector } from "@/lib/civic/data";
import { MODELS } from "@/lib/civic/models";
import { createHash } from "node:crypto";

it("ships compatible 2024–2026 inputs and models for the 2027 forecast", () => {
  const snapshot = JSON.parse(readFileSync("public/data/forecast-inputs-2027-v1.json", "utf8"));
  const card = JSON.parse(readFileSync("public/models/2027-v1/model-card.json", "utf8"));
  expect(card.release).toBe("2027-v1");
  expect(card.forecast_year).toBe(2027);
  expect(card.history_years).toEqual([2024, 2025, 2026]);
  expect(card.validation_year).toBe(2026);
  expect(card.validation_training_targets).toEqual([2023, 2024, 2025]);
  expect(card.final_training_targets).toEqual([2023, 2024, 2025, 2026]);
  expect(snapshot.rows).toHaveLength(card.forecastable_pairs);
  const categories = new Set();
  for (const [t, z, lag2, lag1, current] of snapshot.rows) {
    categories.add(snapshot.types[t]);
    if (!snapshot.zips[z]) throw new Error("Unknown ZIP index");
    const r = { typeId: t, type: snapshot.types[t], zipcode: snapshot.zips[z], lag2, lag1, current,
      typeEmbedding: new Int8Array(Buffer.from(snapshot.typeEmb[t], "base64")),
      zipEmbedding: new Int8Array(Buffer.from(snapshot.zipEmb[z], "base64")) };
    const input = featureVector(r);
    if (input.length !== 38 || !input.every(Number.isFinite)) throw new Error("Invalid model input");
  }
  expect(categories.size).toBe(186);
  expect(card.category_count).toBe(categories.size);
  for (const model of MODELS) {
    const file = readFileSync(`public/models/2027-v1/${model.file}`);
    expect(createHash("sha256").update(file).digest("hex")).toBe(card.models[model.id].sha256);
  }
});
