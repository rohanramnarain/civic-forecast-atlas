import { ModelEvaluation } from "./ModelEvaluation";
import type { ReactNode } from "react";
import errors from "@/lib/civic/validation-errors.json";
import { forecastYear, historyCoverageNote, historyEndYear, modelCard as evaluation } from "@/lib/civic/release";
import { Cpu, Database, Info, Library, Lightbulb, Linkedin, type LucideIcon } from "lucide-react";
import { Popover, PopoverCloseButton, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function InfoHeader({ title, label }: { title: string; label: string }) {
  return (
    <header className="sticky -top-5 z-10 flex items-start justify-between gap-3 bg-popover py-1">
      <h2 className="font-display text-2xl">{title}</h2>
      <PopoverCloseButton label={`Close ${label}`} />
    </header>
  );
}

export function ForecastExplainer() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex w-fit items-center gap-2 rounded text-sm text-primary hover:underline">
          <Info size={15} aria-hidden="true" /> How predictions work
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} aria-label="How predictions work"
        className="max-h-[75dvh] w-[min(24rem,calc(100vw-24px))] overflow-y-auto rounded-xl p-5 text-sm">
        <InfoHeader title="A prediction on your device" label="how predictions work" />
        <p className="mt-2 text-muted-foreground">All {evaluation.category_count} complaint types use three models trained on NYC 311 counts by ZIP. Choose a ZIP with recorded activity to estimate its {forecastYear} count.</p>
        <ol className="mt-4 space-y-1">
          {[
            { Icon: Cpu, title: "Run the models locally", text: "WebAssembly runs each model on your device’s CPU. The three estimates are averaged. Each run uses local memory and electricity and needs no cloud GPU or remote inference server." },
            { Icon: Database, title: "Share the estimates", text: "Your browser shares the three estimates for the ZIP and complaint type you chose. The next visitor who selects that combination can see the saved prediction right away." },
          ].map(({ Icon, title, text }, index) => (
            <li key={title}>
              <details name="how-forecasts-work">
                <summary className="cursor-pointer rounded py-2 font-semibold text-primary hover:underline">
                  <span className="forecast-step mx-2 inline-flex size-8 items-center justify-center rounded-lg bg-secondary align-middle" style={{ animationDelay: index * 0.7 + "s" }}>
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  {title}
                </summary>
                <p className="pb-2 text-muted-foreground">{text}</p>
              </details>
            </li>
          ))}
        </ol>
        <section className="mt-5 space-y-3 border-t border-border pt-4">
          <details name="how-forecasts-work">
            <summary className="cursor-pointer rounded py-3 font-semibold text-primary hover:underline">Reading the prediction</summary>
            <p>The {forecastYear} bar shows the average of three model estimates for your ZIP and complaint type. The earlier bars show recorded requests.</p>
          </details>
          <details name="how-forecasts-work">
            <summary className="cursor-pointer rounded py-3 font-semibold text-primary hover:underline">How accurate were the models?</summary>
            <div className="space-y-3">
              <p>Across {evaluation.validation_rows.toLocaleString("en-US")} ZIP and complaint type pairs, the three-model prediction came within five complaints of the recorded {evaluation.validation_year} count <strong>{errors.ensemble.within_five_pct.toFixed(1)}% of the time</strong>. The models used only earlier years for this test.</p>
              <table className="w-full text-left text-sm tabular-nums">
                <caption className="pb-2 text-left font-semibold">How close were the predictions?</caption>
                <thead className="text-xs text-muted-foreground"><tr>
                  <th scope="col">Measure</th><th scope="col" className="text-right">Three-model average</th><th scope="col" className="pl-2 text-right">Repeat prior year</th>
                </tr></thead>
                <tbody>{[
                  ["Within 5 complaints", errors.ensemble.within_five_pct.toFixed(1) + "%", errors.prior_year.within_five_pct.toFixed(1) + "%"],
                  ["Median error", errors.ensemble.median_absolute_error.toFixed(1), errors.prior_year.median_absolute_error.toFixed(1)],
                  ["Average error", evaluation.ensemble_mae.toFixed(2), evaluation.carry_forward_mae.toFixed(2)],
                  ["90th percentile error", errors.ensemble.p90_absolute_error.toFixed(1), errors.prior_year.p90_absolute_error.toFixed(1)],
                ].map(([label, ensemble, prior]) => <tr key={label} className="border-t border-border">
                  <th scope="row" className="py-2 font-normal">{label}</th><td className="text-right">{ensemble}</td><td className="text-right">{prior}</td>
                </tr>)}</tbody>
              </table>
              <p className="text-muted-foreground">Error is the number of complaints between a prediction and the observed count. Half the model predictions missed by about {errors.ensemble.median_absolute_error.toFixed(1)} complaints or fewer. The largest 10% of misses were about {errors.ensemble.p90_absolute_error.toFixed(1)} complaints or more.</p>
              <p className="text-muted-foreground">The test covered {evaluation.validation_categories} of {evaluation.category_count} complaint types. {historyCoverageNote} Accuracy can vary by ZIP and complaint type.</p>
              <ModelEvaluation />
            </div>
          </details>
        </section>
      </PopoverContent>
    </Popover>
  );
}

