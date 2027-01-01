import { useEffect, useMemo, useState } from "react";
import trees from "../../../public/models/2027-v1/first-trees.json";
import { featureVector, prettyType, type ZipRecord } from "@/lib/civic/data";
import type { ModelId } from "@/lib/civic/models";
import { historyEndYear, historyMiddleYear, historyStartYear } from "@/lib/civic/release";

const featureNames = [
  `${historyEndYear} count`,
  `${historyMiddleYear} count`,
  `${historyStartYear} count`,
  `${historyMiddleYear}–${historyEndYear} change`,
  `${historyStartYear}–${historyMiddleYear} change`,
  "Three-year mean",
];

function featureName(index: number) {
  return featureNames[index] ?? (index < 22 ? `Complaint pattern coordinate ${index - 5}` : `ZIP pattern coordinate ${index - 21}`);
}

function trace(id: ModelId, rec: ZipRecord) {
  const tree = trees[id];
  const input = featureVector(rec);
  const steps = [];
  let node = 0;
  while (tree.nodes[node]) {
    const [feature, threshold, yes, no] = tree.nodes[node]!;
    const value = input[feature!]!;
    const matched = tree.inclusive ? value <= threshold! : value < threshold!;
    steps.push({ feature: feature!, value, threshold: threshold!, matched });
    node = (matched ? yes : no)!;
  }
  return { steps, leaf: node, operator: tree.inclusive ? "≤" : "<" };
}

function numberText(value: number) {
  if (value && Math.abs(value) < 0.0001) return value.toExponential(2);
  return value.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

export function TreeWalkthrough({ id, rec }: { id: ModelId; rec: ZipRecord }) {
  const path = useMemo(() => trace(id, rec), [id, rec]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const step = path.steps[index];
  useEffect(() => {
    if (!playing || !step) return;
    const timer = window.setTimeout(() => setIndex(i => i + 1), 3200);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  function go(to: number) {
    setPlaying(false);
    setIndex(to);
  }

  return (
    <figure aria-label="First tree walkthrough" className="space-y-3 rounded-xl border border-border bg-secondary/70 p-3">
      <figcaption>
        <strong>Follow the first tree</strong>
        <span className="block text-xs text-muted-foreground">ZIP {rec.zipcode} · {prettyType(rec.type)}</span>
      </figcaption>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: path.steps.length + 1 }, (_, i) =>
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-primary" : "bg-border"}`} />)}
      </div>
      <div aria-live={playing && step ? "off" : "polite"} aria-atomic="true">
        <p className="text-xs text-muted-foreground">{step ? `Decision ${index + 1} of ${path.steps.length}` : "Leaf reached"}</p>
        {step ? <>
          <p className="mt-1 font-semibold">{featureName(step.feature)} {path.operator} {numberText(step.threshold)}?</p>
          <svg aria-hidden="true" viewBox="0 0 240 66" className="h-16 w-full">
            <g fill="none" stroke="var(--muted-foreground)" strokeWidth="2">
              <path d="M120 8 L54 42 M120 8 L186 42" />
              <path key={index} className="tree-route" pathLength="1" stroke="var(--primary)" strokeWidth="4"
                d={step.matched ? "M120 8 L54 42" : "M120 8 L186 42"} />
            </g>
            <circle cx="120" cy="8" r="5" fill="var(--foreground)" />
            {[true, false].map((branch, i) => <g key={i}>
              <circle cx={i ? 186 : 54} cy="42" r={step.matched === branch ? 6 : 3} fill={step.matched === branch ? "var(--primary)" : "var(--muted-foreground)"} />
              <text x={i ? 186 : 54} y="62" textAnchor="middle" fontSize="12" fill="var(--foreground)">{branch ? "Yes" : "No"}</text>
            </g>)}
          </svg>
          <p className="text-sm">This ZIP’s value is <strong>{numberText(step.value)}</strong>. Follow the <strong>{step.matched ? "Yes" : "No"}</strong> branch.</p>
          {step.feature >= 6 && <p className="mt-1 text-xs text-muted-foreground">This coordinate summarizes historical complaint patterns.</p>}
        </> : <p className="mt-1">After {path.steps.length} decisions, this ZIP reaches leaf {path.leaf}. Its stored value contributes to the model’s estimate of year-to-year change.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button className="tree-control" disabled={index === 0} onClick={() => go(index - 1)}>Back</button>
        <button className="tree-control" onClick={() => {
          if (!step) { setIndex(0); setPlaying(true); }
          else setPlaying(!playing);
        }}>{!step ? "Replay" : playing ? "Pause" : "Play"}</button>
        <button className="tree-control" disabled={!step} onClick={() => go(index + 1)}>Next</button>
      </div>
    </figure>
  );
}
