# Code review: `main...bone/feat/anki-style-decks`

Date: 2026-11-28. Read-only review of the branch's own versions (`git show`).

**Sources:** a manual review plus the `code-review` skill run on the same diff. Each finding names its source.
The skill's findings were checked against the code before being merged; its severities were re-ranked.

**Not run:** tests, e2e, migrations, dev servers. Matching and tokenizing behaviour was checked by running
scratchpad copies of the dependency-free functions with Node. A hook blocks `node_modules`, so the full
import parser (which needs zod) was not executed.

## Findings, by severity

### 1. Medium: the picked set is lost when another meaning is tapped

`src/client/features/dictionary/components/save-meaning-form.tsx:42`; `word-lookup-panel.tsx:102`

The set choice is state inside `SaveMeaningForm` (`useDeckSelection`), and the form is keyed by `choice?.key`.
Tapping another meaning remounts it. The choice is stored only after a successful save, so the picker returns to
the last-used or default set. A user who picks `IELTS`, then taps a meaning, then saves, files the word elsewhere.

**Verified:** by reading the key, the hook and `writeLastDeck`; not run in a browser. Source: skill.

### 2. Medium: "Tự động" silently ignores the chosen parent set

`src/client/features/vocabulary/components/create-deck-dialog.tsx:45,75`

A Pro user picks "Thêm bộ con" on `IELTS`, ticks "Tự động" and presses "Tạo". The parent field is hidden,
`parentId` is not sent (the generate input has no such field), and the set is created at the top level. The words
move out of the default set and one generate quota unit is spent. Nothing says the parent was dropped.

**Verified:** by reading the component and `VocabularySetGenerateInputSchema`. Source: both.

### 3. Medium: a comma CSV with `;` in the first line is split on `;`

`src/client/features/vocabulary/lib/import-anki.ts:65-68`

The sniffer tries tab, then `;`, then `,`, and only looks for presence in the first line. A headerless `.csv`
(accepted by the file input) such as `delay,trì hoãn; chậm trễ` / `cancel,huỷ` is read with `;`. Row 1 becomes
term `delay,trì hoãn`, translation `chậm trễ`; row 2 has one field and is skipped for a missing translation.
`;` between meanings is common in Vietnamese glosses. If every line has one, all rows import corrupted, and only
the preview table reveals it.

**Verified:** ran `sniffSeparator` and `readRecords` on that input. Source: manual.

### 4. Medium: existing set names containing `::` are read as nesting

`db/migrations/V6__nested_decks_and_duplicate_words.sql:1`; `src/client/features/vocabulary/lib/deck-tree.ts:7-13`;
`components/vocabulary-set-dialog.tsx:66-68`

`main` accepts any set name up to 60 characters, and V6 does not rename names that contain `::`. A root set
`IELTS::old` is then indented and counted as a child of `IELTS` (so the delete dialog counts a subset that will
not be deleted), re-imports as a real nested set, and cannot have its daily limit saved until it is renamed.

**Verified:** by reading `main`'s schema and the branch code. Whether any stored name contains `::` was not
checked (no database queries). Source: skill.

### 5. Medium: the term matcher accepts unrelated words as inflections

`src/shared/vocabulary/term-match.ts:8` (used by `lib/cloze.ts` and `lib/export-anki.ts`)

`${word}d` and `${word}es` are added for every word, whatever its ending.

| Saved term | Also matched |
|---|---|
| `an` | `and` |
| `car` | `card` |
| `win` | `wind` |
| `plan` | `planes` |
| `not` | `notes` |
| `us` | `used` |

Saving `car` with the sentence "He paid by card." blanks `card` on the review front, bolds it on the back and in
the Anki export, and hides the speaker button. If the sentence holds both the real term and a false match, both
are blanked. Adding `d` only after a final `e` (and limiting `es` to sibilant or `o` endings) removes most cases.

**Verified:** ran `splitByTerm` on each pair. Source: both.

### 6. Medium: sets deeper than 5 levels export but cannot be imported back

