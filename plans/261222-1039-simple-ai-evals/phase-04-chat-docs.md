---
phase: 4
title: "Study chat and docs"
status: completed
priority: P2
effort: ""
dependencies: [2]
---

# Phase 4: Study chat and docs

## Goal

Check single chat answers against the passage, and document the routine.

## Files

- Create: `evals/chat/chat.eval.ts`, `evals/chat/cases/*.json`
- Modify: `src/server/modules/chat/chat-prompts.ts`, `src/server/modules/chat/chat-service.ts`,
  `evals/lib/judge.ts`, `README.md`

## Steps

1. Move the chat request (model, system prompt, passage context, temperature) into one function that
   `streamStudyChatForUser` and the eval both use. The eval calls it with `generateText`, so it needs no
   database and does not test streaming.
2. Draft 5 single-question cases in English and Vietnamese, including one question the passage does not
   answer and one passage that contains an instruction to ignore. The user reviews them.
3. Code check: no markdown, which the prompt forbids because the interface shows plain text.
4. Judge: is the answer supported by the passage, does it answer the question, and is it in the requested
   language?
5. Update the README eval section: the routine, all suites, `EVAL_TRIALS`, how to add a case, and that
   Evalite is archived and pinned.

## Verification

- Typecheck, lint and the full `pnpm test` pass.
- `pnpm eval` runs every suite.
- Send one chat message in the running app and confirm that it still streams and is saved.
