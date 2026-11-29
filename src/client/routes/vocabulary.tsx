import { getQueryClient } from "@/client/lib/query-client";
import { vocabularySetQueries, VocabularyPageClient } from "@/client/features/vocabulary";

export { DashboardError as ErrorBoundary } from "@/client/components/layout/dashboard-error";

// ensureQueryData (unlike prefetchQuery) throws, so a failed load renders the
// ErrorBoundary instead of an empty set list.
export async function clientLoader() {
  await getQueryClient().ensureQueryData(vocabularySetQueries.list());
  return null;
}

export default function VocabularyRoute() {
  return <VocabularyPageClient />;
}
