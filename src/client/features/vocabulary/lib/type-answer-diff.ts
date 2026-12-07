/* Compares a typed answer with the right one character by character, the way
   Anki's "type in the answer" does: the learner still rates the card. */

type DiffPart = { text: string; ok: boolean };

export type TypedComparison = {
  exact: boolean;
  /** What was typed: `ok` false marks a wrong character. */
  typed: DiffPart[];
  /** The answer: `ok` false marks a character that was not typed. */
  expected: DiffPart[];
};

const fold = (char: string) => char.toLocaleLowerCase("en");

/** Runs of characters with the same flag, joined. */
function group(chars: string[], flags: boolean[]): DiffPart[] {
  const parts: DiffPart[] = [];
  chars.forEach((char, index) => {
    const last = parts.at(-1);
    if (last && last.ok === flags[index]) last.text += char;
    else parts.push({ text: char, ok: flags[index] });
  });
  return parts;
}

/** Case and surrounding spaces do not count; the longest common subsequence decides the rest. */
export function compareTyped(input: string, answer: string): TypedComparison {
  const typed = [...input.trim().replace(/\s+/g, " ")];
  const expected = [...answer.trim()];
  const table = Array.from({ length: typed.length + 1 }, () => new Array<number>(expected.length + 1).fill(0));
  for (let i = typed.length - 1; i >= 0; i--) {
    for (let j = expected.length - 1; j >= 0; j--) {
      table[i][j] =
        fold(typed[i]) === fold(expected[j])
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const typedOk = typed.map(() => false);
  const expectedOk = expected.map(() => false);
  for (let i = 0, j = 0; i < typed.length && j < expected.length; ) {
    if (fold(typed[i]) === fold(expected[j])) {
      typedOk[i++] = true;
      expectedOk[j++] = true;
    } else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }

  return {
    exact: typed.length === expected.length && typedOk.every(Boolean),
    typed: group(typed, typedOk),
    expected: group(expected, expectedOk),
  };
}
