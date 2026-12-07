// Reads Anki's text format: what export-decks.ts writes, and Anki's own
// "Notes in Plain Text" export of notes of its default types
// (https://docs.ankiweb.net/importing/text-files.html). Pure; the server
// validates the rows again.
import type { PartOfSpeech } from "@/shared/enums";
import { VocabularyImportRowSchema, type VocabularyImportRow } from "@/shared/vocabulary/import-schema";
import { canCloze, type NoteType } from "@/shared/vocabulary/note-type";
import { ANKI_NOTE_TYPE } from "./export-decks";
import { POS_LABEL } from "./part-of-speech";

type ImportSkipReason =
  | "import.missing_term"
  | "import.missing_translation"
  | "import.term_too_long"
  | "import.translation_too_long"
  | "import.sentence_too_long"
  | "import.invalid_deck"
  | "import.cloze_needs_sentence";

type ParsedImport = {
  rows: VocabularyImportRow[];
  skipped: Array<{ line: number; reason: ImportSkipReason }>;
};

const SEPARATORS: Record<string, string> = {
  tab: "\t",
  comma: ",",
  semicolon: ";",
  pipe: "|",
  space: " ",
  colon: ":",
};

type Header = {
  separator?: string;
  html: boolean;
  /** 0-based columns that are not note fields. */
  deckColumn?: number;
  noteTypeColumn?: number;
  /** `#notetype:Name`, for every row of a file without a note type column. */
  noteType?: string;
  otherColumns: Set<number>;
};

/** The `#key:value` lines at the top, and where the data starts. */
function readHeader(text: string) {
  const header: Header = { html: false, otherColumns: new Set() };
  let offset = 0;
  let line = 1;
  while (text.startsWith("#", offset)) {
    const end = text.indexOf("\n", offset);
    const raw = text.slice(offset + 1, end < 0 ? text.length : end).replace(/\r$/, "");
    offset = end < 0 ? text.length : end + 1;
    line++;

    const colon = raw.indexOf(":");
    if (colon < 0) continue;
    const key = raw.slice(0, colon).trim().toLowerCase();
    const value = raw.slice(colon + 1);
    const column = Number(value.trim()) - 1;
    if (key === "separator") header.separator = SEPARATORS[value.trim().toLowerCase()] ?? value[0];
    else if (key === "html") header.html = value.trim().toLowerCase() === "true";
    else if (key === "deck column" && column >= 0) header.deckColumn = column;
    else if (key === "notetype column" && column >= 0) header.noteTypeColumn = column;
    else if (key === "notetype") header.noteType = value.trim();
    else if (["tags column", "guid column"].includes(key) && column >= 0) {
      header.otherColumns.add(column);
    }
  }
  return { header, offset, line };
}

/**
 * For a file that declares none: a tab if the first line has one, else whichever
 * of ";" and "," splits more rows; on a tie, the one met first. Terms rarely
 * hold either, so the first is the separator and the other is punctuation.
 */
function sniffSeparator(data: string): string {
  const first = data.split("\n", 1)[0];
  if (first.includes("\t")) return "\t";
  const split = (separator: string) =>
    readRecords(data, 0, 1, separator).filter((record) => record.fields.length > 1).length;
  const position = (separator: string) => (first.indexOf(separator) + 1 || Number.MAX_SAFE_INTEGER);
  const [best] = [";", ","].sort((a, b) => split(b) - split(a) || position(a) - position(b));
  return split(best) > 0 ? best : "\t";
}

/**
 * The end of the quoted field opening at `start`, when it is properly closed:
 * a quote followed by the separator or the end of the line. Otherwise -1, and
 * the quote is ordinary text, so one stray quote cannot swallow later rows.
 */
function closingQuote(text: string, start: number, separator: string): number {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] !== '"') continue;
    if (text[i + 1] === '"') i++;
    else return [separator, "\n", "\r", undefined].includes(text[i + 1]) ? i : -1;
  }
  return -1;
}

/** Splits into records with CSV quoting: a quoted field may hold separators, newlines and "" quotes. */
function readRecords(text: string, offset: number, startLine: number, separator: string) {
  const records: Array<{ line: number; fields: string[] }> = [];
  let fields: string[] = [];
  let value = "";
  let atFieldStart = true;
  let line = startLine;
  let recordLine = line;

  const endRecord = () => {
    fields.push(value);
    if (fields.some((field) => field.trim())) records.push({ line: recordLine, fields });
    fields = [];
    value = "";
    atFieldStart = true;
  };

  for (let i = offset; i < text.length; i++) {
    const char = text[i];
    const close = char === '"' && atFieldStart ? closingQuote(text, i, separator) : -1;
    if (close >= 0) {
      const inner = text.slice(i + 1, close);
      value = inner.replace(/""/g, '"').replace(/\r\n/g, "\n");
      line += inner.split("\n").length - 1;
      atFieldStart = false;
      i = close;
    } else if (char === separator) {
      fields.push(value);
      value = "";
      atFieldStart = true;
    } else if (char === "\n") {
      line++;
      endRecord();
      recordLine = line;
    } else if (char !== "\r") {
      value += char;
      atFieldStart = false;
    }
  }
  endRecord();
  return records;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decodeEntities = (value: string) =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()] ?? entity;
    const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });

