import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { fetchJson } from "@/client/lib/api/fetch-json";
import { VocabularyListResponseSchema } from "@/shared/vocabulary/schema";
import { VocabularySetListResponseSchema } from "@/shared/vocabulary/set-schema";
import { ReviewDueResponseSchema } from "@/shared/vocabulary/review-schema";
import { StudySettingsSchema } from "@/shared/vocabulary/settings-schema";
import { VocabularyStatsSchema, type StatsPeriod } from "@/shared/vocabulary/stats-schema";
import { CardPreviewResponseSchema } from "@/shared/vocabulary/card-action-schema";

type StatsParams = { added: StatsPeriod; reviews: StatsPeriod; year?: number };

// Sets and review keys sit under "vocabulary": a change to a word, a set, or a
// schedule moves the counts on all of them, so one invalidation refreshes them.
export const vocabularyQueries = {
  all: () => ["vocabulary"] as const,

  list: () =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "list"] as const,
      queryFn: ({ signal }) =>
        fetchJson("/api/vocabulary-items", VocabularyListResponseSchema, { signal }),
    }),

  stats: ({ added, reviews, year }: StatsParams) =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "stats", added, reviews, year ?? null] as const,
      // The charts keep their bars while another period loads.
      placeholderData: keepPreviousData,
      queryFn: ({ signal }) => {
        const params = new URLSearchParams({ added, reviews, ...(year && { year: String(year) }) });
        return fetchJson(`/api/vocabulary-items/stats?${params}`, VocabularyStatsSchema, { signal });
      },
    }),

  settings: () =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "settings"] as const,
      queryFn: ({ signal }) =>
        fetchJson("/api/vocabulary-items/settings", StudySettingsSchema, { signal }),
    }),

  /** What each rating would do to a card. */
  preview: (cardId: string) =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "preview", cardId] as const,
      // The intervals depend on the clock.
      staleTime: 0,
      queryFn: ({ signal }) =>
        fetchJson(`/api/vocabulary-items/cards/${cardId}/preview`, CardPreviewResponseSchema, { signal }),
    }),
};

export const vocabularySetQueries = {
  list: () =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "sets", "list"] as const,
      queryFn: ({ signal }) =>
        fetchJson("/api/vocabulary-sets", VocabularySetListResponseSchema, { signal }),
    }),
};

export const reviewQueries = {
  due: (setId?: string) =>
    queryOptions({
      queryKey: [...vocabularyQueries.all(), "review", "due", setId ?? null] as const,
      // Due-ness depends on the clock, so a cached answer is never trusted.
      staleTime: 0,
      queryFn: ({ signal }) =>
        fetchJson(
          setId ? `/api/review/due?setId=${setId}` : "/api/review/due",
          ReviewDueResponseSchema,
          { signal },
        ),
    }),
};
