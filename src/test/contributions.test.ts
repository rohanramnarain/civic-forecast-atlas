// Run against disposable Auth and Firestore emulators with a demo project.
import { expect, it, vi } from "vitest";
import { connectAuthEmulator, GoogleAuthProvider, signInWithCredential, signOut } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, setDoc } from "firebase/firestore/lite";
import { accounts, creditPrediction } from "@/lib/civic/contributions";
import type { Forecast } from "@/lib/civic/sharedForecast";

it.skipIf(!process.env['CIVIC_TEST_EMULATORS'])("credits distinct forecasts once and keeps scores private", async () => {
  const realFetch = globalThis.fetch;
  const projectId = "demo-civicgrid";
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).endsWith("/__/firebase/init.json")
      ? Promise.resolve(Response.json({ apiKey: "demo", projectId }))
      : realFetch(input, init));
  try {
    const { auth, db } = await accounts();
    connectAuthEmulator(auth, "http://127.0.0.1:9499", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 9480);
    const values: Forecast[] = [{ id: "xgboost", value: 2 }, { id: "lightgbm", value: 3 }, { id: "random_forest", value: 4 }];
    const estimates = Object.fromEntries(values.map(r => [r.id, r.value]));
    await setDoc(doc(db, "forecasts_2026_v2", "10003_3"), estimates);
    for (const pair of ["10003_1", "10003_2"]) {
      await setDoc(doc(db, "forecasts_2027_v1", pair), estimates);
    }
    const login = async (name: string) => (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({
      sub: name, name, email: name + "@example.com", email_verified: true,
    })))).user.uid;
    const alice = await login("Alice");
    const score = doc(db, "scores_2027_v1", alice);
    await expect(creditPrediction(alice, "10003_3", values)).rejects.toMatchObject({ code: "permission-denied" });
    const first = await Promise.all([creditPrediction(alice, "10003_1", values), creditPrediction(alice, "10003_1", values)]);
    expect(first.sort()).toEqual([false, true]);
    expect(await creditPrediction(alice, "10003_2", values)).toBe(true);
    expect((await getDoc(score)).get("points")).toBe(2);
    await expect(setDoc(score, { points: 500, last: "10003_2", name: "Alice" })).rejects.toMatchObject({ code: "permission-denied" });
    const bob = await login("Bob");
    await expect(getDoc(score)).rejects.toMatchObject({ code: "permission-denied" });
    expect(await creditPrediction(bob, "10003_1", values)).toBe(true);
    await signOut(auth);
    await expect(getDoc(score)).rejects.toMatchObject({ code: "permission-denied" });
    await getDoc(doc(db, "config", "leaderboard_2027_v1"));
  } finally { vi.unstubAllGlobals(); }
}, 45000);
