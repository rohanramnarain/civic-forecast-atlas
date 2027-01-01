// Run with NODE_PATH pointing to the installed Firebase CLI's parent directory.
const { Client } = require("firebase-tools/lib/apiv2");
const { getProjectDefaultAccount } = require("firebase-tools/lib/auth");
const { requireAuth } = require("firebase-tools/lib/requireAuth");

async function publish() {
  const project = "civicgrid-e8b69";
  await requireAuth({ project, ...getProjectDefaultAccount(process.cwd()) });
  const api = new Client({ urlPrefix: "https://firestore.googleapis.com" });
  const documents = "/v1/projects/" + project + "/databases/nycdata/documents";
  const leaderboardPath = documents + "/config/leaderboard_2027_v1";
  const ranking = await api.post(documents + ":runQuery", {
    structuredQuery: {
      from: [{ collectionId: "scores_2027_v1" }],
      orderBy: [{ field: { fieldPath: "points" }, direction: "DESCENDING" }],
      limit: 20,
    },
  });
  let previousPoints;
  let rank = 0;
  const leaders = ranking.body.filter(entry => entry.document).map(({ document }, index) => {
    const points = Number(document.fields.points.integerValue);
    if (points !== previousPoints) rank = index + 1;
    previousPoints = points;
    const name = document.fields.name?.stringValue?.trim();
    return { mapValue: { fields: {
      rank: { integerValue: String(rank) },
      name: { stringValue: name && !name.includes("@") ? name : "CivicGrid contributor" },
    } } };
  });
  const refreshedAt = new Date().toISOString();
  await api.patch(leaderboardPath, {
    fields: { leaders: { arrayValue: { values: leaders } }, refreshedAt: { timestampValue: refreshedAt } },
  });
  console.log("Published weekly rankings", refreshedAt);
}

if (require.main === module) publish().catch(error => { console.error(error.message); process.exitCode = 1; });
