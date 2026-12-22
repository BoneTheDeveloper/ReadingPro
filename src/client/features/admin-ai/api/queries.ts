import { queryOptions } from "@tanstack/react-query";
import { fetchJson } from "@/client/lib/api/fetch-json";
import { AiOverviewSchema, type AiOverviewWindow } from "@/shared/ai-job/overview";

export const adminAiQueries = {
  overview: (window: AiOverviewWindow) =>
    queryOptions({
      queryKey: ["admin", "ai", "overview", window] as const,
      queryFn: ({ signal }) => fetchJson(`/api/admin/ai/overview?window=${window}`, AiOverviewSchema, { signal }),
      // A 403 will not turn into a 200 by retrying.
      retry: false,
      refetchInterval: 60_000,
    }),
};
