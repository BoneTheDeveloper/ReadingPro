"use client";

import { useQuery } from "@tanstack/react-query";
import { cn } from "@/client/lib/utils";
import { vocabularySetQueries } from "../api/queries";
import { SELECT_CLASS } from "../lib/field-classes";

interface DeckPickerProps {
  value: string | undefined;
  onChange: (setId: string) => void;
  id?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

/** A select of every set. */
export function DeckPicker({ value, onChange, id, label, disabled, className }: DeckPickerProps) {
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  return (
    <select
      id={id}
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      className={cn(SELECT_CLASS, className)}
    >
      {sets.map((set) => (
        <option key={set.id} value={set.id}>
          {set.name}
        </option>
      ))}
    </select>
  );
}
