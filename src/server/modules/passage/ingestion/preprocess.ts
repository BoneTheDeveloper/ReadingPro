import { AppError } from "@/server/lib/errors";
import type { SourceType } from "@/shared/enums";
import { MIN_SOURCE_WORDS, countWords } from "@/shared/plan/plans";
import { sourceCleaners, coreNormalize } from "./normalizer";

/** Source-specific cleaning, then the universal normalization. */
export function normalizeSource(sourceType: SourceType, rawText: string): string {
  return coreNormalize(sourceCleaners[sourceType](rawText));
}

/** The source's word count; a source too short to make a passage from is refused. */
export function requireEnoughWords(source: string): number {
  const words = countWords(source);
  if (words < MIN_SOURCE_WORDS) {
    throw new AppError("passage.too_short", "Source is too short", { words, min: MIN_SOURCE_WORDS });
  }
  return words;
}
