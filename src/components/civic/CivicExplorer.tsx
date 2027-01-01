import type * as GeoJSON from "geojson";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { loadDataset, prettyType, type Dataset, type ZipRecord } from "@/lib/civic/data";
import { MODELS, predictRecord } from "@/lib/civic/models";
import { forecastYear, historyCoverageNote, historyEndYear, modelCard } from "@/lib/civic/release";
import zipNeighborhoods from "@/lib/civic/zip-neighborhoods.json";
import { accounts, creditPrediction } from "@/lib/civic/contributions";
import { Leaderboard } from "./Leaderboard";
import zipNeighborhoodSearch from "@/lib/civic/zip-neighborhood-search.json";
import { ShareForecastLink } from "./ShareForecastLink";
import { ZipPicker } from "./ZipPicker";
import { ModelExplainability } from "./ModelExplainability";
import { HistoryChart, formatEstimate } from "./HistoryChart";
import { comparisonParams, type ComparisonPlace } from "@/lib/civic/comparisonLink";
import { CompareNeighborhoods } from "./CompareNeighborhoods";
import { ComplaintPicker } from "./ComplaintPicker";
import { ForecastExplainer, AuthorsAndSources, WhyDoThis } from "./ForecastExplainer";
import { readForecast, shareForecast, type Forecast } from "@/lib/civic/sharedForecast";
import { cn } from "@/lib/utils";

maplibregl.setWorkerUrl(workerUrl);

// Largest overlapping NYC 2020 Neighborhood Tabulation Area within the ZIP’s borough.
const representativeNeighborhood: Readonly<Record<string, string>> = zipNeighborhoods;

const neighborhoodsByZip: Readonly<Record<string, string[]>> = zipNeighborhoodSearch;

const HEAT_VARS = ["--heat-0", "--heat-1", "--heat-2", "--heat-3", "--heat-4", "--heat-5"];

function cssColor(v: string) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}

const wideMap = () => window.matchMedia("(min-width: 1024px)").matches;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");



