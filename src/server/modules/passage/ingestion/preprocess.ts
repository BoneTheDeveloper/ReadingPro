import { sourceCleaners, coreNormalize } from "./normalizer";
import type { SourceType } from "@/shared/enums";

/** Source-specific cleaning, then the universal normalization. */
export function normalizeSource(sourceType: SourceType, rawText: string): string {
  return coreNormalize(sourceCleaners[sourceType](rawText));
}
