import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { doc, getDoc, getFirestore, increment, runTransaction } from "firebase/firestore/lite";
import { releaseKey } from "./release";
import type { Forecast } from "./sharedForecast";

async function initialize() {
  const response = await fetch("https://civicgrid-e8b69.web.app/__/firebase/init.json");
  if (!response.ok) throw new Error("Sign-in configuration unavailable");
  const app = initializeApp(await response.json(), "civicgrid");
  return { auth: getAuth(app), db: getFirestore(app, "nycdata") };
}

let pending: ReturnType<typeof initialize> | undefined;
export function accounts() {
  return pending ??= initialize().catch(error => { pending = undefined; throw error; });
}

export async function creditPrediction(uid: string, selection: string, results: Forecast[]) {
  const { auth, db } = await accounts();
  if (auth.currentUser?.uid !== uid) throw new Error("Account changed");
  const score = doc(db, `scores_${releaseKey}`, uid);
  const receipt = doc(score, "predictions", selection);
  const estimates = Object.fromEntries(results.map(({ id, value }) => [id, value]));
  const credited = await runTransaction(db, async transaction => {
    if ((await transaction.get(receipt)).exists()) return false;
    transaction.set(receipt, estimates);
    transaction.set(score, { points: increment(1), last: selection, name: auth.currentUser?.displayName ?? "" }, { merge: true });
    return true;
  }).catch(async error => {
    // A concurrent tab can create the receipt before this commit is evaluated.
    if ((await getDoc(receipt)).exists()) return false;
    throw error;
  });
  window.dispatchEvent(new Event("civic-points-updated"));
  return credited;
}