export default function CivicExplorer() {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [data, setData] = useState<Dataset | null>(null);
  const [type, setType] = useState("HEAT/HOT WATER");
  const [zip, setZip] = useState<string | null>(null);
  const [clickedArea, setClickedArea] = useState<{ borough: string; name: string } | null>(null);
  const cityView = useRef<(() => void) | null>(null);
  const [showHotspots, setShowHotspots] = useState(false);
  const forecastHeading = useRef<HTMLHeadingElement>(null);
  const zipSelector = useRef<HTMLButtonElement>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [hover, setHover] = useState<{ zip: string; neighborhood: string | undefined; x: number; y: number } | null>(null);
  const [view, setView] = useState("Complaints");
  const [places, setPlaces] = useState<ComparisonPlace[]>([]);
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    loadDataset().then(dataset => {
      const params = new URLSearchParams(window.location.search);
      const zip = params.get("zip");
      const complaint = params.get("complaint");
      const comparisonZips = params.getAll("zip");
      if (params.get("view") === "compare" && complaint && dataset.byType.has(complaint) &&
          comparisonZips.length === 2 && comparisonZips[0] !== comparisonZips[1] && comparisonZips.every(z => dataset.zipMeta.has(z))) {
        const names = params.getAll("neighborhood");
        setPlaces(comparisonZips.map((z, i) => {
          const name = names[i];
          return { zip: z, name: name && neighborhoodsByZip[z]?.includes(name) ? name : representativeNeighborhood[z] };
        }));
        setType(complaint);
        setView("Compare");
      } else if (params.get("view") !== "compare" && zip && complaint && dataset.byType.get(complaint)?.has(zip)) {
        setZip(zip);
        setType(complaint);
        const name = params.get("neighborhood");
        const borough = dataset.zipMeta.get(zip)?.borough;
        if (name && borough && neighborhoodsByZip[zip]?.includes(name)) setClickedArea({ name, borough });
      }
      setData(dataset);
    });
  }, []);

  useEffect(() => {
    if (!data) return;
    const url = new URL(window.location.href);
    const before = url.href;
    for (const key of ["view", "zip", "complaint", "neighborhood"]) url.searchParams.delete(key);
    if (view === "Compare") {
      comparisonParams(places, type).forEach((value, key) => url.searchParams.append(key, value));
    } else if (zip) {
      url.searchParams.set("zip", zip);
      url.searchParams.set("complaint", type);
      const name = clickedArea?.name ?? representativeNeighborhood[zip];
      if (name) url.searchParams.set("neighborhood", name);
      else url.searchParams.delete("neighborhood");
    }
    if (url.href !== before) window.history.replaceState(window.history.state, "", url);
  }, [data, zip, type, clickedArea, view, places]);

  const zips = useMemo(() => data ? [...data.zipMeta.keys()].sort() : [], [data]);
  const compareMode = view === "Compare";
  const records = data?.byType.get(type);
  const breaks = useMemo(() => {
    if (!records) return [1, 2, 3, 4, 5];
    const vals = [...records.values()].map((r) => r.current).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] ?? 0;
    return [q(0.2), q(0.4), q(0.6), q(0.8), q(0.93)];
  }, [records]);

  const heatColorFor = (count: number) => HEAT_VARS[breaks.filter(threshold => count >= threshold).length]!;

  // map init
  useEffect(() => {
    if (!data || !mapEl.current || mapRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapEl.current,
        style: "https://tiles.openfreemap.org/styles/dark",
        center: [-73.94, 40.7],
        zoom: 10,
        attributionControl: { compact: true },
      });
    } catch {
      setMapUnavailable(true);
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    const layout = window.matchMedia("(min-width: 1024px)");
    const bounds = new maplibregl.LngLatBounds();
    const fitCity = () => {
      if (bounds.isEmpty()) return;
      map.stop();
      map.jumpTo({ padding: { left: 0, right: 0, top: 0, bottom: 0 }, pitch: 0, bearing: 0 });
      map.fitBounds(bounds, { padding: wideMap() ? { top: 40, bottom: 40, left: 380, right: 40 } : 18, duration: 0 });
    };
    cityView.current = fitCity;
    layout.addEventListener("change", fitCity);
    map.on("load", () => {
      map.addSource("neighborhoods", { type: "geojson", data: "/data/nyc-neighborhoods.geojson" });
      map.addLayer({ id: "neighborhood-lookup", type: "fill", source: "neighborhoods", paint: { "fill-opacity": 0 } });
      map.addSource("zips", { type: "geojson", data: data.geo, promoteId: "zipcode" });
      map.addLayer({ id: "zip-fill", type: "fill", source: "zips", paint: { "fill-color": "#333", "fill-opacity": 0.72 } });
      map.addLayer({
        id: "zip-line", type: "line", source: "zips",
        paint: {
          "line-color": ["case", ["boolean", ["feature-state", "selected"], false], "#fff", "rgba(255,255,255,0.18)"],
          "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, ["boolean", ["feature-state", "hover"], false], 1.5, 0.5],
        },
      });

      data.geo.features.forEach((f) => {
        const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
        const rings = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
        rings.forEach((r) => r?.forEach((c) => bounds.extend(c as [number, number])));
      });
      fitCity();
      setMapReady(true);
    });
    const neighborhoodAt = (point: maplibregl.Point) =>
      map.queryRenderedFeatures(point, { layers: ["neighborhood-lookup"] })[0]?.properties;
    let hovered: string | null = null;
    map.on("mousemove", "zip-fill", (e: maplibregl.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.["zipcode"] as string | undefined;
      if (!id) return;
      if (hovered && hovered !== id) map.setFeatureState({ source: "zips", id: hovered }, { hover: false });
      hovered = id;
      map.setFeatureState({ source: "zips", id }, { hover: true });
      map.getCanvas().style.cursor = "pointer";
      const name = neighborhoodAt(e.point)?.["name"];
      setHover({ zip: id, neighborhood: typeof name === "string" ? name : representativeNeighborhood[id], x: e.point.x, y: e.point.y });
    });
    map.on("mouseleave", "zip-fill", () => {
      if (hovered) map.setFeatureState({ source: "zips", id: hovered }, { hover: false });
      hovered = null;
      map.getCanvas().style.cursor = "";
      setHover(null);
    });
    map.on("click", "zip-fill", (e: maplibregl.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.["zipcode"] as string | undefined;
      if (!id) return;
      const area = neighborhoodAt(e.point);
      setClickedArea(area ? { borough: String(area["borough"]), name: String(area["name"]) } : null);
      setZip(id);
    });
    return () => { layout.removeEventListener("change", fitCity); map.remove(); mapRef.current = null; cityView.current = null; };
  }, [data]);

  // recolor
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !records) return;
    const colors = HEAT_VARS.map(cssColor);
    const match: unknown[] = ["match", ["get", "zipcode"]];
    records.forEach((r, z) => match.push(z, r.current));
    match.push(-1);
    // Several quantiles can coincide for rare complaints. MapLibre requires ascending stops.
    const stops = breaks.flatMap((value, i) => value === breaks[i + 1] ? [] : [value, colors[i + 1]]);
    map.setPaintProperty("zip-fill", "fill-color", [
      "case", ["<", match, 0], "rgba(120,130,150,0.12)",
      ["step", match, colors[0], ...stops],
    ] as unknown as maplibregl.ExpressionSpecification);
  }, [mapReady, records, breaks]);

  // selection state
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (prevSel.current) map.setFeatureState({ source: "zips", id: prevSel.current }, { selected: false });
    if (zip) {
      map.setFeatureState({ source: "zips", id: zip }, { selected: true });
      const m = data?.zipMeta.get(zip);
      if (m) map.easeTo({ center: [m.lon, m.lat], zoom: Math.max(map.getZoom(), 11.5), padding: wideMap() ? { left: 360, right: 420, top: 40, bottom: 40 } : { left: 0, right: 0, top: 0, bottom: 0 }, duration: reducedMotion() ? 0 : 800 });
    }
    prevSel.current = zip;
  }, [zip, mapReady, data]);

  useEffect(() => {
    if (zip) {
      forecastHeading.current?.focus({ preventScroll: wideMap() });
    }
  }, [zip, clickedArea]);

  function closeForecast() {
    setZip(null);
    setClickedArea(null);
    setHover(null);
    cityView.current?.();
    zipSelector.current?.focus();
  }

  const selectedNeighborhood = zip ? clickedArea?.name ?? representativeNeighborhood[zip] : undefined;
  const rec = zip ? records?.get(zip) : undefined;

  const ranked = useMemo(() => {
    if (!records) return [];
    return [...records.values()].sort((a, b) => b.current - a.current).slice(0, 3);
  }, [records]);

  const hoverRec = hover ? records?.get(hover.zip) : undefined;

  return (
    <main className="civic-explorer relative w-full bg-background">
      <a href="#complaint-picker" className="civic-skip">Skip to prediction controls</a>

      {!data && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="font-display text-3xl italic text-muted-foreground">Loading the city…</p>
        </div>
      )}

      {/* Left panel */}
      <aside aria-label="Prediction controls" data-compare={compareMode} className="lg:data-[compare=true]:w-[min(42rem,calc(100vw-2rem))] civic-controls glass animate-rise absolute left-4 top-4 max-h-[calc(100dvh-2rem)] flex w-[min(340px,calc(100vw-2rem))] flex-col overflow-y-auto rounded-2xl p-6">
        <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] tracking-tight text-muted-foreground max-[359px]:-mx-2 max-[359px]:text-[10px]">
          <span aria-hidden="true" className="civic-brand-dot bg-ember size-2 shrink-0 rounded-full" />
          <span>CivicGrid · NYC 311 · Data Science Without Data Centers</span>
        </div>
        <h1 className="font-display mt-3 text-4xl leading-[1.05]">
          What will NYC <span className="ember-text italic">complain</span> about in {forecastYear}?
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Choose a complaint type and ZIP code or neighborhood to predict {forecastYear} complaints. You can also select an area on the map.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <ForecastExplainer />
          <AuthorsAndSources />
          <Leaderboard />
          <WhyDoThis />
        </div>

        <div className="mt-4 flex gap-1 rounded-lg bg-secondary p-1" role="group" aria-label="Map view">
          {["Complaints", "Compare"].map((label) => (
            <button key={label} type="button" aria-pressed={view === label} onClick={() => {
              if (label === "Compare" && !places.length) {
                const first = zip ?? "10003";
                const second = first === "11201" ? "10003" : "11201";
                setPlaces([{ zip: first, name: selectedNeighborhood ?? representativeNeighborhood[first] }, { zip: second, name: representativeNeighborhood[second] }]);
              }
              setView(label);
            }}
              className="min-h-10 flex-1 rounded-md px-2 text-sm text-muted-foreground aria-pressed:bg-background aria-pressed:text-primary">{label}</button>
          ))}
        </div>
          <ComplaintPicker data={data} value={type} onChange={setType} />

        {compareMode ? <CompareNeighborhoods heatColorFor={heatColorFor} data={data} type={type} zips={zips} places={places} onChange={setPlaces} /> : <>
        <div className="mt-3">
          <label htmlFor="zip-choice" className="text-xs uppercase tracking-[0.18em] text-muted-foreground">ZIP code or neighborhood</label>
          <div className="mt-2 flex gap-2">
            <ZipPicker triggerRef={zipSelector} zips={zips} value={zip ?? ""} neighborhood={selectedNeighborhood} onChange={(value, name) => {
              const borough = data?.zipMeta.get(value)?.borough;
              setClickedArea(name && borough ? { borough, name } : null);
              setZip(value);
            }} />
            <button type="button" disabled={!zip} onClick={closeForecast}
              className="rounded-lg bg-secondary px-4 text-sm text-primary enabled:hover:bg-accent disabled:text-muted-foreground disabled:opacity-60">Reset</button>
          </div>
        </div>
        <div className="mt-5 border-t border-border pt-4">
          <h2 className="hidden text-xs uppercase tracking-[0.18em] text-muted-foreground lg:block">Top 3 hotspots</h2>
          <button type="button" aria-expanded={showHotspots} aria-controls="hotspots"
            className="min-h-11 text-sm text-primary lg:hidden" onClick={() => setShowHotspots(!showHotspots)}>
            {showHotspots ? "Hide hotspots" : "Show top 3 hotspots"}
          </button>
          <ol id="hotspots" className={cn("mt-2 space-y-1 lg:block", !showHotspots && "hidden")}>
            {ranked.map((r, i) => {
              const neighborhood = representativeNeighborhood[r.zipcode];
              const label = [r.zipcode, neighborhood].filter(Boolean).join(" · ");
              return (
                <li key={r.zipcode}>
                  <button aria-label={`ZIP ${label}, ${fmt(r.current)} complaints in ${historyEndYear}`} onClick={() => { setClickedArea(null); setZip(r.zipcode); }} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-md px-1 py-2 text-left text-sm hover:bg-accent">
                    <span className="w-3 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-mono">{r.zipcode}</span>
                      {neighborhood && <span className="mt-0.5 block break-words text-xs leading-snug text-muted-foreground">{neighborhood}</span>}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-xs text-primary">{fmt(r.current)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        </>}
      </aside>

      <section hidden={compareMode} className="civic-map" aria-label="NYC complaint map">
        <div ref={mapEl} className="h-full w-full" />
        {mapUnavailable && <p className="absolute inset-0 grid place-items-center p-6 text-center">Map unavailable. Use the ZIP selector to explore predictions.</p>}
        {!mapUnavailable && (
          <div role="img" aria-label={`${historyEndYear} complaint counts by ZIP, from fewer to more`}
            className="glass pointer-events-none absolute bottom-6 left-1/2 w-36 -translate-x-1/2 rounded-xl px-3 py-2 lg:ml-[170px]">
            <div className="flex justify-between font-mono text-xs"><span>Fewer</span><span>More</span></div>
            <div className="mt-1 flex h-2 overflow-hidden rounded-full">
              {HEAT_VARS.map((v) => <div key={v} className="flex-1" style={{ background: `var(${v})` }} />)}
            </div>
          </div>
        )}
      {/* Hover tooltip */}
      {hover && (
        <div className="glass pointer-events-none absolute z-10 rounded-lg px-3 py-2 text-xs" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <div className="font-mono font-medium">{[hover.zip, hover.neighborhood].filter(Boolean).join(" · ")}</div>
          <div className="text-muted-foreground">{hoverRec ? `${fmt(hoverRec.current)} complaints in ${historyEndYear}` : "No data"}</div>
        </div>
      )}

      </section>

      {/* Right panel */}
      {zip && !compareMode && (
        <aside aria-labelledby="forecast-heading" key={zip + type} className="civic-detail glass animate-rise absolute right-4 top-4 w-[min(380px,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl p-6">
          <header>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">{["ZIP code", clickedArea?.borough ?? data?.zipMeta.get(zip)?.borough].filter(Boolean).join(" · ")}</p>
                <h2 id="forecast-heading" ref={forecastHeading} tabIndex={-1} className="mt-1 font-display text-5xl" aria-label={`${forecastYear} ${prettyType(type)} prediction for ZIP ${zip}`}>{zip}</h2>
              </div>
              <button onClick={closeForecast} aria-label="Close prediction" className="size-11 shrink-0 rounded-full text-xl text-muted-foreground hover:text-foreground">×</button>
            </div>
            {selectedNeighborhood && <p className="mt-2 break-words text-base leading-snug">{selectedNeighborhood}</p>}
            <p className="mt-3 break-words text-sm leading-relaxed text-primary">{prettyType(type)}</p>
            {rec && <ShareForecastLink key={selectedNeighborhood} zip={zip} type={type} neighborhood={selectedNeighborhood} />}
          </header>

          {!rec ? (
            <p className="mt-6 text-sm text-muted-foreground">No records for this complaint type here. Choose another ZIP or complaint type.</p>
          ) : (
            <ForecastPanel rec={rec} heatColor={heatColorFor(rec.current)} />
          )}
        </aside>
      )}

    </main>
  );
}

const confettiColors = ["#ffc85c", "#ff855c", "#79dec8", "#fff0be", "#c7b5ff"];
const confettiPieces = Array.from({ length: 30 }, (_, i) => {
  const angle = Math.PI * (0.09 + 0.82 * i / 29);
  const distance = 90 + (i * 31) % 80;
  const x = Math.cos(angle) * distance;
  const y = -Math.sin(angle) * distance;
  return {
    "--peak-x": `${x * 0.72}px`,
    "--peak-y": `${y}px`,
    "--end-x": `${x}px`,
    "--end-y": `${y + 85}px`,
    "--spin": `${(i % 2 ? -1 : 1) * (150 + i * 8)}deg`,
    backgroundColor: confettiColors[i % confettiColors.length],
    borderRadius: i % 3 ? "1px" : "50%",
    animationDelay: `${(i % 5) * 16}ms`,
  } as CSSProperties;
});

function ForecastPanel({ rec, heatColor }: { rec: ZipRecord; heatColor: string }) {
  const [results, setResults] = useState<Forecast[] | null>(null);
  const [status, setStatus] = useState("Checking for a shared prediction…");
  const [predicting, setPredicting] = useState(false);
  const [saving, setSaving] = useState(false);
  const phase = predicting ? "predicting" : saving ? "saving" : "idle";
  const fillMask = useRef<HTMLSpanElement>(null);
  const [retry, setRetry] = useState(false);
  const [burst, setBurst] = useState(0);
  const localRun = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    readForecast(rec.zipcode, rec.typeId, controller.signal).then(saved => {
      if (controller.signal.aborted || localRun.current) return;
      setResults(saved);
      setStatus(saved ? "Showing a previously shared prediction" : "Run the models to share the first prediction here.");
    }).catch(() => {
      if (!controller.signal.aborted && !localRun.current) setStatus("Shared results are unavailable. You can still run a prediction.");
    });
    return () => controller.abort();
  }, [rec]);

  const contributor = useRef<string | null>(null);

  async function save(values: Forecast[]) {
    setSaving(true);
    setRetry(false);
    setStatus("Sharing your prediction…");
    try {
      await shareForecast(rec.zipcode, rec.typeId, values);
      if (contributor.current) {
        try {
          const earned = await creditPrediction(contributor.current, rec.zipcode + "_" + rec.typeId, values);
          setStatus(earned ? "You earned 1 point." : "Already counted toward your points.");
        } catch {
          setRetry(true);
          setStatus("Prediction shared. Your point could not be confirmed.");
        }
      } else setStatus("");
    } catch {
      setRetry(true);
      setStatus("Sharing failed. Your local estimates are shown below.");
    } finally {
      setSaving(false);
    }
  }

  async function run() {
    localRun.current = true;
    setPredicting(true);
    const mask = reducedMotion() ? null : fillMask.current;
    const sweep = mask?.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(.12)" }],
      { duration: 1250, easing: "ease-out", fill: "forwards" });
    setRetry(false);
    setStatus("Running three models on your device…");
    try {
      const accountAtStart = accounts().then(async ({ auth }) => {
        await auth.authStateReady();
        return auth.currentUser?.uid ?? null;
      }).catch(() => null);
      const values = await predictRecord(rec);
      setResults(values);
      contributor.current = await accountAtStart;
      void save(values);
      if (sweep && mask) {
        await sweep.finished;
        const finish = mask.animate([{ transform: "scaleX(.12)" }, { transform: "scaleX(0)" }],
          { duration: 200, easing: "ease-out" });
        await finish.finished;
      }
      setBurst(count => count + 1);
    } catch {
      setStatus("The models could not finish. Try running the prediction again.");
    } finally {
      sweep?.cancel();
      setPredicting(false);
    }
  }

  return (
    <>
      <HistoryChart rec={rec} heatColor={heatColor} forecast={results && results.reduce((sum, row) => sum + row.value, 0) / results.length} />
      <p className="mt-2 text-xs text-muted-foreground">{historyCoverageNote}</p>
      <div className="relative mt-6">
        <button onClick={run} disabled={phase !== "idle"} data-phase={phase} className="forecast-action forecast-gradient w-full rounded-xl py-3 font-semibold disabled:cursor-wait">
          <span ref={fillMask} aria-hidden="true" className="forecast-loading-mask" />
          <span className="forecast-button-label relative inline-block py-0.5 text-white">{phase === "predicting" ? "Predicting…" : phase === "saving" ? "Saving…" : results ? `${forecastYear} Prediction Complete!` : `Click to Predict ${forecastYear}`}</span>
        </button>
        {burst > 0 && (
          <span key={burst} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
            {confettiPieces.map((style, i) => <i key={i} className="forecast-confetti" style={style} />)}
          </span>
        )}
      </div>
      <p role="status" className="mt-2 text-center text-xs text-primary empty:mt-0">{status}</p>
      {retry && results && <button className="mt-2 w-full text-sm underline" onClick={() => save(results)}>Retry sharing</button>}
      {results && <Results results={results} rec={rec} />}
    </>
  );
}