function InfoPopover({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex items-center gap-2 rounded text-sm text-primary hover:underline">
          <Icon size={15} aria-hidden="true" /> {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} aria-label={label}
        className="max-h-[75dvh] w-[min(22rem,calc(100vw-24px))] space-y-3 overflow-y-auto rounded-xl p-5 text-sm">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function WhyDoThis() {
  return (
    <InfoPopover label="Why Do This" icon={Lightbulb}>
      <InfoHeader title="Why Do This" label="Why Do This" />
      <p>How many heat complaints might East Village residents report in {forecastYear}? Answering one question like that is a small job. Your browser can run all three CivicGrid models on the CPU already in your phone or computer. That saves us from provisioning GPUs or running a prediction service in a cloud data center.</p>
      <h3 className="font-semibold">Build a citywide prediction together</h3>
      <p className="text-muted-foreground">Pick a ZIP and a complaint type, then run a prediction. Your browser shares the estimates so the next visitor can see them. Our goal is for the NYC data community to cover every ZIP and complaint type with enough NYC Open Data history to predict, one small batch at a time.</p>
      <p className="text-muted-foreground">We hope other data enthusiasts try this with their own AI and machine learning projects. When a model fits on the devices people already use, local predictions can reduce the demand for cloud computing.</p>
    </InfoPopover>
  );
}

export function AuthorsAndSources() {
  return (
    <InfoPopover label="Authors and Sources" icon={Library}>
      <InfoHeader title="Authors and Sources" label="Authors and Sources" />
      <details name="authors-and-sources">
        <summary className="cursor-pointer rounded py-3 font-semibold text-primary hover:underline">Authors</summary>
        <dl className="mt-2 space-y-3">
          {[
            ["Rohan Ramnarain", "M.S. in Data Analysis and Visualization, CUNY Graduate Center", "https://www.linkedin.com/in/rohan-ramnarain-m-s-53764127a/"],
            ["Marilyn Echeverria", "B.S. in Applied Mathematics, Queens College", "https://www.linkedin.com/in/marilyn-echeverria/"],
            ["Matthew Bologna", "Current B.S. student in Computer Science, Baruch College", "https://www.linkedin.com/in/matthew-bologna-540564271/"],
          ].map(([name, degree, profile]) => (
            <div key={name}>
              <dt className="text-sm font-medium">
                <a href={profile} target="_blank" rel="noopener noreferrer"
                  aria-label={`${name} on LinkedIn (opens in a new tab)`}
                  className="inline-flex min-h-8 items-center gap-2 rounded hover:text-primary hover:underline">
                  {name}<Linkedin size={15} aria-hidden="true" className="text-[#0A66C2]" />
                </a>
              </dt>
              <dd className="text-xs text-muted-foreground">{degree}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details name="authors-and-sources" className="border-t border-border">
        <summary className="cursor-pointer rounded py-3 font-semibold text-primary hover:underline">Sources</summary>
        <p>The models use NYC 311 service requests recorded from {evaluation.source_years[0]} through {historyEndYear}. We group them by year opened, incident ZIP and complaint type. The city calls the complaint type “Problem” in its data table.</p>
        <p className="mt-2">{historyCoverageNote} The dataset contains only part of the final day for both the historical bars and the backtest.</p>
        <div className="mt-3 flex flex-col items-start gap-2">
          <a href="/methodology/" className="text-primary underline">Prediction methodology and accuracy</a>
          <a href="https://github.com/rohanramnarain/civic-forecast-atlas" className="text-primary underline">Source code on GitHub</a>
          <a href={evaluation.source} className="text-primary underline">Dataset and field definitions on NYC Open Data</a>
          <a href="https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9/data_preview" className="text-primary underline">Browse the service request records</a>
        </div>
      </details>
    </InfoPopover>
  );
}
