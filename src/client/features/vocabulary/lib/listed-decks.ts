import type { VocabularySet } from "@/shared/vocabulary/set-schema";
import { descendantsOf } from "./deck-tree";

/** As in Anki, the default set is not listed while it holds nothing. */
export function listedDecks(sets: VocabularySet[]): VocabularySet[] {
  return sets.filter((set) => !set.isDefault || set.itemCount > 0 || descendantsOf(sets, set).length > 0);
}
