import { getQueryClient } from "@/client/lib/query-client";
import { vocabularyQueries, vocabularySetQueries, BrowsePageClient } from "@/client/features/vocabulary";

export { DashboardError as ErrorBoundary } from "@/client/components/layout/dashboard-error";

export async function clientLoader() {
  const queryClient = getQueryClient();
  await Promise.all([
    queryClient.ensureQueryData(vocabularyQueries.list()),
    queryClient.ensureQueryData(vocabularySetQueries.list()),
  ]);
  return null;
}

export default function VocabularyBrowseRoute() {
  return <BrowsePageClient />;
}
