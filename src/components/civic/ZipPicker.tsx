import { useRef, useState, type Ref } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import zipNeighborhoodSearch from "@/lib/civic/zip-neighborhood-search.json";

const neighborhoods: Readonly<Record<string, string[]>> = zipNeighborhoodSearch;

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function ZipPicker({ zips, value, neighborhood, onChange, triggerRef, id = "zip-choice", searchLabel = "Search by ZIP code or neighborhood" }: {
  zips: string[];
  value: string;
  neighborhood: string | undefined;
  onChange: (zip: string, neighborhood?: string) => void;
  id?: string;
  searchLabel?: string;
  triggerRef?: Ref<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);

  const selectedLabel = [value, neighborhood].filter(Boolean).join(" · ");
  const picked = useRef(false);
  const [query, setQuery] = useState("");
  const term = normalize(query);
  const results = zips.flatMap(zip => {
    const names = neighborhoods[zip] ?? [];
    if (!query.trim() || (term && zip.startsWith(term))) return [{ zip, name: names[0] }];
    const name = term && names.find(name => normalize(name).includes(term));
    return name ? [{ zip, name }] : [];
  });

  return (
    <Popover open={open} onOpenChange={next => { setQuery(""); setOpen(next); }}>
      <PopoverTrigger asChild>
        <button type="button" id={id} ref={triggerRef} disabled={!zips.length}
          aria-label={value ? `${searchLabel}, selected ${selectedLabel}` : searchLabel}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-secondary px-3 text-sm hover:border-primary">
          <Search size={16} aria-hidden="true" className="shrink-0 text-primary" />
          <span className="min-w-0 break-words py-1.5 text-left">{selectedLabel || "Select ZIP or neighborhood"}</span>
          <ChevronDown size={15} aria-hidden="true" className="ml-auto shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent onCloseAutoFocus={event => {
        if (picked.current && triggerRef) event.preventDefault();
        picked.current = false;
      }} sideOffset={8} align="start" collisionPadding={12} aria-label="Choose a ZIP code"
        className="w-[min(20rem,calc(100vw-24px))] overflow-hidden rounded-xl p-2">
        <Command className="civic-picker" label="Search by ZIP code or neighborhood" shouldFilter={false}>
          <CommandInput placeholder="Type a ZIP code or neighborhood…" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)-5rem))] mt-2">
            <CommandEmpty>No matching ZIP codes.</CommandEmpty>
            {results.map(({ zip, name }) => (
              <CommandItem key={zip} value={zip} className="cursor-pointer gap-3 rounded-md px-3 py-2.5"
                onSelect={() => { picked.current = true; onChange(zip, name); setOpen(false); }}>
                <Check aria-hidden="true" className={zip === value ? "text-primary" : "invisible"} />
                <span className="font-mono">{zip}</span>
                <span className="text-muted-foreground">{name}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
