import type { InferenceSession } from "onnxruntime-web";

import { featureVector, type ZipRecord } from "./data";
import { modelCard as card, modelDirectory } from "./release";

export const MODELS = [
  { id: "xgboost", label: "XGBoost", file: "xgboost.onnx", mae: card.models.xgboost.mae },
  { id: "random_forest", label: "Random Forest", file: "random_forest.onnx", mae: card.models.random_forest.mae },
  { id: "lightgbm", label: "LightGBM", file: "lightgbm.onnx", mae: card.models.lightgbm.mae },
] as const;
export type ModelId = (typeof MODELS)[number]["id"];

const sessions = new Map<ModelId, Promise<InferenceSession>>();
let ortP: Promise<typeof import("onnxruntime-web/wasm")> | null = null;

function ort() {
  if (!ortP) {
    ortP = import("onnxruntime-web/wasm").then((m) => {
      m.env.wasm.numThreads = 1;
      return m;
    });
  }
  return ortP;
}

export function loadModel(id: ModelId) {
  let s = sessions.get(id);
  if (!s) {
    const m = MODELS.find((x) => x.id === id)!;
    s = ort().then((o) => o.InferenceSession.create(`${modelDirectory}/${m.file}`, { executionProviders: ["wasm"] }));
    sessions.set(id, s);
    s.catch(() => sessions.delete(id));
  }
  return s;
}

export async function predict(id: ModelId, features: Float32Array) {
  const o = await ort();
  const s = await loadModel(id);
  const t0 = performance.now();
  const out = await s.run({ [s.inputNames[0]!]: new o.Tensor("float32", features, [1, features.length]) });
  const v = Number(out[s.outputNames[0]!]!.data[0]);
  if (!Number.isFinite(v)) throw new Error("Invalid model output");
  return { value: Math.max(0, v), ms: performance.now() - t0 };
}


export async function predictRecord(record: ZipRecord) {
  const features = featureVector(record);
  const values = [];
  for (const model of MODELS) {
    values.push({ id: model.id, ...(await predict(model.id, features)) });
  }
  return values;
}
