import type { ComplaintHistory } from "@/lib/civic/data";
import { forecastYear, historyEndYear, historyMiddleYear, historyStartYear } from "@/lib/civic/release";
import { cn } from "@/lib/utils";

export function formatEstimate(value: number) {
  if (value >= 1 || value === 0) return Math.round(value).toLocaleString("en-US");
  if (value < 0.01) return "<0.01";
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function HistoryChart({ rec, forecast, heatColor, scaleMax, title = "Complaints per year" }: { rec: ComplaintHistory; forecast?: number | null; heatColor: string; scaleMax?: number; title?: string }) {
  const bars = [
    { y: historyStartYear, v: rec.lag2 },
    { y: historyMiddleYear, v: rec.lag1 },
    { y: historyEndYear, v: rec.current },
    ...(forecast === undefined ? [] : [{ y: forecastYear, v: forecast, f: true }]),
  ];
  const max = scaleMax ?? Math.max(...bars.map((b) => b.v ?? 0), 1);
  return (
    <div className="mt-6">
      <h3 className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{title}</h3>
      <dl className="sr-only">{bars.map(b => <div key={b.y}><dt>{b.y} {b.f ? "prediction" : "recorded complaints"}</dt><dd>{b.v == null ? "Awaiting prediction" : formatEstimate(b.v)}</dd></div>)}</dl>
      <div aria-hidden="true" className="mt-3 flex h-44 items-end gap-2">
        {bars.map((b) => (
          <div key={b.y} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <span className="font-mono text-lg font-semibold leading-tight tabular-nums text-foreground">{b.v == null ? "?" : formatEstimate(b.v)}</span>
            <div className="flex w-full flex-1 items-end"><div
              className={cn("w-full rounded-md transition-all duration-700", b.v === 0 && "hidden", b.f ? (b.v == null ? "border border-dashed border-border" : "forecast-gradient") : "border border-foreground/30")}
              style={{ backgroundColor: b.f ? undefined : `var(${heatColor})`, height: `${b.v == null ? 30 : (b.v / max) * 100}%` }}
            /></div>
            <span className={cn("font-mono text-sm font-medium", b.f ? "text-primary" : "text-muted-foreground")}>{b.y}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
