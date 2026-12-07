import { describe, expect, it } from "vitest";
import { buildAnkiText } from "./export-decks";
import { flattenDeckPath } from "@/shared/vocabulary/deck-name";
import { parseAnkiText } from "./import-anki";

const DECKS = new Map([
  ["root", "IELTS"],
  ["unit", "IELTS::Unit 1"],
]);

describe("parseAnkiText", () => {
  it("round-trips a ReadingPro export exactly", () => {
    const items = [
      {
        term: "delay",
        translation: "trì hoãn",
        partofSpeech: "VERB" as const,
        contextSentence: "The flight was delayed.",
        vocabularySetId: "unit",
        noteType: "cloze" as const,
      },
      {
        term: "#harbour <x>",
        translation: 'bến "cảng" & <lớn> (rộng)',
        partofSpeech: "NOUN" as const,
        contextSentence: 'He said: "The #harbour <x> is calm" & left.',
        vocabularySetId: "root",
        noteType: "basic_typing" as const,
      },
      {
        term: "sun",
        translation: "mặt trời",
        partofSpeech: "NOUN" as const,
        contextSentence: null,
        vocabularySetId: "root",
        noteType: "basic" as const,
      },
    ];

    const { rows, skipped } = parseAnkiText(buildAnkiText(items, DECKS));

    expect(skipped).toEqual([]);
    expect(rows).toEqual(
      items.map(({ vocabularySetId, contextSentence, ...item }) => ({
        ...item,
        ...(contextSentence && { contextSentence }),
        deckName: flattenDeckPath(DECKS.get(vocabularySetId)!),
      })),
    );
  });

  it("reads Anki's reversed types as Basic: a word has one card", () => {
    const text = [
      "#separator:tab",
      "#notetype column:1",
      "Basic (and reversed card)\tcalm\tbình yên",
      "Basic (optional reversed card)\tsun\tmặt trời\ty",
    ].join("\n");
    expect(parseAnkiText(text).rows.map((row) => [row.term, row.translation, row.noteType])).toEqual([
      ["calm", "bình yên", "basic"],
      ["sun", "mặt trời", "basic"],
    ]);
  });

  it("reads an Anki export with guid, notetype, deck and tags columns", () => {
    const text = [
      "#separator:tab",
      "#html:true",
      "#guid column:1",
      "#notetype column:2",
      "#deck column:3",
      "#tags column:6",
      "dPz-B*{Nd,\tBasic\tTravel::Airport\tboarding pass\tthẻ lên máy bay\ta",
      'y2%vl([98w\tBasic\tTravel::Airport\tgate\t"cổng ""ra"" máy bay<br>dòng hai &amp; <b>đậm</b>"\t',
      'GyG{}j^]A.\tBasic\tDefault\tlayover\t"quá cảnh',
      'xuống dòng"\tx y',
      "",
    ].join("\n");

    expect(parseAnkiText(text)).toEqual({
      skipped: [],
      rows: [
        { term: "boarding pass", translation: "thẻ lên máy bay", partofSpeech: "OTHER", deckName: "Travel - Airport", noteType: "basic" },
        { term: "gate", translation: 'cổng "ra" máy bay dòng hai & đậm', partofSpeech: "OTHER", deckName: "Travel - Airport", noteType: "basic" },
        { term: "layover", translation: "quá cảnh xuống dòng", partofSpeech: "OTHER", deckName: "Default", noteType: "basic" },
      ],
    });
  });

  it("reads an Anki cloze note and skips one whose sentence lost the word", () => {
    const text = [
      "#separator:tab",
      "#html:true",
      "#notetype column:1",
      "Cloze\tWe {{c1::left::verb}} early.\tđi",
      "Cloze\tNo deletion here.\tx",
      "Basic (type in the answer)\tmặt trời\tsun",
    ].join("\n");

    expect(parseAnkiText(text)).toEqual({
      rows: [
        { term: "left", translation: "đi", partofSpeech: "OTHER", contextSentence: "We left early.", noteType: "cloze" },
        { term: "sun", translation: "mặt trời", partofSpeech: "OTHER", noteType: "basic_typing" },
      ],
      skipped: [{ line: 5, reason: "import.missing_term" }],
    });
  });

  it("reads the deck column when it comes first", () => {
    const { rows } = parseAnkiText("#separator:tab\n#html:true\n#deck column:1\n#tags column:4\nA::B\tsun\tmặt trời\tt\n");
    expect(rows).toEqual([{ term: "sun", translation: "mặt trời", partofSpeech: "OTHER", deckName: "A - B" }]);
  });

  it("sniffs the separator and unquotes CSV without any header", () => {
    expect(parseAnkiText('"look, see",nhìn\r\nsun,"mặt ""trời"""\r\n').rows).toEqual([
      { term: "look, see", translation: "nhìn", partofSpeech: "OTHER" },
      { term: "sun", translation: 'mặt "trời"', partofSpeech: "OTHER" },
    ]);
    expect(parseAnkiText("﻿sun;mặt trời").rows).toHaveLength(1);
  });

  it("keeps a comma file comma separated when a meaning holds a semicolon", () => {
    expect(parseAnkiText("delay,trì hoãn; chậm trễ\ncancel,huỷ").rows.map((r) => [r.term, r.translation])).toEqual([
      ["delay", "trì hoãn; chậm trễ"],
      ["cancel", "huỷ"],
    ]);
    expect(parseAnkiText("sun;mặt trời, nắng").rows[0]).toMatchObject({ term: "sun", translation: "mặt trời, nắng" });
  });

  it("reads an unmatched or partial quote as text, keeping the later rows", () => {
    const { rows } = parseAnkiText('say\t"nói\nrun\tchạy\nhello\t"hello" nghĩa là chào');

    expect(rows.map((r) => r.translation)).toEqual(['"nói', "chạy", '"hello" nghĩa là chào']);
  });

  it("treats an unknown part-of-speech label as other", () => {
    const { rows } = parseAnkiText("#html:true\nsun\tmặt trời <i>(thán từ)</i>");
    expect(rows).toEqual([{ term: "sun", translation: "mặt trời", partofSpeech: "OTHER" }]);
  });

  it("reports empty, oversized and badly decked rows with their line", () => {
    const text = [
      "#separator:tab",
      "#html:true",
      "#deck column:3",
      "ok\tổn\tA",
      "\tnghĩa\tA",
      "word\t<br>\tA",
      `${"x".repeat(81)}\tnghĩa\tA`,
      `word\t${"x".repeat(201)}\tA`,
      `word\tnghĩa<br><br><small>${"x".repeat(1001)}</small>\tA`,
      "word\tnghĩa\t::",
    ].join("\n");

    const { rows, skipped } = parseAnkiText(text);

    expect(rows).toHaveLength(1);
    expect(skipped).toEqual([
      { line: 5, reason: "import.missing_term" },
      { line: 6, reason: "import.missing_translation" },
      { line: 7, reason: "import.term_too_long" },
      { line: 8, reason: "import.translation_too_long" },
      { line: 9, reason: "import.sentence_too_long" },
      { line: 10, reason: "import.invalid_deck" },
    ]);
  });
});
