import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { prettyType, type Dataset } from "@/lib/civic/data";

export function ComplaintPicker({ data, value, onChange }: {
  data: Dataset | null;
  value: string;
  onChange: (type: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const choices = useMemo(() => data?.types.map(type => {
    let total = 0;
    data.byType.get(type)?.forEach(row => { total += row.current; });
    return { type, total: total.toLocaleString("en-US") };
  }) ?? [], [data]);

  return (
    <div className="mt-6">
      <label htmlFor="complaint-picker" className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Complaint type</label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button id="complaint-picker" disabled={!choices.length} aria-label={`Search complaint types, current selection ${prettyType(value)}`}
            className="mt-2 flex w-full items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2.5 text-left text-sm hover:border-primary">
            <Search size={16} aria-hidden="true" className="text-primary" />
            {prettyType(value)}
            <ChevronDown size={15} aria-hidden="true" className="ml-auto text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent sideOffset={8} align="start" collisionPadding={12} aria-label="Choose a complaint type"
          className="w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-xl p-2">
          <Command className="civic-picker" label="Search complaint types">
            <CommandInput placeholder="Search complaint types…" />
            <CommandList className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)-5rem))] mt-2">
              <CommandEmpty>No matching complaint types.</CommandEmpty>
              {choices.map(({ type, total }) => (
                <CommandItem key={type} value={type} className="cursor-pointer gap-3 rounded-md px-3 py-2.5"
                  onSelect={() => { onChange(type); setOpen(false); }}>
                  <Check aria-hidden="true" className={type === value ? "text-primary" : "invisible"} />
                  {prettyType(type)}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{total}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
