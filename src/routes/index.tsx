import { createFileRoute } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { forecastYear, historyRange, modelCard } from "@/lib/civic/release";

const home = "https://civicgrid-e8b69.web.app/";
const title = `${forecastYear} NYC 311 Complaint Predictions by ZIP Code and Neighborhood | CivicGrid NYC`;
const description = `Explore NYC 311 complaint history from ${historyRange} and predict ${forecastYear} requests by ZIP code or neighborhood. Compare estimates from three models running on your device.`;
const previewImage = "https://civicgrid-e8b69.web.app/civicgrid-share-skyline.png";
const previewAlt = "CivicGrid NYC skyline made of colorful prediction bars";

const CivicExplorer = lazy(() => import("@/components/civic/CivicExplorer"));

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "canonical", href: home }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify({
      "@context": "https://schema.org", "@type": "WebSite", name: "CivicGrid NYC", url: home,
      description, inLanguage: "en-US",
    }) }],
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: `CivicGrid NYC — Predict ${forecastYear} 311 complaints` },
      { property: "og:description", content: description },
      { property: "og:url", content: home },
      { property: "og:site_name", content: "CivicGrid NYC" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: previewImage },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "512" },
      { property: "og:image:height", content: "512" },
      { property: "og:image:alt", content: previewAlt },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:image", content: previewImage },
      { name: "twitter:image:alt", content: previewAlt },
    ],
  }),
  component: Index,
});

function Index() {
  const fallback = (
    <main className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-xl py-8">
        <p className="text-sm text-muted-foreground">CivicGrid · NYC 311 · Data Science Without Data Centers</p>
        <h1 className="mt-3 font-display text-4xl">What will NYC complain about in {forecastYear}?</h1>
        <p className="mt-4">Explore NYC 311 complaints from {historyRange} and estimate {forecastYear} requests by ZIP code or neighborhood. Choose from {modelCard.category_count} complaint types, including heat and hot water, blocked driveways, and residential noise.</p>
        <p className="mt-4">The interactive map runs three predictive models in your browser. <a className="text-primary underline" href="/methodology/">Read about the data, models, and prediction accuracy</a>.</p>
        <noscript><p className="mt-4">Enable JavaScript to use the map and run a prediction.</p></noscript>
      </div>
    </main>
  );
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <CivicExplorer />
      </Suspense>
    </ClientOnly>
  );
}
