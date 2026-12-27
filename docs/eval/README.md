# AI evals

Evals run the app's real prompts against hand-written cases, one JSON
file per case, using [Evalite](https://v1.evalite.dev/). Code checks and an LLM
judge score each output, one score per criterion with its reason. Evals call
real models through AI Gateway, so they need `AI_GATEWAY_API_KEY` and cost
money. They need no database and are not part of `pnpm test`.

The cases are written out for review in this folder, one page per suite: [passage](passage.md),
[questions](questions.md), [flashcards](flashcards.md), [quiz](quiz.md),
[translate](translate.md) and [chat](chat.md). The JSON files are what runs, so a case
changed on a page must be changed in its JSON file too.

| Suite | Cases | Judged by |
|---|---|---|
| `evals/suites/passage` | 11 | difficulty kept, fluency, faithfulness, tone, task requirements |
| `evals/suites/questions` | 12 question sets | one score per question: source faithfulness, answer correctness, difficulty |
| `evals/suites/flashcards` | 6 decks | one score per card: fronts and examples from the passage, meaning correctness, no sentence fragments |
| `evals/suites/quiz` | 7 word lists | one score per question: cloze format, answer correctness, explanation correctness |
| `evals/suites/translate` | 15 words | code only: meaning, lemma and part-of-speech accuracy |
| `evals/suites/chat` | 5 questions | faithfulness, answer relevancy, language match |

## Folders

```
evals/suites/     one folder per AI feature, see below
evals/lib/        code every suite shares
evals/fixtures/   passages that several cases share
evals/report.ts   prints the results of a finished run
```

Every suite has the same four parts:

```
<suite>.eval.ts    connects the parts below and runs a case
scorers.ts         the criteria of this suite
variants.ts        the prompts and models to compare
cases/             one JSON file per case, and schema.ts that validates them
```

Code goes in `evals/lib/` only when at least two suites use it.

## Terms

| Term | Meaning |
|---|---|
| Case | One input, with what is expected of it |
| Variant | One prompt or model setup; `app` is what users get today |
| Scorer | One criterion. `by` names who grades it: `code`, `haiku` or `harness` |
| Judge | The AI behind a `haiku` or `harness` scorer |
| Pass rate | The share of scored items that pass |

## Rules for scorers

- A scorer measures one thing. Use code when code can decide it.
- An output with several parts (questions, cards) is scored part by part. A passage or a chat
  answer is scored as a whole.
- Every score comes with its reason. A judge may answer UNKNOWN; that item is left out of the
  pass rate.
- Each `haiku` or `harness` scorer makes its own call. The exceptions are `passage` and `chat`,
  where one Haiku call grades all criteria to save cost.

## Run them

```bash
pnpm eval                # every suite
pnpm eval chat           # one suite
pnpm eval:report         # pass rates per scorer, from the latest run
```

To narrow or repeat a run, put options in front, for example
`EVAL_CASE=bees-medium-mixed EVAL_TRIALS=3 pnpm eval questions`:

| Option | Effect |
|---|---|
| `EVAL_CASE` | Only these cases |
| `EVAL_SCORER` | Only these scorers |
| `EVAL_VARIANT` | Only these prompts |
| `EVAL_TRIALS` | How many samples of each case; the default is 1 |
| `EVAL_NO_CACHE=1` | Ignore the cache and pay for every call |
| `EVAL_JUDGE=harness` | Your signed-in Claude Code replaces Haiku as the judge |

The first three take several names separated by commas.

`pnpm eval:report` has its own options: `--group difficulty` splits the rates by a case option,
`--sheet` writes 30 questions to grade by hand, and `--human` compares your grades with the
grader's. `pnpm eval:ui` runs every suite, then shows the results on http://localhost:3006.

## Add a case, scorer or prompt

A case is a JSON file in its suite's `cases/` folder; passages that several cases share are in
`evals/fixtures/passages/`. A scorer is an object in `scorers.ts`: its name, who grades it, and a
function that scores each item. `harness` scorers run in your signed-in Claude Code, twice
independently, and count toward your Claude plan's limits. Their answers are kept in
`evals/.harness-cache/`.

### Variants

A variant is a name and an `input` with the values it changes, written out in full. Anything
left out keeps the app's value. Name it after the one thing it changes. For example, in
`evals/suites/quiz/variants.ts`:

```ts
export const variants: Variant<QuizWord[]>[] = [
  appVariant, // what users get today
  { name: "haiku-5.5", input: { model: "anthropic/claude-haiku-5.5" } },
  { name: "shorter prompt", input: { instructions: (words) => `Write ${words.length} questions. ...` } },
];
```

| Field of `input` | Value |
|---|---|
| `model` | A model id in AI Gateway |
| `temperature` | A number; some models ignore it |
| `instructions` | A function that returns the whole system prompt for the case |

Every variant runs on every case, and the terminal prints a table of passes per variant. The
cases, output schema and clean-up code stay the app's own.

## Cache

Answers are cached in `evals/.evalite.db`, next to the run history:

- The repeats of one run (`EVAL_TRIALS=3`) are different samples.
- Running the same command again returns those same samples, for free. Only a
  changed prompt, model or setting calls the model, so a new variant costs only
  its own calls.
- `EVAL_NO_CACHE=1` samples everything again, judge included. Use it to check
  that a result was not luck before adopting a prompt. Its answers are not
  reused by later runs.

## After changing a prompt or model

1. Add it as a variant in the suite's `variants.ts`. Once it is chosen, move it into the
   app's code and delete the variant.
2. Run once while working, and with `EVAL_TRIALS=3` before choosing a setup.
   Confirm the choice with `EVAL_NO_CACHE=1 EVAL_TRIALS=3`.
3. Compare scores, cost and time. Each case has time and cost columns, and the
   terminal prints one summary line per variant.
4. Open the failed cases and read the reasons before deciding. The judge can be
   wrong.
5. When the app produces a bad output, write a new case for it by hand, without
   user data.

## Run history

Every model call is traced with its prompt, output, tokens and time. Runs are
kept in `evals/.evalite.db` (not committed), and the UI's History tab compares a
run with earlier ones. A cached call shows its original cost marked `(cached)`.

Evalite is archived and pinned at `1.0.0-beta.16`. Cases and scorers do
not import it (only `evals/lib/suite.ts` and `evals/lib/usage.ts` do), so they
can move to another runner.
