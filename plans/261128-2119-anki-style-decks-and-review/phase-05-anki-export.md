---
phase: 5
title: "Phase 5: Anki export"
status: completed
priority: P2
effort: "2h"
dependencies: [2]
---

# Phase 5: Anki export

## Overview

"Xuất" downloads a text file Anki imports without a column-mapping step.
Generated on the client from data already loaded; no new endpoint.

## Files

- Create `src/client/features/vocabulary/lib/export-anki.ts` (+ `export-anki.test.ts`)
- Modify `src/client/features/vocabulary/components/vocabulary-list.tsx` (wire the button)

## Format

Anki's text import reads header lines starting with `#`
([manual: Text files](https://docs.ankiweb.net/importing/text-files.html)):

```text
#separator:tab
#html:true
#notetype:Basic
#deck column:3
#tags column:4
delay	trì hoãn <i>(động từ)</i><br><br><small>The flight was <b>delayed</b>.</small>	IELTS::Unit 1	readingpro
```

- Front = term. Back = translation, Vietnamese part of speech, and the context
  sentence with the word bolded. Deck = the item's deck `path`. Tag = `readingpro`.
- Tab separator avoids quoting commas in sentences; tabs and newlines inside
  values are replaced by spaces; `<`, `>`, `&` are HTML-escaped.
- The back must keep exactly this shape and reuse one shared part-of-speech
  label map, because phase 8 parses it back.
- Exports the currently filtered list (status filter and search).
- File name `readingpro-vocabulary-YYYY-MM-DD.txt`, UTF-8.

## Tests

Unit test `export-anki.ts`: header lines, escaping, deck path, context bolding,
missing context sentence.

## Validation

`pnpm test src/client/features/vocabulary`; import the file into Anki desktop
and confirm cards land in the right nested decks without a mapping step.
