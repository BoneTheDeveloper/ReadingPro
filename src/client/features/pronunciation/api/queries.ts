import { queryOptions } from "@tanstack/react-query";
import { fetchJson } from "@/client/lib/api/fetch-json";
import { PronunciationSchema } from "@/shared/dictionary/pronunciation-schema";

export const pronunciationQueries = {
  /** A word's UK and US pronunciation; it does not change, so it is fetched once. */
  term: (term: string) =>
    queryOptions({
      queryKey: ["pronunciation", term.trim().toLowerCase()] as const,
      staleTime: Infinity,
      gcTime: 60 * 60_000,
      // A failed lookup only means browser speech; it is not worth a toast or a retry.
      retry: false,
      meta: { silent: true },
      queryFn: ({ signal }) =>
        fetchJson(`/api/pronunciation?term=${encodeURIComponent(term.trim())}`, PronunciationSchema, { signal }),
    }),
};
