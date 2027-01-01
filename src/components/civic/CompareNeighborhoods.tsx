import { useEffect, useState } from "react";
import { prettyType, type Dataset, type ZipRecord } from "@/lib/civic/data";
import { comparisonParams, type ComparisonPlace } from "@/lib/civic/comparisonLink";
import { ShareLink } from "./ShareForecastLink";
import { predictRecord } from "@/lib/civic/models";
import { forecastYear, historyCoverageNote, historyRange } from "@/lib/civic/release";
import { readForecast, shareForecast } from "@/lib/civic/sharedForecast";
import { HistoryChart } from "./HistoryChart";
import { ZipPicker } from "./ZipPicker";

const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
const loadingMessage = `Loading ${forecastYear} prediction…`;
const unavailableMessage = `${forecastYear} prediction unavailable.`;

function change(record?: ZipRecord) {
  if (!record) return "No history";
  const delta = record.current - record.lag2;
  if (record.lag2 === 0) return delta === 0 ? "No change" : signed.format(delta) + " (from zero)";
  return signed.format(delta) + " (" + percent.format(delta / record.lag2) + ")";
}

// The two charts share the same single-threaded browser inference sessions.
let inferenceQueue = Promise.resolve();

function useComparisonForecast(record: ZipRecord | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ record: ZipRecord; value: number | null; message: string }>();
  useEffect(() => {
    if (!record) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(rec: ZipRecord) {
      setResult({ record: rec, value: null, message: loadingMessage });
      const saved = await readForecast(rec.zipcode, rec.typeId, signal).catch(() => null);
      if (signal.aborted) return;
      let values = saved;
      if (!values) {
        const run = inferenceQueue.then(() => signal.aborted ? null : predictRecord(rec));
        inferenceQueue = run.then(() => {}, () => {});
        values = await run;
      }
      if (!values || signal.aborted) return;
      const value = values.reduce((sum, row) => sum + row.value, 0) / values.length;
      setResult({ record: rec, value, message: "" });
      if (!saved) {
        try { await shareForecast(rec.zipcode, rec.typeId, values); }
        catch { if (!signal.aborted) setResult({ record: rec, value, message: "Showing a local estimate. Sharing is unavailable." }); }
      }
    }
    load(record).catch(() => {
      if (!signal.aborted) setResult({ record, value: null, message: unavailableMessage });
    });
    return () => controller.abort();
  }, [record, attempt]);
  const current = record && result?.record === record ? result : undefined;
  return { value: current?.value ?? null, message: current?.message ?? loadingMessage, retry: () => setAttempt(n => n + 1) };
}

export function CompareNeighborhoods({ data, type, zips, places, onChange, heatColorFor }: {
  heatColorFor: (count: number) => string;
  data: Dataset | null; type: string; zips: string[]; places: ComparisonPlace[]; onChange: (places: ComparisonPlace[]) => void;
}) {
  const params = comparisonParams(places, type);
  const records = places.map(({ zip }) => data?.byType.get(type)?.get(zip));
  const firstForecast = useComparisonForecast(records[0]);
  const secondForecast = useComparisonForecast(records[1]);
  const forecasts = [firstForecast, secondForecast];
  const scaleMax = Math.max(1, firstForecast.value ?? 0, secondForecast.value ?? 0, ...records.flatMap(r => r ? [r.lag2, r.lag1, r.current] : []));
  return (
    <section className="mt-5" aria-labelledby="compare-heading">
      <h2 id="compare-heading" className="font-display text-2xl">Compare two neighborhoods</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare recorded complaints from {historyRange} and the gradient {forecastYear} predictions on the same scale.</p>
      <p className="mt-1 text-xs text-muted-foreground">{historyCoverageNote}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {places.map((place, i) => {
          const label = i === 0 ? "First ZIP or neighborhood" : "Second ZIP or neighborhood";
          return <div key={i} className="min-w-0">
            <label htmlFor={`compare-zip-${i}`} className="text-xs text-muted-foreground">{label}</label>
            <div className="mt-1 flex"><ZipPicker id={`compare-zip-${i}`} searchLabel={label} zips={zips.filter(zip => zip !== places[1-i]?.zip)}
              value={place.zip} neighborhood={place.name} onChange={(zip, name) => onChange(places.map((p, n) => n === i ? { zip, name } : p))} /></div>
          </div>;
        })}
      </div>
      {data && <>
        <ShareLink key={params.toString()} kind="comparison" params={params} title={`${forecastYear} ${prettyType(type)} predictions · ${places.map(p => [p.name, p.zip].filter(Boolean).join(" ")).join(" vs. ")}`} />
        <h3 className="mt-5 font-semibold">{prettyType(type)} complaints</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {places.map((place, i) => {
            const rec = records[i];
            const forecast = forecasts[i]!;
            return <div key={i} className="min-w-0">
              {rec ? <>
                <HistoryChart title={`ZIP ${place.zip}`} rec={rec} forecast={forecast.value} heatColor={heatColorFor(rec.current)} scaleMax={scaleMax} />
                <p className="mt-3 text-sm text-muted-foreground">{historyRange} change <strong className="text-foreground">{change(rec)}</strong></p>
                <p role="status" className="mt-1 text-xs text-muted-foreground">{forecast.message}</p>
                {forecast.message === unavailableMessage && <button className="min-h-11 text-sm text-primary" onClick={forecast.retry}>Retry prediction</button>}
              </> : <p className="mt-6 text-sm">ZIP {place.zip} · No recorded history for this complaint type.</p>}
            </div>;
          })}
        </div>
      </>}
    </section>
  );
}
