import type { VocabularyStatus } from "@/shared/enums";
import type { VocabularyItem } from "@/shared/vocabulary/schema";

/** The words with this status whose term or translation contains the search text. */
export function filterItems(
  items: VocabularyItem[],
  search: string,
  status: VocabularyStatus | "ALL",
): VocabularyItem[] {
  // Saved terms and translations are lower case with single spaces.
  const needle = search.trim().replace(/\s+/g, " ").toLowerCase();
  return items.filter(
    (item) =>
      (status === "ALL" || item.status === status) &&
      (!needle || item.term.includes(needle) || item.translation.includes(needle)),
  );
}
