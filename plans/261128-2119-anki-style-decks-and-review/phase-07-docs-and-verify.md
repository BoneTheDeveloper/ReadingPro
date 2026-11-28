---
phase: 7
title: "Phase 7: Docs and end-to-end check"
status: completed
priority: P2
effort: "2h"
dependencies: [4, 5, 6, 8]
---

# Phase 7: Docs and end-to-end check

## Overview

Record the changed behaviour where it is documented and run the full gates.

## Files

- Modify `docs/Requirements/epic-04-vocabulary-capture.md` (duplicates warn, deck picker, nested decks, export)
- Modify `docs/Requirements/epic-05-memorization-review.md` (review scope includes subdecks, new limit cap)
- Modify `README.md` only if it describes sets or duplicate merging
- Optionally add an e2e spec under `e2e/` for save-duplicate and subdeck review

## Steps

1. Update the requirement docs to the new rules; remove the old "merged on
   duplicate save" wording.
2. Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm exec knip`.
3. Walk the acceptance criteria in `plan.md` one by one on `pnpm dev`.

## Validation

All gates green; each acceptance criterion checked off with what was observed.