`src/shared/vocabulary/import-schema.ts:8,11-15`; `src/server/modules/vocabulary/sets/vocabulary-set-service.ts:126`

Creating and moving sets has no depth limit; import rejects paths over 5 segments. A user who builds a 6-level
tree, presses "Xuất" and imports that file has every word in the deep set skipped as `import.invalid_deck`.
Anki files with deeper decks lose those rows the same way (that part is the documented limit; the gap is that the
app itself can produce such files).

**Verified:** by reading both paths; no depth check exists in create or `requireValidParent`. Source: both.

### 7. Medium: a field starting with an unmatched `"` swallows the rest of the file

`src/client/features/vocabulary/lib/import-anki.ts:95`

For `say<TAB>"nói` followed by `run<TAB>chạy` and `walk<TAB>đi bộ`, the tokenizer returns one record whose second
field holds all remaining lines. If that is under 200 characters, one word is imported with the other rows inside
its translation and nothing is reported as skipped. If longer, one "translation too long" line is reported and the
other rows vanish from the counts. Related: `say<TAB>"hello" nghĩa là chào` silently loses both quote marks.

This affects hand-made TSV/CSV files. The app's own export quotes such values correctly.

**Verified:** ran `readRecords` on both inputs. Source: both.

### 8. Low: set names that start or end with `:` break path handling

`src/shared/vocabulary/set-schema.ts:13`; `src/client/features/vocabulary/lib/deck-tree.ts:12`

Only `::` inside a name is rejected. With sets `A` and `A:` at the top level and `x` under `A:`, the child's path
is `A:::x`, which starts with `A::`. `descendantsOf(A)` therefore counts it as below `A`: the delete dialog's
subset count is wrong, the move picker excludes it, and `A` can show a collapse arrow it should not have. On
export and import, `Unit 1:::Verbs` splits into `Unit 1` and `:Verbs`, creating a different tree. Server-side
delete uses ids, so it does not remove the wrong data.

**Verified:** `split("::")` output run; the prefix match follows from the code. Source: both (edge colons).

### 9. Low: a duplicate warning can disappear, leaving the word silently unsaved

`src/client/features/vocabulary/api/mutations.ts:33`

The hook suppresses the toast for duplicates and relies on the originating form. If that form is gone when the
answer arrives (another meaning tapped, or the add-word dialog closed or reset), nothing tells the user that the
word was not saved. It needs a slow response and a quick click.

**Verified:** by reading; not reproduced. Source: skill.

### 10. Low: the set list may not fit a phone screen

`src/client/features/vocabulary/components/vocabulary-set-list.tsx:27,62,118`

Three `w-20` count columns and a `w-32` action column take about 400px with padding, inside an `overflow-hidden`
card. At 375px the name column would collapse and the row actions could be clipped. The app has a mobile layout,
and the list on `main` was a responsive card grid.

**Suspected:** inferred from CSS widths; needs a browser check. Source: skill.

### 11. Low: creating a child set does not take the lock that delete and move use

`src/server/modules/vocabulary/sets/vocabulary-set-service.ts:126-143`

The parent is checked outside the transaction and `lockUser` is not taken. A create that races a delete of the
parent (two tabs) could end in a foreign-key error returned as a 500, or make the delete fail if words were moved
into the new child after the delete collected its subtree.

Moving words into a set and saving a single word also skip the lock, so filing into a set that another tab is
deleting can fail the same way.

**Suspected:** from reading only; not reproduced. Source: both.

## Unresolved questions

- Should set depth be capped at creation, or the import limit lifted?
- Should automatic generation honour a parent set, or should "Tự động" be unavailable under "Thêm bộ con"?

## Resolution (2026-11-28)

All eleven findings are fixed on this branch. Finding 10 was confirmed in a 375px browser before fixing:
set names had zero width and the row menu was clipped.

- Sets now nest 5 levels at most (`vocabulary_set.too_deep`), and names cannot start or end with ":".
- Finding 4 changes `V6` itself, which only one local database had run; its checksum was repaired there.
- Findings 9 and 11 have no test that reproduces the race.
