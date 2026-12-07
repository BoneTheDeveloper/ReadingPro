import { canCloze, type CardTemplate, type NoteType } from "@/shared/vocabulary/note-type";

export const NOTE_TYPE_LABEL: Record<NoteType, string> = {
  basic: "Từ → Nghĩa",
  basic_typing: "Gõ từ tiếng Anh",
  cloze: "Điền từ vào câu",
};

export const TEMPLATE_LABEL: Record<CardTemplate, string> = {
  forward: "Từ → Nghĩa",
  typing: "Nghĩa → Gõ từ",
  cloze: "Điền từ vào câu",
};

/** Whether the word's text allows the type: a cloze needs its sentence to hold the word. */
export const noteTypeFits = (noteType: NoteType, term: string, sentence: string) =>
  noteType !== "cloze" || canCloze(term.trim(), sentence.trim());
