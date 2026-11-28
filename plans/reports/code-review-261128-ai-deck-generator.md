# Code review: AI deck generator

Scope: `bone/feat/anki-style-decks...bone/feat/ai-deck-generator`. Static review with the
`code-review` skill, then each finding re-read against the source. No tests, app, database
or model calls were run.

"Verified" means the failing path was traced in the code, not reproduced at runtime.

No critical or high findings.

## Medium

### 1. A failed or cancelled "Tạo lại" discards the preview already paid for
`src/client/features/vocabulary/components/generate-deck-dialog.tsx:58` (`generate`), `:66` (`cancel`), `:81`

- Scenario: a Pro user has a good preview and presses "Tạo lại". The model call returns 502,
  or the user presses "Huỷ". The dialog falls back to the empty form. The first preview cannot
  be saved, and getting another costs a further `set_generate` unit.
- Status: verified in app code (`preview.data` is the only copy; `cancel` calls
  `preview.reset()`). That `mutate` clears `data` is React Query v5 behaviour taken from
  knowledge of the library, not read from `node_modules`.
- Fix: keep the last successful preview in component state, replace it only on success, and
  show a retry error above it.

## Low

### 2. An AI sentence can look like a quote from a passage
`src/client/features/vocabulary/components/review-card.tsx:114-121`

- Scenario: a word saved with a `passageId` but no sentence gets a generated example. Review
  prints it directly above "Từ bài đọc: <title>" with no AI marker. `contextGenerated` is
  stored but is not part of the review card schema.
- Status: verified that the schema and save path allow this state (`passageId` and
  `contextSentence` are independently optional). How often real words are in it is not checked.
- Fix: send the flag to the card, then mark the sentence or reword the passage link.

### 3. Saving can create sets whose names differ only by case
`src/server/modules/vocabulary/generate/deck-generator-service.ts:98-100`

- Scenario: `Daily::Travel` exists and a later run's model answers `travel`, or the user types
  `daily`. `findOrCreateSet` and the V6 unique index compare exactly, so a second set appears.
  The preview itself merges group names case-insensitively
  (`deck-generator-prompts.ts:111`).
- Status: verified.
- Fix: match existing sibling names case-insensitively on this save path.

### 4. "Tự động" cannot be unticked
`src/client/features/vocabulary/components/create-deck-dialog.tsx:41`

- Scenario: a Pro user ticks it by mistake. The dialog is replaced by `GenerateDeckDialog`,
  which has no way back, so the user must close it and type the name again.
- Status: verified.
- Fix: pass an `onBack` that clears `auto` and keeps the name.

### 5. Free users can get the wrong error from the preview API
`src/server/modules/vocabulary/generate/deck-generator-service.ts:47-58`

- Scenario: a Free account with fewer than 2 due or new words calls
  `/api/vocabulary-set/generate/preview` and gets 422 `too_few_words`, not
  `plan.pro_required`. The default set may also be created first. The dialog does not offer
  the generator to Free users, so only direct API calls are affected.
- Status: verified.
- Fix: check `getUserTier` first, as confirm does; keep `consumeQuota` where it is.

### 6. The API accepts sizes below the documented minimum
`src/shared/vocabulary/set-schema.ts:85`

- Scenario: `size: 1` passes validation (UI and docs say 5 to 50). The selection can never
  reach `MIN_WORDS` (2), so the answer is `too_few_words` even with 100 new words.
- Status: verified.
- Fix: `.min(5)`, sharing the constant with the dialog's `SIZE_MIN`.

### 7. Cancelling logs a mutation error
`src/client/lib/query-client.ts:51-52`, triggered by `set-mutations.ts` preview mutation

- Scenario: "Huỷ" or closing the dialog rejects with `AbortError`, which is not an
  `ApiError`. `meta.silent` stops the toast but `console.error("[mutation error]")` still runs.
- Status: verified in app code; not observed in a browser.
- Fix: return early for `AbortError`.

### 8. Stray punctuation when the quota is not loaded
`src/client/features/vocabulary/components/generate-deck-dialog.tsx:84`

- Scenario: the subscription status query has failed or not returned while a preview is
  shown. `quotaText` is empty and the line ends in ". .".
- Status: verified (cosmetic).

## Departures from the plan

Checked for correctness; no defect found.

- Flat one-entry-per-word output and numeric refs: `normalizeGroups` handles unknown,
  repeated and missing refs and more than five groups, and places every word once.
- Every word asks for an example: unneeded ones are discarded, and the update only fills an
  empty sentence.
- Confirm requires Pro: consistent with the preview's entitlement.
- 5xx AppErrors keep their reason: message and details stay generic; unknown errors still
  answer `internal`.

## Unresolved questions

- Finding 3: should set names be case-insensitive everywhere? Manual create has the same
  exact-match index.

## Resolution (2026-11-28)

Findings 1, 2 and 4 to 8 are fixed on this branch. Finding 3 (set names that differ only in case)
is left as is: manual creation matches exactly too, so changing it belongs to all of set naming.
