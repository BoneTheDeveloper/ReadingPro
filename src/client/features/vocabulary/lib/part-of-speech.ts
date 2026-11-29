import type { PartOfSpeech } from "@/shared/enums";

/** Vietnamese names shown to the user and written to, and read from, Anki files. */
export const POS_LABEL: Record<Exclude<PartOfSpeech, "OTHER">, string> = {
  NOUN: "danh từ",
  VERB: "động từ",
  ADJECTIVE: "tính từ",
  ADVERB: "trạng từ",
  PREPOSITION: "giới từ",
  CONJUNCTION: "liên từ",
  PHRASE: "cụm từ",
};

/** The choices of a "Loại từ" select. */
export const POS_OPTIONS: Array<{ value: PartOfSpeech; label: string }> = [
  ...(Object.entries(POS_LABEL) as Array<[PartOfSpeech, string]>).map(([value, label]) => ({
    value,
    label: label[0].toUpperCase() + label.slice(1),
  })),
  { value: "OTHER", label: "Khác" },
];
