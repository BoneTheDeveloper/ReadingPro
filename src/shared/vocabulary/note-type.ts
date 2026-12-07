// Three of Anki's default note types. A word (note) has exactly one card, whose
// template follows from the note type; Anki's reversed types are read as Basic.
import { z } from "zod";
import { findTerm } from "./term-match";

export const NOTE_TYPES = [
  "basic",
  "basic_typing",
  "cloze",
] as const;

export const NoteTypeSchema = z.enum(NOTE_TYPES);

export type NoteType = z.infer<typeof NoteTypeSchema>;

/** What a card shows on its front. */
export type CardTemplate = "forward" | "typing" | "cloze";

export function cardTemplate(noteType: NoteType): CardTemplate {
  if (noteType === "basic_typing") return "typing";
  if (noteType === "cloze") return "cloze";
  return "forward";
}

/** A cloze card blanks the word in its sentence, so the sentence must hold it. */
export const canCloze = (term: string, sentence: string | null | undefined): boolean =>
  !!sentence && findTerm(sentence, term) !== null;
