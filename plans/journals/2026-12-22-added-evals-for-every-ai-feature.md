---
title: Added evals for every AI feature
date: 2026-12-22
summary: "Shared eval harness with cost tracking, cases for six AI features; database tests not run."
---

# Added evals for every AI feature

## What happened
Added suites for passage, questions, flashcards, quiz, translation and chat on Evalite, with cached and
fresh cost tracking. First runs showed that question generation drops questions when the model ignores
the requested format, and that the answer-key judge over-reports ambiguity.

## Next steps
Review cases and verdicts, fix the question format prompt, and run the database tests.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
