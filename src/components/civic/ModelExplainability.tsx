import { TreeWalkthrough } from "./TreeWalkthrough";
import { GitBranch } from "lucide-react";
import { Popover, PopoverCloseButton, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { ZipRecord } from "@/lib/civic/data";
import type { MODELS, ModelId } from "@/lib/civic/models";
import { forecastYear } from "@/lib/civic/release";

const explanations = {
  xgboost: {
    title: "A prediction in 75 revisions",
    analogy: "Think of an editor making several passes over a draft. Each pass keeps what works and adjusts what the earlier passes missed.",
    mechanism: "During training, XGBoost built 75 shallow trees in sequence. Each learned a small correction to the estimated year-to-year change. Your browser follows one path through each tree and adds those corrections.",
    caption: "Each tree adds a correction to the running estimate.",
  },
  random_forest: {
    title: "Forty independent estimates",
    analogy: "Imagine asking 40 analysts for an estimate. Each studied a different sample of past complaints. Their average gives any one analyst less influence.",
    mechanism: "Each tree trained on a resampled set of ZIP and complaint histories, with a different choice of features available at each split. Your browser runs the same inputs through all 40 trees and averages their estimates of change.",
    caption: "Independent trees feed one average. Three of the 40 are illustrated.",
  },
  lightgbm: {
    title: "Split where it helps most",
    analogy: "Picture a planner dividing a city into groups with similar complaint patterns. The next division goes where a more specific group would improve the estimate most.",
    mechanism: "During training, LightGBM grew each tree one split at a time, choosing the leaf with the largest gain. A tree could grow up to 23 leaves. Your browser adds the contributions from 85 such trees.",
    caption: "One leaf splits again while its neighboring leaf stays as it is.",
  },
} satisfies Record<ModelId, { title: string; analogy: string; mechanism: string; caption: string }>;

function TreeDiagram({ id }: { id: ModelId }) {
  const dots = (points: number[][]) => points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={5} fill="var(--heat-2)" />);
  return (
    <figure className="rounded-xl border border-border bg-secondary/70 px-4 py-3">
      <svg aria-hidden="true" viewBox="0 0 264 76" className="mx-auto h-20 w-full max-w-xs">
        <g fill="none" stroke="var(--muted-foreground)" strokeWidth="2" strokeLinejoin="round">
          {id === "xgboost" ? <>
            {[34, 112, 190].map(x => <g key={x}>
              <path d={`M${x-13} 53 L${x} 29 L${x+13} 53`} />
              {dots([[x,29],[x-13,53],[x+13,53]])}
              <path stroke="var(--primary)" d={`M${x+19} 34 h26 m-6 -5 6 5 -6 5`} />
            </g>)}
            <circle cx="250" cy="34" r="7" fill="var(--primary)" />
          </> : id === "random_forest" ? <>
            {[48,132,216].map(x => <g key={x}>
              <path d={`M${x-10} 25 L${x} 10 L${x+10} 25 M${x} 31 L132 61`} />
              {dots([[x,10],[x-10,25],[x+10,25]])}
            </g>)}
            <circle cx="132" cy="61" r="8" fill="var(--primary)" />
          </> : <>
            <path d="M72 39 L124 12 L176 39" />
            <path stroke="var(--primary)" strokeWidth="3" d="M176 39 L152 66 M176 39 L201 66" />
            {dots([[124,12],[72,39],[176,39]])}
            <circle cx="152" cy="66" r="5" fill="var(--primary)" />
            <circle cx="201" cy="66" r="5" fill="var(--primary)" />
          </>}
        </g>
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">{explanations[id].caption}</figcaption>
    </figure>
  );
}

export function ModelExplainability({ model, rec, value }: {
  model: (typeof MODELS)[number]; rec: ZipRecord; value: number;
}) {
  const info = explanations[model.id];
  const format = (v: number) => Math.round(v).toLocaleString("en-US");
  return (
    <Popover>
      <TooltipProvider delayDuration={250}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button type="button" aria-label={`Explain ${model.label}`}
                className="mb-1 inline-flex min-h-8 items-center gap-1.5 rounded text-xs font-medium text-primary hover:underline">
                <GitBranch size={14} aria-hidden="true" /> How it works
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top">Explore {model.label}’s prediction</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent side="top" align="start" sideOffset={8} collisionPadding={12}
        aria-label={`${model.label} model explainability`}
        className="max-h-[min(80dvh,var(--radix-popover-content-available-height))] w-[min(24rem,calc(100vw-24px))] space-y-3 overflow-y-auto rounded-xl p-5 text-sm">
        <header className="sticky -top-5 z-10 flex items-start justify-between gap-3 bg-popover py-1">
          <div>
            <p className="text-xs font-medium text-primary">{model.label}</p>
            <h3 className="mt-1 font-display text-2xl">{info.title}</h3>
          </div>
          <PopoverCloseButton label={`Close ${model.label} explanation`} />
        </header>
        <p>{info.analogy}</p>
        <TreeWalkthrough key={rec.zipcode + rec.type + model.id} id={model.id} rec={rec} />
        <section className="space-y-2 border-t border-border pt-3">
          <h4 className="font-semibold">How the trees work together</h4>
          <TreeDiagram id={model.id} />
          <p className="text-muted-foreground">{info.mechanism}</p>
          <p className="mt-2 text-muted-foreground">Across all trees, the model estimates change on a logarithmic scale and converts it back to a count. Its {forecastYear} estimate here is <strong className="text-foreground">{format(value)} complaints</strong>.</p>
        </section>
      </PopoverContent>
    </Popover>
  );
}
