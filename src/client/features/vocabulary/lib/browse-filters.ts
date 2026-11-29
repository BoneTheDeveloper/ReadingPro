/* The word browser's sidebar filters, search and sorting. "Today" is the
   browser's local day. */
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import type { VocabularyStatus } from "@/shared/enums";

type TodayFilter = "due" | "overdue" | "added" | "studied";

export type BrowseFilter =
  | { key: "today"; id: TodayFilter }
  | { key: "status"; id: VocabularyStatus }
  | { key: "deck"; id: string }
  | null;

export type SortKey = "saved" | "term" | "translation" | "due";

export type BrowseSort = { key: SortKey; dir: 1 | -1 };

const startOfDay = (date: Date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);

export function matchesFilter(item: VocabularyItem, filter: BrowseFilter, now: Date): boolean {
  if (!filter) return true;
  if (filter.key === "status") return item.status === filter.id;
  if (filter.key === "deck") return item.vocabularySetId === filter.id;
  const today = startOfDay(now);
  if (filter.id === "added") return item.createdAt >= today;
  if (filter.id === "studied") return !!item.lastReviewAt && item.lastReviewAt >= today;
  if (item.status === "NEW") return false;
  return filter.id === "overdue" ? item.dueAt < today : item.dueAt < startOfDay(now, 1);
}

export function browseItems(
  items: VocabularyItem[],
  { filter, search, sort }: { filter: BrowseFilter; search: string; sort: BrowseSort },
  now: Date,
): VocabularyItem[] {
  // Saved terms and translations are lower case with single spaces.
  const needle = search.trim().replace(/\s+/g, " ").toLowerCase();
  // A new card has no due date yet, so it sorts after every dated one.
  const due = (item: VocabularyItem) =>
    item.status === "NEW" ? Number.MAX_SAFE_INTEGER : item.dueAt.getTime();
  const compare: Record<SortKey, (a: VocabularyItem, b: VocabularyItem) => number> = {
    saved: (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    term: (a, b) => a.term.localeCompare(b.term, "vi"),
    translation: (a, b) => a.translation.localeCompare(b.translation, "vi"),
    due: (a, b) => due(a) - due(b),
  };
  return items
    .filter(
      (item) =>
        matchesFilter(item, filter, now) &&
        (!needle || item.term.includes(needle) || item.translation.includes(needle)),
    )
    .sort((a, b) => compare[sort.key](a, b) * sort.dir);
}
