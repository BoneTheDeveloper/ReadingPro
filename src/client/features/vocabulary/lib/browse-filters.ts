/* The word browser's rows, sidebar filters, search and sorting. "Today" is the
   browser's local day. A word has one card, so a row is a word. */
import type { VocabularyCard, VocabularyItem } from "@/shared/vocabulary/schema";
import type { VocabularyStatus } from "@/shared/enums";

type TodayFilter = "due" | "overdue" | "added" | "studied";

export type BrowseFilter =
  | { key: "today"; id: TodayFilter }
  | { key: "status"; id: VocabularyStatus }
  | { key: "deck"; id: string }
  | null;

export type SortKey = "saved" | "term" | "translation" | "due";

export type BrowseSort = { key: SortKey; dir: 1 | -1 };

/** One word with its card. */
export type BrowseRow = { key: string; item: VocabularyItem; cards: VocabularyCard[] };

export const toRows = (items: VocabularyItem[]): BrowseRow[] =>
  items.map((item) => ({ key: item.id, item, cards: item.cards }));

const startOfDay = (date: Date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);

/** The soonest due date of the row's studied cards; null when all are new. */
export function rowDue(row: BrowseRow): Date | null {
  const dates = row.cards.filter((card) => card.status !== "NEW").map((card) => card.dueAt.getTime());
  return dates.length > 0 ? new Date(Math.min(...dates)) : null;
}

function cardMatches(card: VocabularyCard, filter: NonNullable<BrowseFilter>, now: Date): boolean {
  if (filter.key === "status") return card.status === filter.id;
  const today = startOfDay(now);
  if (filter.id === "studied") return !!card.lastReviewAt && card.lastReviewAt >= today;
  if (card.status === "NEW") return false;
  return filter.id === "overdue" ? card.dueAt < today : card.dueAt < startOfDay(now, 1);
}

/** A word row matches when any of its cards does. */
export function matchesFilter(row: BrowseRow, filter: BrowseFilter, now: Date): boolean {
  if (!filter) return true;
  if (filter.key === "deck") return row.item.vocabularySetId === filter.id;
  if (filter.key === "today" && filter.id === "added") return row.item.createdAt >= startOfDay(now);
  return row.cards.some((card) => cardMatches(card, filter, now));
}

export function browseRows(
  rows: BrowseRow[],
  { filter, search, sort }: { filter: BrowseFilter; search: string; sort: BrowseSort },
  now: Date,
): BrowseRow[] {
  // Saved terms and translations are lower case with single spaces.
  const needle = search.trim().replace(/\s+/g, " ").toLowerCase();
  // A new card has no due date yet, so it sorts after every dated one.
  const due = (row: BrowseRow) => rowDue(row)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const compare: Record<SortKey, (a: BrowseRow, b: BrowseRow) => number> = {
    saved: (a, b) => a.item.createdAt.getTime() - b.item.createdAt.getTime(),
    term: (a, b) => a.item.term.localeCompare(b.item.term, "vi"),
    translation: (a, b) => a.item.translation.localeCompare(b.item.translation, "vi"),
    due: (a, b) => due(a) - due(b),
  };
  return rows
    .filter(
      (row) =>
        matchesFilter(row, filter, now) &&
        (!needle || row.item.term.includes(needle) || row.item.translation.includes(needle)),
    )
    .sort((a, b) => compare[sort.key](a, b) * sort.dir);
}