function Results({ results, rec }: { results: Forecast[]; rec: ZipRecord }) {
  const current = rec.current;
  const avg = results.reduce((s, r) => s + r.value, 0) / results.length;
  const delta = current > 0 ? ((avg - current) / current) * 100 : 0;
  const totalMs = results.reduce((s, r) => s + (r.ms ?? 0), 0);
  return (
    <div className="animate-rise mt-6 border-t border-border pt-5">
      <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{forecastYear} prediction · average of 3 models</div>
      <div className="mt-1 flex items-baseline gap-3">
        <span className="font-display text-5xl">{formatEstimate(avg)}</span>
        <span className={cn("font-mono text-sm", delta >= 0 ? "text-rise" : "text-fall")}>
          {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
        </span>
      </div>
      <h3 className="mt-5 text-sm font-semibold">Model explainability</h3>
      <ul className="mt-2 space-y-2">
        {results.map((r) => {
          const m = MODELS.find((x) => x.id === r.id)!;
          return (
            <li key={r.id} className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2.5 text-sm">
              <div>
                <ModelExplainability model={m} rec={rec} value={r.value} />
                <div>{m.label}</div>
                <div className="font-mono text-[10px] text-muted-foreground">{modelCard.validation_year} test MAE · {fmt(m.mae)}</div>
              </div>
              <div className="text-right">
                <div className="font-mono">{formatEstimate(r.value)}</div>
                {r.ms != null && <div className="font-mono text-[10px] text-muted-foreground">{r.ms.toFixed(1)} ms</div>}
              </div>
            </li>
          );
        })}
      </ul>
      {results[0]?.ms != null && <p className="mt-3 text-[11px] text-muted-foreground">Computed locally in {totalMs.toFixed(1)} ms.</p>}
    </div>
  );
}
