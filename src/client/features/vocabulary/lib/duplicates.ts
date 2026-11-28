import { isApiError } from "@/client/lib/api/fetch-json";
import { VocabularyDuplicateDetailsSchema, type VocabularyDuplicate } from "@/shared/vocabulary/schema";

/** The words already saved, when `error` is the duplicate warning; otherwise null. */
export function getDuplicates(error: unknown): VocabularyDuplicate[] | null {
  if (!isApiError(error) || error.reason !== "vocabulary.duplicate") return null;
  const details = VocabularyDuplicateDetailsSchema.safeParse(error.details);
  return details.success ? details.data.existing : null;
}
