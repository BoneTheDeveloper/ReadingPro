# Phase 3: Interactive UI in React with the app's components

## Decision (2026-12-14)

The eval UI is a React page that uses the app's design system (`src/client/components/ui/`:
`Button`, `Dialog`, `Card`, `Badge`, `Input`, `Textarea`, and the Tailwind theme), served only by
`pnpm eval:ui` through Vite. The static `pnpm eval:report` page and `evals/lib/report-template.html`
are removed; there is one UI.

## Layout (agreed with the owner on the static prototype)

- Main page: run picker, optional compare (off by default, "Compare" button), KPI cards
  (pass rate, run errors, latency p50/p95 with a plain delta when comparing), pass rate per
  criterion (each row with failures has "Show failed (n)" listing the failing cases of the
  main run; a case opens the case dialog), a compact case table grouped by AI job kind (the run's
  suite, matching `AiJobKind`: PASSAGE, later ARTIFACT and QUIZ) and, for passage, by import source
  (`sourceType`: TEXT, PDF, YOUTUBE). Each group header shows its pass count. The sub-group field per
  suite is one config map, not hard-coded in rendering. No explanatory notes such as judge-mismatch warnings.
- Case details open in a dialog of fixed viewport height. Without compare it shows the selected
  run only; with compare a switcher toggles between the two compared runs (one run at a time,
  each button shows time and pass/fail), and two tabs:
  - "Result": criteria table (failed first; criterion, result, reason), then a facts table
    (`*Ms` values shown in seconds). No pass/fail line or failed-count line.
  - "Output and case": the case's long text fields (source) then the output, side by side, the case's field
    groups (`case`, `options`, `expect`, ...) as tables in a grid underneath.
  - Only the tab panel scrolls; no horizontal scroll anywhere.
- Generic data reading: criteria are any check `{name, pass, detail}` and any judge field
  `{pass, reason}`; facts are scalar fields; case tables come from the case JSON keys. Adding a check,
  a case field or a suite needs no UI change.

## Page tabs and setup (2026-12-14)

- Two tabs: "Results" (saved runs) and "Live run" (run panel, live metrics and case table,
  "Open in results" once saved).
- Every case result records the model and full instructions it ran with. Results shows a "Setup"
  table (passage/metadata/judge model, instructions default or edited) for the run and the compared
  run, and the case dialog shows the instructions next to the output.

## Live run panel

- Case checkboxes (all/none), model field (default passage model), prompt editor prefilled with
  the default instructions for the selected case and a reset button, Run button disabled while a run
  is active.
- Case rows fill in from `case-result` SSE events; on `run-saved` the run joins the list and is
  selected.
- Runs with overrides show "model: …" / "edited prompt" in the run picker.

## Files

- New `evals/ui/index.html`, `evals/ui/main.tsx` and components under `evals/ui/` (kebab-case),
  importing `@/client/components/ui/*` and the app stylesheet.
- Delete `evals/lib/report-html.ts`, `evals/lib/report-template.html`; remove `eval:report` from
  `package.json`; `saveRun` no longer rebuilds `index.html`.

## Validation

- Open the UI, check the main page and dialog against the layout above in light and dark mode and
  at phone width.
- Run one case with defaults, then with an edited prompt, switch between the two runs in the dialog.
  Run the full suite once.
- Update `docs/` where `pnpm eval` / `pnpm eval:report` are documented.
