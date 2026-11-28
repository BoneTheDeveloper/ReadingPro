"use client";

import { useQuery } from "@tanstack/react-query";
import { cn } from "@/client/lib/utils";
import { vocabularySetQueries } from "../api/queries";

const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-xl border border-border bg-white px-3 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60";

interface DeckPickerProps {
  value: string | undefined;
  /** Undefined only when `rootLabel` is offered and picked. */
  onChange: (setId: string | undefined) => void;
  /** Adds a first option meaning "no set": the top level. */
  rootLabel?: string;
  excludeIds?: ReadonlySet<string>;
  id?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

/** A select of every set, by full path. */
export function DeckPicker({
  value,
  onChange,
  rootLabel,
  excludeIds,
  id,
  label,
  disabled,
  className,
}: DeckPickerProps) {
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  return (
    <select
      id={id}
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || undefined)}
      disabled={disabled}
      className={cn(SELECT_CLASS, className)}
    >
      {rootLabel && <option value="">{rootLabel}</option>}
      {sets
        .filter((set) => !excludeIds?.has(set.id))
        .map((set) => (
          <option key={set.id} value={set.id}>
            {set.path}
          </option>
        ))}
    </select>
  );
}
