import { describe, expect, it } from "vitest";
import { buildAnkiText, exportFileName } from "./export-decks";

const DECKS = new Map([["s1", "IELTS::Unit 1"]]);

const item = (extra: Partial<Parameters<typeof buildAnkiText>[0][number]> = {}) => ({
  term: "delay",
  translation: "trì hoãn",
  partofSpeech: "VERB" as const,
  contextSentence: "The flight was delayed.",
  vocabularySetId: "s1",
  noteType: "basic" as const,
  ...extra,
});

const rows = (text: string) => text.trimEnd().split("\n").slice(5);
const PREFIX = "Basic\tIELTS::Unit 1\treadingpro\t";

describe("buildAnkiText", () => {
  it("starts with the headers Anki needs", () => {
    expect(buildAnkiText([], DECKS)).toBe(
      "#separator:tab\n#html:true\n#notetype column:1\n#deck column:2\n#tags column:3\n",
    );
  });

  it("writes note type, deck path, tag, term and back, with the word bolded in its sentence", () => {
    expect(rows(buildAnkiText([item()], DECKS))).toEqual([
      `${PREFIX}delay\ttrì hoãn <i>(động từ)</i><br><br><small>The flight was <b>delayed</b>.</small>`,
    ]);
  });

  it("writes each note type's fields the way Anki's own note type has them", () => {
    const sentence = "<small>The flight was <b>delayed</b>.</small>";
    const write = (extra: Parameters<typeof item>[0]) => rows(buildAnkiText([item(extra)], DECKS))[0].split("\t");

    expect(write({ noteType: "basic_typing" }).slice(0, 1)).toEqual(["Basic (type in the answer)"]);
    expect(write({ noteType: "basic_typing" }).slice(3)).toEqual([`trì hoãn <i>(động từ)</i><br><br>${sentence}`, "delay"]);
    expect(write({ noteType: "cloze" })).toEqual([
      "Cloze",
      "IELTS::Unit 1",
      "readingpro",
      "The flight was {{c1::delayed}}.",
      "<b>delay</b>: trì hoãn <i>(động từ)</i>",
    ]);
  });

  it("leaves out a missing part of speech and sentence", () => {
    expect(rows(buildAnkiText([item({ partofSpeech: "OTHER", contextSentence: null })], DECKS))).toEqual([
      `${PREFIX}delay\ttrì hoãn`,
    ]);
  });

  it("escapes HTML and keeps tabs and newlines out of values", () => {
    const [row] = rows(
      buildAnkiText(
        [item({ term: "a<b", translation: "x\t&\ny", partofSpeech: "OTHER", contextSentence: "1 > 0" })],
        DECKS,
      ),
    );
    expect(row).toBe(`${PREFIX}a&lt;b\tx &amp; y<br><br><small>1 &gt; 0</small>`);
  });

  it("quotes values containing quotes or starting like a comment", () => {
    const [row] = rows(
      buildAnkiText([item({ term: "#tag", translation: 'nói "chào"', contextSentence: null })], DECKS),
    );
    expect(row.split("\t").slice(3)).toEqual(['"#tag"', '"nói ""chào"" <i>(động từ)</i>"']);
  });

  it("names the file after the app, the set and the day, keeping the Vietnamese", () => {
    const date = new Date(2026, 0, 5, 23, 0);

    expect(exportFileName(date, "Mặc định")).toBe("ReadingPro - Mặc định (05-01-2026).txt");
    expect(exportFileName(date)).toBe("ReadingPro - Tất cả bộ (05-01-2026).txt");
    expect(exportFileName(date, 'IELTS / "Đọc": 1?')).toBe("ReadingPro - IELTS Đọc 1 (05-01-2026).txt");
    expect(exportFileName(date, "???")).toBe("ReadingPro - Bộ từ (05-01-2026).txt");
  });
});
