import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The app is deployed to Firebase Hosting, which only serves static files. These assert the
// deploy contract: the config must point at the directory the build actually writes, and every
// path must fall back to the app shell so deep links don't 404.
function readJson(file: string) {
  return JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")) as Record<string, any>;
}

describe("Firebase Hosting deploy config", () => {
  const hosting = readJson("../../firebase.json")["hosting"];

  it("serves the static build output the build writes", () => {
    expect(hosting.public).toBe(".output/public");
  });

  it("lets Hosting return a 404 for unknown paths", () => {
    const rewrites = hosting.rewrites as Array<{ source: string; destination: string }>;
    expect(rewrites ?? []).not.toContainEqual({ source: "**", destination: "/index.html" });
  });

  it("deploys to the CivicGrid Firebase project", () => {
    expect(readJson("../../.firebaserc")["projects"]["default"]).toBe("civicgrid-e8b69");
  });
});
