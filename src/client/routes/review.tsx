import { useSearchParams, type ClientLoaderFunctionArgs } from "react-router";
import { getQueryClient } from "@/client/lib/query-client";
import { reviewQueries, ReviewPageClient } from "@/client/features/vocabulary";

export { DashboardError as ErrorBoundary } from "@/client/components/layout/dashboard-error";

const SET_PARAM = "setId";

// The study screen keeps the queue it opens with, so it is always read afresh.
// fetchQuery throws, so an unknown set renders the ErrorBoundary.
export async function clientLoader({ request }: ClientLoaderFunctionArgs) {
  const setId = new URL(request.url).searchParams.get(SET_PARAM) ?? undefined;
  await getQueryClient().fetchQuery(reviewQueries.due(setId));
  return null;
}

export default function ReviewRoute() {
  const [searchParams] = useSearchParams();
  const setId = searchParams.get(SET_PARAM) ?? undefined;
  return <ReviewPageClient key={setId ?? "all"} setId={setId} />;
}
