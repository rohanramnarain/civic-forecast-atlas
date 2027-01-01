# CivicGrid NYC · Data Science Without Data Centers

CivicGrid predicts how many NYC 311 complaints a ZIP code will receive in 2027. Pick a complaint type, search for a ZIP or neighborhood, and run three trained models on your device. Each saved prediction can be viewed and shared by anyone. The release covers **186 complaint types and 26,583 eligible ZIP/type combinations**. [Open CivicGrid](https://civicgrid-e8b69.web.app/) · [Prediction methodology](https://civicgrid-e8b69.web.app/methodology/)

## Explore the site

| View | What you can do |
| --- | --- |
| **Complaints** | Search complaint types, search ZIPs by neighborhood, click the map, or select one of the top three hotspots. Hover shows the ZIP and neighborhood. The chart shows recorded counts for 2024–2026 in the ZIP’s map color and the average 2027 prediction in a gradient. Reset clears the selection and restores the citywide view. |
| **Compare** | Choose two ZIPs and one complaint type. The charts use a shared scale for all eight bars and show the count and percentage change from 2024 to 2026. Saved predictions load automatically. Missing predictions run locally and are shared. |

Neighborhoods help people find the right ZIP. A ZIP can cover several neighborhoods. Map clicks use the neighborhood at the selected point when available. ZIP-only selections use a representative neighborhood based on geographic overlap. All estimates cover the **whole ZIP**. The data measures requests reported to 311, so repeated reports and differences in reporting behavior affect the counts. [NYC 311 service requests](https://data.cityofnewyork.us/d/erm2-nwe9) · [NYC 2020 Neighborhood Tabulation Areas](https://data.cityofnewyork.us/d/9nt8-h7nd)

**Share this prediction** preserves the ZIP, neighborhood, and exact complaint type. **Share this comparison** also preserves both neighborhoods in order and opens Compare. The buttons use the device share sheet or provide a link to copy. Both sender and recipient can use these features without signing in. [Example prediction](https://civicgrid-e8b69.web.app/?zip=10003&complaint=HEAT%2FHOT+WATER&neighborhood=East+Village)

**How predictions work** explains local inference, sharing, chart interpretation, and model accuracy in four keyboard-operable sections that expand one at a time. Each model has an animated first-tree walkthrough for the selected input. **Why Do This** explains the community goal. **Authors and Sources** sits beside **How predictions work** and has two expandable sections with author credentials, LinkedIn profiles, NYC Open Data links, and the methodology. The homepage has a prerendered introduction, canonical URL, skyline preview image, and sitemap. [Sitemap](https://civicgrid-e8b69.web.app/sitemap.xml)

## Run, test, and deploy

Install Node.js and npm. The project has been built with Node 20.19.5. From the project root, install the locked dependencies and open the local URL printed by Vite.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npx tsc --noEmit` | Type-check the application |
| `npm test` | Run Vitest. The separate Auth and Firestore integration test runs against emulators when `CIVIC_TEST_EMULATORS` is set. |
| `npm run lint` | Run ESLint |
| `npm run build` | Produce the static site in `.output/public/` |
| `npm run preview` | Preview the production build locally |
| `npm run deploy:firebase` | Build and deploy Hosting to the project selected in `.firebaserc` |

For deployment, authenticate the Firebase CLI with an account that has access to `civicgrid-e8b69`. Deploy the release’s Firestore rules with `firebase deploy --only firestore:rules --project civicgrid-e8b69` before deploying Hosting. The local frontend uses the configured Firebase project for shared data. The scoring integration test uses disposable emulator identities. [Firebase configuration](firebase.json) · [Security rules](firestore.rules) · [Scoring test](src/test/contributions.test.ts)

## Data, models, and evaluation

The static input snapshot, ZIP polygons, neighborhood polygons, and trained ONNX files ship with the site. There is no per-prediction Cloud Storage upload or remote GPU invocation. ONNX Runtime Web uses WebAssembly on the visitor’s CPU. Firebase Hosting serves the files, Firestore stores shared estimates, and the Mac runs the scheduled publisher.

Training uses annual NYC Open Data aggregates from 2020–2026. The original 16 complaint types and 170 added types define the release vocabulary. An eligible pair has recorded activity in at least one of 2024–2026. The January 1, 2027 source snapshot includes requests opened through early December 31, 2026, New York time. The 2026 counts and backtest reflect that snapshot and can change when the city publishes more records. [NYC 311 service requests](https://data.cityofnewyork.us/d/erm2-nwe9)

The 38 model inputs are the 2026, 2025, and 2024 counts, the 2025–2026 and 2024–2025 differences, the three-year mean, then 16 complaint-type and 16 ZIP embedding coordinates. The embeddings derive from the 2020 ZIP/type matrix and are stored as scaled int8 values. The models learn a change in log count. The exported graphs transform it back to a nonnegative complaint estimate.

The 2026 backtest trained on 2023–2025 targets, then predicted **26,161 ZIP/type pairs across 186 categories** with prior history. The final 2027 models also trained on the 2026 targets. The benchmark repeats the previous year’s count. Error is the absolute difference between a prediction and the observed count, measured in complaints per ZIP/type pair.

| 2026 backtest measure | Three-model average | Prior-year benchmark |
| --- | ---: | ---: |
| Within five complaints | 50.70% | 51.10% |
| Median absolute error | 4.81 | 5.00 |
| Mean absolute error | 40.16 | 41.77 |
| 90th percentile absolute error | 75.06 | 78.00 |

XGBoost had a mean absolute error of 40.71 complaints, LightGBM 40.17, and Random Forest 40.02. Accuracy varies by ZIP and complaint type. [Release model card, cohort results and file hashes](public/models/2027-v1/model-card.json) · [Error distribution](src/lib/civic/validation-errors.json)

### Reproduce training or validation

Use a Python environment with NumPy, scikit-learn, XGBoost, LightGBM, ONNX, ONNX Runtime, skl2onnx, and onnxmltools. The fetcher uses curl and reuses cached annual aggregates. Reproducing the published metrics requires the release’s original snapshot because NYC Open Data can revise historical counts.

```sh
python scripts/fetch-training-years.py /tmp/civic-training-years
python scripts/train-311.py /tmp/civic-training-years --validation-only
```

Validation-only mode checks the backtest against the released model card and writes the error distribution. To regenerate the full local release, run the two commands below. They write model and input artifacts. For a new production release, use new versioned model, input, and Firestore collection paths because existing results and cached assets are release-specific.

```sh
python scripts/train-311.py /tmp/civic-training-years
python scripts/export-explainer-trees.py
```

## Firebase data and account privacy

The production project is `civicgrid-e8b69`. The app uses the `nycdata` Firestore Standard database in the `nam5` multi-region. The public dataset and models are Hosting files. Browsing map polygons, hovering, filtering complaint names, and typing a ZIP use local data.

| Firestore path in nycdata | Contents and access |
| --- | --- |
| `forecasts_2027_v1/{zip}_{typeId}` | One immutable public document per saved combination with all three estimates. The browser checks for an existing result, caches confirmed results in the tab, and uses a create-only write for a new result. |
| `scores_2027_v1/{uid}` and its `predictions/{selection}` subcollection | Owner-only score and receipts. A signed-in manual prediction can earn one point for each distinct ZIP/type per account, even when someone else already saved that prediction. A transaction creates the receipt and increments the score together. |
| `config/leaderboard_2027_v1` | Public top 20 display names and ranks. Contributors with equal points share a rank. Exact scores stay in the private collection. |
| `config/coverage_2026_v2` | Public citywide completed count and measurement time. Historical snapshot. Updates retired. |
| `config/coverage_map_2026_v2` | Public per-ZIP index of completed complaint type IDs and snapshot time. Historical snapshot. Updates retired. |

Google is the sign-in provider. Each forecast release has its own saved estimates and scores. Existing selection links open the current release. Opening the leaderboard reads one public summary and, for a signed-in user, their private score. A new personal point ordinarily adds a receipt lookup, two writes, and applicable security-rule reads. Repeats do not earn additional points. The automatic Compare flow loads or publishes estimates independently of the scoring transaction. [Prediction reads and writes](src/lib/civic/sharedForecast.ts) · [Scoring transaction](src/lib/civic/contributions.ts)

## Mac publisher and refresh schedules

The Mac’s per-user LaunchAgent, `nyc.civicgrid.forecast-coverage`, runs the installed publisher each Monday at 9 a.m. Mac local time. Each run uses the signed-in Firebase CLI to query the top 20 scores and publish display names and ranks. If the Mac sleeps through the scheduled time while the agent is loaded, launchd runs the job on wake. Personal points update when earned.

The repository script and the LaunchAgent’s installed copy are separate. After changing the publisher, update the installed copy on the configured Mac. The following commands inspect the schedule and run the repository version manually. Running the publisher immediately refreshes the production leaderboard.

```sh
launchctl print "gui/$(id -u)/nyc.civicgrid.forecast-coverage"
NODE_PATH="$(npm root -g)" node scripts/publish-forecast-coverage.cjs
```

Installed script: `~/Library/Application Support/CivicGrid/publish-forecast-coverage.cjs`. LaunchAgent: `~/Library/LaunchAgents/nyc.civicgrid.forecast-coverage.plist`. Error log: `~/Library/Logs/CivicGrid-coverage.log`. [Publisher source](scripts/publish-forecast-coverage.cjs)

## What does it cost?

These are **USD estimates from the November 27, 2026 project audit of the 2026 forecast**. The project API identified `nycdata` as its free-tier-eligible database. The audit used daily allowances of 50,000 reads and 20,000 writes, with excess operations in `nam5` priced at $0.06 per 100,000 reads and $0.18 per 100,000 writes. Daily allowances reset each day. Hosting included 10 GB of monthly transfer, then $0.15/GB. Hosting also included 10 GB of retained storage. Check the current rates and invoice when budgeting. [Firestore pricing](https://cloud.google.com/firestore/pricing) · [Hosting pricing](https://firebase.google.com/docs/hosting/usage-quotas-pricing) · [Project billing report](https://console.cloud.google.com/billing/reports?project=civicgrid-e8b69)

**Observed usage.** The month-to-date meters showed 764,097 reads, 179 writes, about 185 MB of Firestore data and indexes, 0.36 GB of Hosting transfer, and 0.65 GB of retained Hosting files. Two earlier read spikes accounted for approximately $0.26 in estimated document reads after daily allowances. Estimated Hosting overage was $0. A working budget at the observed traffic level was **about $1/month**.

**Growing to full coverage.** Starting from 144 saved predictions, 26,017 additional shared documents would complete the release. At the audited rate, the prediction writes alone cost about **4.7 cents before free allowances**. Signed-in scoring, reads, index queries, and traffic are additional. The scheduled publisher performs zero coverage reads or writes at every collection size.

**Hosting traffic.** The measured compressed payload was about 0.91 MB for a cold map visit and another 2.59 MB for a browser’s first local prediction. With the full 10 GB transfer allowance available, the examples below use 3.50 MB per fresh browser that downloads the map and runs inference. A returning browser can reuse cached models. A visitor viewing a saved result can skip the model download.

| Monthly activity scenario | Estimated Hosting transfer | Estimated transfer charge |
| --- | ---: | ---: |
| 1,000 fresh browsers run about 26 predictions each | 3.5 GB | $0 |
| 10,000 fresh browsers each run a local prediction | 35 GB | $3.75 |
| 26,017 fresh browsers each complete one remaining prediction | 91 GB | $12.16 |
| 100,000 fresh browsers each run a local prediction | 350 GB | $51 |

The full-coverage estimate was **roughly $0–$1/month at the audited traffic level**, or **roughly $12–$13 for a month with 26,000 separate cold browsers each contributing one prediction**. Traffic, cache reuse, scoring activity, other project usage, and the timing of daily quotas affect the bill. [Hosting usage dashboard](https://console.firebase.google.com/project/civicgrid-e8b69/hosting/usage)

## Project map

| Location | Purpose |
| --- | --- |
| [CivicExplorer](src/components/civic/CivicExplorer.tsx) | Map, ZIP selection, prediction panel, and view switching |
| [CompareNeighborhoods](src/components/civic/CompareNeighborhoods.tsx) | Two-ZIP comparison, shared chart scale, and on-demand inference |
| [Data loader](src/lib/civic/data.ts) and [model runner](src/lib/civic/models.ts) | Release inputs, feature construction, ONNX sessions, and local inference |
| [Static data](public/data/) and [2027 v1 models](public/models/2027-v1/) | Prediction inputs, geographic boundaries, trained files, and model evaluation |
| [Methodology page](public/methodology/index.html) | Crawlable explanation of the source data, prediction method, and validation |
| [Project instructions](AGENTS.md) | Lovable integration and repository conventions |

## Authors

- Rohan Ramnarain — M.S. in Data Analysis and Visualization, CUNY Graduate Center. [LinkedIn](https://www.linkedin.com/in/rohan-ramnarain-m-s-53764127a/)
- Marilyn Echeverria — B.S. in Applied Mathematics, Queens College. [LinkedIn](https://www.linkedin.com/in/marilyn-echeverria/)
- Matthew Bologna — B.S. student in Computer Science, Baruch College. [LinkedIn](https://www.linkedin.com/in/matthew-bologna-540564271/)
