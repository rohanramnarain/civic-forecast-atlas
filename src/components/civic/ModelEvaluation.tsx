import { ArrowUpRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MODELS } from "@/lib/civic/models";
import { modelCard as card } from "@/lib/civic/release";

const comparisons = [
  { name: "Three-model average", error: card.ensemble_mae },
  { name: "Repeat the prior year", error: card.carry_forward_mae },
  ...MODELS.map(model => ({ name: model.label, error: model.mae })),
];

export function ModelEvaluation() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className="flex min-h-11 items-center gap-2 rounded-lg bg-secondary px-3 font-medium text-primary hover:bg-accent">
          View the full model evaluation <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-xl gap-5 overflow-y-auto rounded-2xl p-5 sm:p-7 motion-reduce:animate-none [&>button:last-child]:size-10 [&>button:last-child]:grid [&>button:last-child]:place-items-center">
        <header className="pr-9">
          <p className="mb-2 text-xs uppercase tracking-widest text-primary">{card.validation_year} backtest</p>
          <DialogTitle className="font-display text-3xl font-normal">Model evaluation</DialogTitle>
          <DialogDescription className="mt-2">
            We compared predictions with recorded counts for {card.validation_rows.toLocaleString("en-US")} ZIP and complaint pairs across {card.validation_categories} categories.
          </DialogDescription>
        </header>
        <section>
          <h3 className="font-semibold">Average error in complaints</h3>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">Each error is the distance between a prediction and the recorded count. Lower is better.</p>
          <dl className="divide-y divide-border rounded-xl bg-secondary px-4">
            {comparisons.map(({ name, error }) => (
              <div key={name} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                <dt>{name}</dt><dd className="font-mono tabular-nums">{error.toFixed(2)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h3 className="mb-2 font-semibold">Results by complaint group</h3>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Mean absolute error in complaints per ZIP and type</caption>
            <thead className="text-xs text-muted-foreground"><tr>
              <th scope="col" className="pb-2">Group</th><th scope="col" className="pb-2 text-right">Three-model average</th><th scope="col" className="pb-2 pl-2 text-right">Prior year</th>
            </tr></thead>
            <tbody>{Object.entries(card.cohorts).map(([group, stats]) => (
              <tr key={group} className="border-t border-border">
                <th scope="row" className="py-2 pr-2 font-normal">{group === "original" ? "Original types" : "Added types"}</th>
                <td className="text-right font-mono">{stats.ensemble_mae.toFixed(2)}</td>
                <td className="text-right font-mono">{stats.carry_forward_mae.toFixed(2)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          The backtest used {new Intl.ListFormat("en-US").format(card.validation_training_targets.map(String))} counts as training targets. {card.category_count > card.validation_categories && `${card.category_count - card.validation_categories} complaint types lacked prior history for this test. `}The deployed models also trained on {card.validation_year} counts.
        </p>
      </DialogContent>
    </Dialog>
  );
}
