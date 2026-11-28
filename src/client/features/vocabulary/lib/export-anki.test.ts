import { describe, expect, it } from "vitest";
import { ankiFileName, buildAnkiText } from "./export-anki";

const DECKS = new Map([["s1", "IELTS::Unit 1"]]);

const item = (extra: Partial<Parameters<typeof buildAnkiText>[0][number]> = {}) => ({
  term: "delay",
  translation: "trì hoãn",
  partofSpeech: "VERB" as const,
  contextSentence: "The flight was delayed.",
  vocabularySetId: "s1",
  ...extra,
});

const rows = (text: string) => text.trimEnd().split("\n").slice(5);

describe("buildAnkiText", () => {
  it("starts with the headers Anki needs", () => {
    expect(buildAnkiText([], DECKS)).toBe(
      "#separator:tab\n#html:true\n#notetype:Basic\n#deck column:3\n#tags column:4\n",
    );
  });

  it("writes term, back, deck path and tag, with the word bolded in its sentence", () => {
    expect(rows(buildAnkiText([item()], DECKS))).toEqual([
      "delay\ttrì hoãn <i>(động từ)</i><br><br><small>The flight was <b>delayed</b>.</small>\tIELTS::Unit 1\treadingpro",
    ]);
  });

  it("leaves out a missing part of speech and sentence", () => {
    expect(rows(buildAnkiText([item({ partofSpeech: "OTHER", contextSentence: null })], DECKS))).toEqual([
      "delay\ttrì hoãn\tIELTS::Unit 1\treadingpro",
    ]);
  });

  it("escapes HTML and keeps tabs and newlines out of values", () => {
    const [row] = rows(
      buildAnkiText(
        [item({ term: "a<b", translation: "x\t&\ny", partofSpeech: "OTHER", contextSentence: "1 > 0" })],
        DECKS,
      ),
    );
    expect(row).toBe("a&lt;b\tx &amp; y<br><br><small>1 &gt; 0</small>\tIELTS::Unit 1\treadingpro");
  });

  it("quotes values containing quotes or starting like a comment", () => {
    const [row] = rows(
      buildAnkiText([item({ term: "#tag", translation: 'nói "chào"', contextSentence: null })], DECKS),
    );
    expect(row.split("\t").slice(0, 2)).toEqual(['"#tag"', '"nói ""chào"" <i>(động từ)</i>"']);
  });

  it("names the file after the local date", () => {
    expect(ankiFileName(new Date(2026, 0, 5, 23, 0))).toBe("readingpro-vocabulary-2026-01-05.txt");
  });
});
