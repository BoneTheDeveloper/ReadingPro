import { useParams, type ClientLoaderFunctionArgs } from "react-router";
import { getQueryClient } from "@/client/lib/query-client";
import { quizQueries, QuizPageClient } from "@/client/features/vocabulary";

export { DashboardError as ErrorBoundary } from "@/client/components/layout/dashboard-error";

// fetchQuery throws, so an unknown quiz renders the ErrorBoundary.
export async function clientLoader({ params }: ClientLoaderFunctionArgs) {
  await getQueryClient().fetchQuery(quizQueries.detail(params.id!));
  return null;
}

export default function VocabularyQuizRoute() {
  const { id } = useParams();
  return <QuizPageClient key={id} id={id!} />;
}
