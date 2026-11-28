"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { vocabularySetQueries } from "../api/queries";
import { readLastDeck } from "../lib/last-deck";

/**
 * The set a new word goes into: what the user picks, else the set they used
 * last if it still exists, else the default set. Undefined while loading.
 */
export function useDeckSelection() {
  const sets = useQuery(vocabularySetQueries.list()).data;
  const [chosen, setChosen] = useState<string>();
  const [stored] = useState(readLastDeck);

  const find = (id: string | null | undefined) => sets?.find((set) => set.id === id)?.id;
  const setId = find(chosen) ?? find(stored) ?? sets?.find((set) => set.isDefault)?.id;

  return [setId, setChosen] as const;
}
