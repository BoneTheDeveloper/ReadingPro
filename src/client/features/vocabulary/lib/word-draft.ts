import type { PartOfSpeech } from "@/shared/enums";
import { VocabularyUpdateInputSchema, type VocabularyUpdateInput } from "@/shared/vocabulary/schema";

/** The text of a saved word as it is being edited. */
export type WordDraft = {
  term: string;
  translation: string;
  partofSpeech: PartOfSpeech;
  contextSentence: string;
};

export const toDraft = (word: {
  term: string;
  translation: string;
  partofSpeech: PartOfSpeech;
  contextSentence: string | null;
}): WordDraft => ({
  term: word.term,
  translation: word.translation,
  partofSpeech: word.partofSpeech,
  contextSentence: word.contextSentence ?? "",
});

/** The update to send, or null while the draft cannot be saved. */
export function parseDraft(draft: WordDraft): VocabularyUpdateInput | null {
  const parsed = VocabularyUpdateInputSchema.safeParse({
    ...draft,
    contextSentence: draft.contextSentence.trim() || null,
  });
  return parsed.success ? parsed.data : null;
}
