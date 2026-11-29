import { getQueryClient } from "@/client/lib/query-client";
import { vocabularyQueries, StatsPageClient } from "@/client/features/vocabulary";

export { DashboardError as ErrorBoundary } from "@/client/components/layout/dashboard-error";

export async function clientLoader() {
  await getQueryClient().ensureQueryData(vocabularyQueries.stats({ added: "m1", reviews: "m1" }));
  return null;
}

export default function VocabularyStatsRoute() {
  return <StatsPageClient />;
}