// Line-level tags separate words; inline tags such as <b> may sit inside one.
const stripHtml = (value: string) =>
  decodeEntities(value.replace(/<\/?(?:br|div|p|li|ul|ol|tr|table|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** `translation <i>(pos)</i><br><br><small>sentence</small>`, as export-anki.ts writes it. */
const READINGPRO_BACK = /^([^<]*?)(?: <i>\(([^<()]*)\)<\/i>)?(?:<br><br><small>((?:[^<]|<\/?b>)*)<\/small>)?$/;

const POS_BY_LABEL = new Map(Object.entries(POS_LABEL).map(([pos, label]) => [label, pos as PartOfSpeech]));

function decodeBack(back: string): Pick<VocabularyImportRow, "translation" | "partofSpeech" | "contextSentence"> {
  const match = READINGPRO_BACK.exec(back);
  if (!match) return { translation: stripHtml(back), partofSpeech: "OTHER" };
  const [, translation, label, sentence] = match;
  return {
    translation: decodeEntities(translation).trim(),
    partofSpeech: (label && POS_BY_LABEL.get(label)) || "OTHER",
    ...(sentence && { contextSentence: decodeEntities(sentence.replace(/<\/?b>/g, "")).trim() }),
  };
}

const NOTE_TYPE_BY_NAME = new Map(
  Object.entries(ANKI_NOTE_TYPE).map(([type, name]) => [name.toLowerCase(), type as NoteType]),
);

/** Anki's reversed types: a word here has one card, so they are read as Basic. */
const REVERSED = new Set(["basic (and reversed card)", "basic (optional reversed card)"]);

function noteTypeOf(typeName: string | undefined): NoteType | undefined {
  const name = typeName?.toLowerCase();
  if (!name) return undefined;
  return REVERSED.has(name) ? "basic" : NOTE_TYPE_BY_NAME.get(name);
}

/** Cloze deletions `{{c1::word}}` and `{{c1::word::hint}}` as their word. */
const CLOZE = /\{\{c\d+::(.*?)(?:::[^}]*)?\}\}/g;

/** `<b>term</b>: meaning`, as export-decks.ts writes a cloze's extra field. */
const READINGPRO_EXTRA = /^<b>([^<]*)<\/b>: (.*)$/;

type NoteFields = Pick<VocabularyImportRow, "term" | "translation" | "partofSpeech" | "contextSentence">;

/** The word in the fields of a note of `noteType`; Basic when the type is unknown. */
function readNote(fields: string[], noteType: NoteType | undefined, html: boolean): Partial<NoteFields> {
  const [first = "", second = ""] = fields;
  const text = (value: string) => (html ? stripHtml(value) : value);
  const back = (value: string) => (html ? decodeBack(value) : { translation: value, partofSpeech: "OTHER" as const });

  if (noteType === "cloze") {
    const extra = html ? READINGPRO_EXTRA.exec(second) : null;
    const words = [...first.matchAll(CLOZE)].map((match) => text(match[1]));
    return {
      term: extra ? decodeEntities(extra[1]).trim() : (words[0] ?? ""),
      ...(extra ? back(extra[2]) : { translation: text(second), partofSpeech: "OTHER" as const }),
      contextSentence: text(first.replace(CLOZE, "$1")),
    };
  }
  if (noteType === "basic_typing") return { term: text(second), ...back(first) };
  return { term: text(first), ...back(second) };
}

function skipReason(path: PropertyKey | undefined, tooBig: boolean): ImportSkipReason {
  if (path === "term") return tooBig ? "import.term_too_long" : "import.missing_term";
  if (path === "translation") return tooBig ? "import.translation_too_long" : "import.missing_translation";
  if (path === "contextSentence") return "import.sentence_too_long";
  return "import.invalid_deck";
}

export function parseAnkiText(input: string): ParsedImport {
  const text = input.replace(/^﻿/, "");
  const { header, offset, line } = readHeader(text);
  const separator = header.separator ?? sniffSeparator(text.slice(offset));
  const result: ParsedImport = { rows: [], skipped: [] };

  for (const record of readRecords(text, offset, line, separator)) {
    const fields = record.fields.filter(
      (_, column) =>
        column !== header.deckColumn && column !== header.noteTypeColumn && !header.otherColumns.has(column),
    );
    const deckPath = header.deckColumn === undefined ? "" : (record.fields[header.deckColumn] ?? "").trim();
    const typeName =
      header.noteTypeColumn === undefined ? header.noteType : record.fields[header.noteTypeColumn]?.trim();
    const noteType = noteTypeOf(typeName);
    const parsed = VocabularyImportRowSchema.safeParse({
      ...readNote(fields, noteType, header.html),
      ...(deckPath && { deckName: deckPath }),
      ...(noteType && { noteType }),
    });
    if (parsed.success && noteType === "cloze" && !canCloze(parsed.data.term, parsed.data.contextSentence)) {
      result.skipped.push({ line: record.line, reason: "import.cloze_needs_sentence" });
    } else if (parsed.success) {
      result.rows.push(parsed.data);
    } else {
      const issue = parsed.error.issues[0];
      result.skipped.push({ line: record.line, reason: skipReason(issue?.path[0], issue?.code === "too_big") });
    }
  }
  return result;
}
