import { sourceCleaners, coreNormalize } from "./normalizer";
import { requireTranscript } from "./youtube-transcript";
import type { CreatePassageInput } from "@/shared/passage/schema";
import type { SourceType } from "@/shared/enums";

export interface PreprocessedText {
  normalized: string;
  isFromYouTube: boolean;
}

async function extractRawText(input: CreatePassageInput): Promise<string> {
  if (input.sourceType === "YOUTUBE") return requireTranscript(input.youtubeUrl);
  return input.text;
}

/** Source-specific cleaning, then the universal normalization. */
export function normalizeSource(sourceType: SourceType, rawText: string): string {
  return coreNormalize(sourceCleaners[sourceType](rawText));
}

export async function preprocessPassage(
  input: CreatePassageInput,
): Promise<PreprocessedText> {
  const rawText = await extractRawText(input);

  return {
    normalized: normalizeSource(input.sourceType, rawText),
    isFromYouTube: input.sourceType === "YOUTUBE",
  };
}
