---
phase: 6
title: "Phase 6: Review screen"
status: completed
priority: P2
effort: "6h"
dependencies: [2]
---

# Phase 6: Review screen

## Overview

Make the review screen feel like a study tool: live counters, keyboard control,
a cloze front built from the context sentence, pronunciation, coloured rating
buttons and a real summary.

## Files

- Modify `src/client/features/vocabulary/components/{review-page,review-card}.tsx`
- Create `src/client/features/vocabulary/lib/cloze.ts` (+ `cloze.test.ts`)
- Create `src/client/features/vocabulary/lib/speak.ts`

## Steps

1. **Counters**: above the card, show Mới / Đang học / Đến hạn computed from the
   queue (`status` NEW, LEARNING+RELEARNING, REVIEW), with the current card's
   group underlined, plus a thin progress bar (rated / (rated + queue)).
2. **Shortcuts**: Space or Enter flips; 1–4 rate when flipped; ignored while a
   rating is pending or focus is in an input. Show the key on each button.
3. **Cloze front** (`cloze.ts`): when `contextSentence` contains the term
   (case-insensitive, whole word, allowing common suffixes like `-s`, `-ed`,
   `-ing`), the front shows the sentence with the match replaced by `____` and
   the part of speech; otherwise the front shows the term as today. The back
   always shows term, translation and the full sentence with the match bolded.
4. **Speak** (`speak.ts`): `speechSynthesis` with an `en-US` voice; speaker
   button on the card and key `R`. Hidden when the API is missing.
5. **Rating buttons**: tinted background per rating (danger, amber, success,
   indigo at ~10% mix), solid on hover; keep the interval line.
6. **Flip transition**: short fade/slide on the answer area; respect
   `prefers-reduced-motion`.
7. **Summary**: count ratings by grade in client state during the session; show
   totals per grade, time spent (sum of `durationMs`), and buttons
   "Ôn tiếp bộ khác" and "Về trang từ vựng".

## Tests

`cloze.test.ts`: exact match, case, suffixes, term absent, multi-word phrase.

## Validation

`pnpm test src/client/features/vocabulary/lib`, `pnpm typecheck`, `pnpm lint`;
manual run of a 10-card session using only the keyboard.
