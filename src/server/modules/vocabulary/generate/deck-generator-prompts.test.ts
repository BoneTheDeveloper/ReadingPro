import { describe, expect, it } from "vitest";
import { buildDeckPrompt, normalizeGroups, type SelectedWord } from "./deck-generator-prompts";

const word = (term: string, extra: Partial<SelectedWord> = {}): SelectedWord => ({
  id: `id-${term}`,
  term,
  translation: `${term}-vi`,
  partofSpeech: "NOUN",
  contextSentence: null,
  contextTranslation: null,
  ...extra,
});

const answer = (ref: number, example = "", extra = {}) => ({
  ref,
  partofSpeech: "VERB" as const,
  example,
  exampleVi: example && "ví dụ",
  ...extra,
});

const summary = (groups: ReturnType<typeof normalizeGroups>) =>
  groups.map((g) => [g.name, g.items.map((i) => i.term)]);

describe("buildDeckPrompt", () => {
  it("sends short refs and says which words have a sentence", () => {
    const { prompt } = buildDeckPrompt([word("gate"), word("run", { contextSentence: "I run." })], "Travel");

    expect(JSON.parse(prompt)).toEqual({
      deck: "Travel",
      words: [
        { ref: 1, term: "gate", meaning: "gate-vi", partofSpeech: "NOUN", hasSentence: false },
        { ref: 2, term: "run", meaning: "run-vi", partofSpeech: "NOUN", hasSentence: true },
      ],
    });
  });
});

describe("normalizeGroups", () => {
  const words = [word("gate"), word("ticket"), word("run")];

  it("keeps every word exactly once whatever refs come back", () => {
    const groups = normalizeGroups(
      { groups: [{ name: "Airport", items: [answer(1), answer(9), answer(1)] }, { name: "Other", items: [answer(1), answer(2)] }] },
      words,
    );

    expect(summary(groups)).toEqual([
      ["Airport", ["gate"]],
      ["Other", ["ticket"]],
      ["Khác", ["run"]],
    ]);
  });

  it("keeps an example only when it contains the term", () => {
    const [group] = normalizeGroups(
      {
        groups: [
          {
            name: "A",
            items: [answer(1, "Go to the gates now."), answer(2, "Nothing relevant."), answer(3, "")],
          },
        ],
      },
      words,
    );

    expect(group.items.map((i) => [i.contextSentence, i.contextTranslation, i.generated])).toEqual([
      ["Go to the gates now.", "ví dụ", true],
      [null, null, false],
      [null, null, false],
    ]);
  });

  it("never replaces an existing sentence or a known part of speech", () => {
    const [group] = normalizeGroups(
      { groups: [{ name: "A", items: [answer(1, "A new gate."), answer(2)] }] },
      [word("gate", { contextSentence: "The old gate." }), word("fly", { partofSpeech: "OTHER" })],
    );

    expect(group.items[0]).toMatchObject({ contextSentence: "The old gate.", generated: false, partofSpeech: "NOUN" });
    expect(group.items[1].partofSpeech).toBe("VERB");
  });

  it("cleans names to fit a set and merges groups of the same name", () => {
    const groups = normalizeGroups(
      {
        groups: [
          { name: "At::the airport", items: [answer(1)] },
          { name: "at the AIRPORT", items: [answer(2)] },
          { name: "x".repeat(80), items: [answer(3)] },
        ],
      },
      words,
    );

    expect(groups.map((g) => g.name)).toEqual(["At the airport", "x".repeat(60)]);
    expect(groups[0].items).toHaveLength(2);
  });

  it("returns at most five groups", () => {
    const many = Array.from({ length: 7 }, (_, i) => word(`w${i}`));
    const groups = normalizeGroups(
      { groups: many.slice(0, 6).map((_, i) => ({ name: `G${i}`, items: [answer(i + 1)] })) },
      many,
    );

    expect(summary(groups)).toEqual([
      ["G0", ["w0"]],
      ["G1", ["w1"]],
      ["G2", ["w2"]],
      ["G3", ["w3"]],
      ["Khác", ["w6", "w4", "w5"]],
    ]);
  });
});
