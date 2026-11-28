---
phase: 8
title: "Phase 8: Import in the export format"
status: completed
priority: P2
effort: "6h"
dependencies: [2, 3, 5]
---

# Phase 8: Import in the export format

## Overview

"Nhập" reads the same Anki text format that phase 5 writes, so a ReadingPro
export round-trips exactly, and a "Notes in Plain Text" export from Anki itself
(Basic note type) also imports. Decks named in the file are created as a tree.

## Files

- Create `src/client/features/vocabulary/lib/import-anki.ts` (+ `import-anki.test.ts`), the parser
- Create `src/client/features/vocabulary/components/import-dialog.tsx`
- Modify `src/client/features/vocabulary/components/vocabulary-list.tsx` (button next to "Xuất")
- Modify `src/client/features/vocabulary/api/mutations.ts`
- Modify `src/shared/vocabulary/schema.ts` (import request and response schemas)
- Create `src/server/modules/vocabulary/items/vocabulary-import-service.ts` (+ test)
- Modify `src/server/modules/vocabulary/items/vocabulary-item-routes.ts` (`POST /api/vocabulary/import`)
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-repository.ts` (find-or-create a deck by path)

## Parsing (client)

1. Header lines starting with `#` are read until the first data line:
   `separator` (`tab`, `comma`, `semicolon`, `pipe`, or a literal character),
   `html`, `deck column`, `tags column`, `notetype` (accepted, ignored).
   With no `separator` header, sniff tab, then semicolon, then comma on the first data line.
2. Fields are split with CSV quoting rules (double quotes, `""` escape).
3. Field 1 is the term. Field 2 is the back.
4. Back decoding when `html:true`:
   - ReadingPro shape (phase 5): `translation <i>(pos)</i><br><br><small>sentence</small>`.
     Read translation, map the Vietnamese part-of-speech label back to the
     enum, and strip `<b>` from the sentence to get `contextSentence`.
   - Any other HTML: strip tags, decode entities, translation = result,
     part of speech `OTHER`, no context sentence.
5. Deck: the `deck column` value (`A::B::C`), else the deck the user picked in the dialog.
6. Rows with an empty term or back, or longer than the schema limits (80 / 200 /
   1000), are reported as skipped with their line number. The parser is pure and fully unit tested.

To make the round trip exact, phase 5 must write the back in exactly the shape
in step 4 and use the same part-of-speech labels (export one shared label map
from `lib/` instead of duplicating `POS_LABEL`).

## Dialog flow

1. Pick a `.txt`, `.tsv` or `.csv` file (max 2 MB, max 2,000 rows).
2. Preview: first 20 rows as term / translation / deck, counts of valid and
   skipped rows with reasons, a target-deck picker used when the file has no
   deck column, and a duplicate option:
   **Bỏ qua từ trùng** (default) or **Vẫn thêm**.
3. "Nhập" sends the parsed rows in one request. Show the result: created,
   duplicates skipped, decks created, rows rejected.

## API

`POST /api/vocabulary/import`

```ts
{
  rows: Array<{ term; translation; partofSpeech; contextSentence?; deckPath?: string }>; // max 2000
  defaultSetId?: uuid;          // used when a row has no deckPath
  duplicates: "skip" | "allow";
}
→ { created: number; skippedDuplicates: number; decksCreated: string[] }
```

- Rows are validated with the same `TermSchema` / `TranslationSchema` (export them from `src/shared/vocabulary/schema.ts`; today they are module-private) as a single save,
  so normalization and duplicate rules match phase 3.
- One transaction: resolve every distinct `deckPath` by walking `::` segments
  and creating missing decks under the right parent (sibling-name uniqueness
  from V6), then load existing (term, translation) pairs for the user once and
  insert the rest with a multi-row `INSERT`. Duplicates inside the file itself
  count as duplicates too.
- Imported words start as `NEW` with no schedule. Schedules are never imported.
- `deckPath` segments are trimmed, limited to 60 characters each and 5 levels.
- Imported words count against no quota. Revisit if the free plan gains a word limit.

## Tests

- Parser: ReadingPro round trip (export then parse gives the same rows), real Anki
  export with `#separator:tab` and a deck column, comma CSV with quotes, missing
  header, unknown part-of-speech label, oversized and empty rows.
- Service: creates nested decks once, skips duplicates against the DB and within
  the file, `allow` creates them, a row for another user's `defaultSetId` is rejected.

## Validation

`pnpm test src/client/features/vocabulary/lib src/server/modules/vocabulary/items`,
`pnpm typecheck`; manually export, delete a deck, import the file and see the
deck tree and words return. Also import a file exported from Anki desktop.
