import modelCard from "../../../public/models/2027-v1/model-card.json";

export { modelCard };
export const forecastYear = modelCard.forecast_year;
export const historyStartYear = modelCard.history_years[0]!;
export const historyMiddleYear = modelCard.history_years[1]!;
export const historyEndYear = modelCard.history_years[2]!;
export const historyRange = `${historyStartYear}–${historyEndYear}`;
export const modelDirectory = `/models/${modelCard.release}`;
export const inputSnapshotUrl = `/data/forecast-inputs-${modelCard.release}.json`;
export const releaseKey = modelCard.release.replaceAll("-", "_");

// NYC Open Data reports these timestamps in local wall time, without an offset.
export const snapshotCutoff = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
}).format(new Date(`${modelCard.data_snapshot.latest_observation}Z`));
export const historyCoverageNote = `${historyEndYear} counts include requests through ${snapshotCutoff} New York time.`;
