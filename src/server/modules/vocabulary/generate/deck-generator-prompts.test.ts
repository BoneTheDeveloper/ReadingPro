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

const answer = (ref: number, group: string, example = "") => ({
  ref,
  group,
  partofSpeech: "VERB" as const,
  example,
  exampleVi: example && "ví dụ",
});

const summary = (groups: ReturnType<typeof normalizeGroups>) =>
  groups.map((g) => [g.name, g.items.map((i) => i.term)]);

describe("buildDeckPrompt", () => {
  it("sends short refs and leaves out an unknown part of speech", () => {
    const { prompt } = buildDeckPrompt([word("gate"), word("run", { contextSentence: "I run.", partofSpeech: "OTHER" })], "Travel");

    expect(JSON.parse(prompt)).toEqual({
      deck: "Travel",
      words: [
        { ref: 1, term: "gate", meaning: "gate-vi", partofSpeech: "NOUN" },
        { ref: 2, term: "run", meaning: "run-vi" },
      ],
    });
  });
});

describe("normalizeGroups", () => {
  const words = [word("gate"), word("ticket"), word("run")];

  it("keeps every word exactly once whatever refs come back", () => {
    const groups = normalizeGroups(
      { words: [answer(1, "Airport"), answer(9, "Airport"), answer(1, "Airport"), answer(1, "Other"), answer(2, "Other")] },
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
      { words: [answer(1, "A", "Go to the gates now."), answer(2, "A", "Nothing relevant."), answer(3, "A")] },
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
      { words: [answer(1, "A", "A new gate."), answer(2, "A")] },
      [word("gate", { contextSentence: "The old gate." }), word("fly", { partofSpeech: "OTHER" })],
    );

    expect(group.items[0]).toMatchObject({ contextSentence: "The old gate.", generated: false, partofSpeech: "NOUN" });
    expect(group.items[1].partofSpeech).toBe("VERB");
  });

  it("cleans names to fit a set and merges groups of the same name", () => {
    const groups = normalizeGroups(
      { words: [answer(1, "At::the airport"), answer(2, "at the AIRPORT"), answer(3, "x".repeat(80))] },
      words,
    );

    expect(groups.map((g) => g.name)).toEqual(["At the airport", "x".repeat(60)]);
    expect(groups[0].items).toHaveLength(2);
  });

  it("drops a colon at either end of a name", () => {
    const groups = normalizeGroups({ words: [answer(1, ": Travel:"), answer(2, "Work :"), answer(3, ":")] }, words);

    expect(groups.map((g) => g.name)).toEqual(["Travel", "Work", "Khác"]);
  });

  it("returns at most five groups", () => {
    const many = Array.from({ length: 7 }, (_, i) => word(`w${i}`));
    const groups = normalizeGroups({ words: many.slice(0, 6).map((_, i) => answer(i + 1, `G${i}`)) }, many);

    expect(summary(groups)).toEqual([
      ["G0", ["w0"]],
      ["G1", ["w1"]],
      ["G2", ["w2"]],
      ["G3", ["w3"]],
      ["Khác", ["w6", "w4", "w5"]],
    ]);
  });
});
