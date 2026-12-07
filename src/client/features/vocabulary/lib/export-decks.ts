// Writes the text format Anki imports without a column-mapping step
// (https://docs.ankiweb.net/importing/text-files.html). Each row names its
// Anki note type, whose fields follow. import-anki.ts reads it back, so the
// shape of every field must stay in step with that parser.
import type { NoteType } from "@/shared/vocabulary/note-type";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { findTerm } from "@/shared/vocabulary/term-match";
import { POS_LABEL } from "./part-of-speech";

/** The names of Anki's own default note types. */
export const ANKI_NOTE_TYPE: Record<NoteType, string> = {
  basic: "Basic",
  basic_typing: "Basic (type in the answer)",
  cloze: "Cloze",
};

const HEADER = ["#separator:tab", "#html:true", "#notetype column:1", "#deck column:2", "#tags column:3"];
const TAG = "readingpro";

const clean = (value: string) => value.replace(/[\t\r\n]+/g, " ");
const escapeHtml = (value: string) =>
  clean(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Quoted the CSV way when Anki would otherwise read it as quoted or as a comment. */
const field = (value: string) =>
  value.includes('"') || value.startsWith("#") ? `"${value.replace(/"/g, '""')}"` : value;

function sentenceHtml(sentence: string, term: string): string {
  const match = findTerm(sentence, term);
  if (!match) return escapeHtml(sentence);
  const [before, word, after] = [
    sentence.slice(0, match.start),
    sentence.slice(match.start, match.end),
    sentence.slice(match.end),
  ].map(escapeHtml);
  return `${before}<b>${word}</b>${after}`;
}

type ExportItem = Pick<
  VocabularyItem,
  "term" | "translation" | "partofSpeech" | "contextSentence" | "vocabularySetId" | "noteType"
>;

function meaningHtml(item: ExportItem): string {
  let meaning = escapeHtml(item.translation);
  if (item.partofSpeech !== "OTHER") meaning += ` <i>(${POS_LABEL[item.partofSpeech]})</i>`;
  return meaning;
}

function backHtml(item: ExportItem): string {
  const back = meaningHtml(item);
  if (!item.contextSentence) return back;
  return `${back}<br><br><small>${sentenceHtml(item.contextSentence, item.term)}</small>`;
}

/** Cloze text: the sentence with the word in Anki's `{{c1::...}}`. */
function clozeHtml(sentence: string, term: string): string {
  const match = findTerm(sentence, term);
  if (!match) return escapeHtml(sentence);
  const [before, word, after] = [
    sentence.slice(0, match.start),
    sentence.slice(match.start, match.end),
    sentence.slice(match.end),
  ].map(escapeHtml);
  return `${before}{{c1::${word}}}${after}`;
}

/** The note's fields in the order its Anki note type has them. */
function noteFields(item: ExportItem): string[] {
  switch (item.noteType) {
    // The meaning is shown and the English word typed, so it is the Back field.
    case "basic_typing":
      return [backHtml(item), escapeHtml(item.term)];
    case "cloze":
      return [clozeHtml(item.contextSentence ?? "", item.term), `<b>${escapeHtml(item.term)}</b>: ${meaningHtml(item)}`];
    default:
      return [escapeHtml(item.term), backHtml(item)];
  }
}

export function buildAnkiText(items: ExportItem[], deckNames: ReadonlyMap<string, string>): string {
  const rows = items.map((item) =>
    [ANKI_NOTE_TYPE[item.noteType], clean(deckNames.get(item.vocabularySetId) ?? ""), TAG, ...noteFields(item)]
      .map(field)
      .join("\t"),
  );
  return [...HEADER, ...rows].join("\n") + "\n";
}

/**
 * "ReadingPro - Mặc định (29-11-2026).txt": where it came from, the set's own
 * name and the day. `deckName` is absent for every set.
 */
export function exportFileName(date: Date, deckName = "Tất cả bộ"): string {
  // Without the characters a file system refuses.
  const name = deckName
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const two = (value: number) => String(value).padStart(2, "0");
  const day = `${two(date.getDate())}-${two(date.getMonth() + 1)}-${date.getFullYear()}`;
  return `ReadingPro - ${name || "Bộ từ"} (${day}).txt`;
}

export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
