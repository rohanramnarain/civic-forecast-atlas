import { useState } from "react";
import { Share2 } from "lucide-react";
import { prettyType } from "@/lib/civic/data";
import { forecastYear } from "@/lib/civic/release";

export function ShareForecastLink({ zip, type, neighborhood }: { zip: string; type: string; neighborhood: string | undefined }) {
  const params = new URLSearchParams({ zip, complaint: type });
  if (neighborhood) params.set("neighborhood", neighborhood);
  return <ShareLink kind="prediction" params={params} title={`${neighborhood ? neighborhood + " · " : ""}${zip} · ${prettyType(type)} prediction for ${forecastYear}`} />;
}

export function ShareLink({ kind, params, title }: { kind: "comparison" | "prediction"; params: URLSearchParams; title: string }) {
  const [status, setStatus] = useState("");
  const [manualUrl, setManualUrl] = useState("");

  async function share() {
    const url = new URL("/", window.location.origin);
    url.search = params.toString();
    setStatus("");
    setManualUrl("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "CivicGrid NYC", text: title, url: url.href });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      setStatus(kind === "prediction" ? "Prediction link copied." : "Comparison link copied.");
    } catch {
      setManualUrl(url.href);
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 rounded text-sm text-primary hover:underline">
        <Share2 size={15} aria-hidden="true" /> Share this {kind}
      </button>
      <p role="status" className="text-xs text-muted-foreground">{status}</p>
      {manualUrl && <label className="block text-xs">Copy {kind} link
        <input readOnly value={manualUrl} onFocus={event => event.target.select()} className="mt-1 block w-full rounded bg-secondary p-2 text-sm" />
      </label>}
    </div>
  );
}
