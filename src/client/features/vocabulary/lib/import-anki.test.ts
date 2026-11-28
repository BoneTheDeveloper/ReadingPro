import { describe, expect, it } from "vitest";
import { buildAnkiText } from "./export-anki";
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
      },
      {
        term: "#harbour <x>",
        translation: 'bến "cảng" & <lớn> (rộng)',
        partofSpeech: "NOUN" as const,
        contextSentence: 'He said: "The #harbour <x> is calm" & left.',
        vocabularySetId: "root",
      },
      { term: "calm", translation: "bình yên", partofSpeech: "OTHER" as const, contextSentence: null, vocabularySetId: "root" },
    ];

    const { rows, skipped } = parseAnkiText(buildAnkiText(items, DECKS));

    expect(skipped).toEqual([]);
    expect(rows).toEqual(
      items.map(({ vocabularySetId, contextSentence, ...item }) => ({
        ...item,
        ...(contextSentence && { contextSentence }),
        deckPath: DECKS.get(vocabularySetId),
      })),
    );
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
        { term: "boarding pass", translation: "thẻ lên máy bay", partofSpeech: "OTHER", deckPath: "Travel::Airport" },
        { term: "gate", translation: 'cổng "ra" máy bay dòng hai & đậm', partofSpeech: "OTHER", deckPath: "Travel::Airport" },
        { term: "layover", translation: "quá cảnh xuống dòng", partofSpeech: "OTHER", deckPath: "Default" },
      ],
    });
  });

  it("reads the deck column when it comes first", () => {
    const { rows } = parseAnkiText("#separator:tab\n#html:true\n#deck column:1\n#tags column:4\nA::B\tsun\tmặt trời\tt\n");
    expect(rows).toEqual([{ term: "sun", translation: "mặt trời", partofSpeech: "OTHER", deckPath: "A::B" }]);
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
      "word\tnghĩa\tA::::B",
      "word\tnghĩa\t1::2::3::4::5::6",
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
      { line: 11, reason: "import.invalid_deck" },
    ]);
  });
});
