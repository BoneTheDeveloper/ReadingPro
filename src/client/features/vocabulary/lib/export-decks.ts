// Writes the text format Anki imports without a column-mapping step
// (https://docs.ankiweb.net/importing/text-files.html). import-anki.ts reads it
// back, so the shape of the back side must stay in step with that parser.
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { findTerm } from "@/shared/vocabulary/term-match";
import { POS_LABEL } from "./part-of-speech";

const HEADER = ["#separator:tab", "#html:true", "#notetype:Basic", "#deck column:3", "#tags column:4"];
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
  "term" | "translation" | "partofSpeech" | "contextSentence" | "vocabularySetId"
>;

function backHtml(item: ExportItem): string {
  let back = escapeHtml(item.translation);
  if (item.partofSpeech !== "OTHER") back += ` <i>(${POS_LABEL[item.partofSpeech]})</i>`;
  if (item.contextSentence) back += `<br><br><small>${sentenceHtml(item.contextSentence, item.term)}</small>`;
  return back;
}

export function buildAnkiText(items: ExportItem[], deckNames: ReadonlyMap<string, string>): string {
  const rows = items.map((item) =>
    [escapeHtml(item.term), backHtml(item), clean(deckNames.get(item.vocabularySetId) ?? ""), TAG]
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
