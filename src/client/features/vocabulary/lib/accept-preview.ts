import type { GeneratedDeckConfirmInput, GeneratedDeckPreview } from "@/shared/vocabulary/set-schema";

/** What saving a preview sends: the groups, and only the sentences the model wrote. */
export function acceptPreview(preview: GeneratedDeckPreview): GeneratedDeckConfirmInput {
  return {
    parentName: preview.parentName,
    groups: preview.groups.map((group) => ({
      name: group.name,
      items: group.items.map((item) => ({
        id: item.id,
        partofSpeech: item.partofSpeech,
        ...(item.generated && {
          contextSentence: item.contextSentence ?? undefined,
          contextTranslation: item.contextTranslation ?? undefined,
        }),
      })),
    })),
  };
}
