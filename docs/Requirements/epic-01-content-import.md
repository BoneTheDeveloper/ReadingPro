# EP-01 · Content Import

**PRD Solution area:** 1. Bring any passage

Turns content from any source into a study passage. Sources: pasted text, PDF,
YouTube link (via transcription)

---

## US-01 · Paste English text

User paste English text with an optional title

**Acceptance criteria**

```gherkin
Scenario: Paste valid text
  Given I am signed in on the study or upload page
  When I paste English text within the length limits and submit
  Then the system creates a passage and opens it in the reading view

Scenario: Text fails validation
  Given I paste text that is too short or too long
  When I submit
  Then the system rejects it with an error and lets me retry
```

---

## US-02 · Upload a PDF


User upload a PDF, the app extracts its text into a
study passage.

**Acceptance criteria**

```gherkin
Scenario: Upload a valid PDF
  Given I am signed in
  When I upload a PDF within the size limit
  Then the system stores the file, extracts its text, and creates a passage

Scenario: Unsupported or oversized file
  Given I choose a file that is not a valid PDF or exceeds the size limit
  When I upload it
  Then the system rejects it with an error and lets me retry
```

- Uploaded files are private and tied to my account.


---

## US-03 · Import from a YouTube link


User import a YouTube link; its captions become the source of a study passage.

**Acceptance criteria**

```gherkin
Scenario: Import a transcribable video
  Given I paste a valid YouTube link
  When I submit
  Then a card appears in the source list at once
  And the system retrieves the transcript in the background and creates a passage from it

Scenario: Video has no usable transcript
  Given the linked video has no available transcript
  When I submit
  Then the card fails and says the video has no captions, and the import is given back

Scenario: Video is too long
  Given the linked video is longer than the limit
  When I submit
  Then the system rejects it before fetching anything, and the import is not counted

Scenario: Captions cannot be fetched right now
  Given the caption service fails
  When I submit
  Then the card fails and asks me to try again later, and the import is given back
```

- A video may be up to 25 minutes on every plan (`MAX_VIDEO_MINUTES` in
  `src/shared/plan/plans.ts`). The YouTube Data API gives the length; it is free, so this
  check runs before an import or a caption credit is spent.
- Supadata fetches the captions, manual or automatic, because YouTube blocks caption requests
  from Vercel. English captions come first, otherwise the video's first language.
- An import is counted only when the captions can be used. It is taken on submit, so a user
  with none left cannot cause a caption request, and given back on any failure.
- The captions are fetched in the workflow because this can take over 15 seconds. When the
  caption service fails or refuses, the workflow tries twice more before the card fails.

- Transcription is the import path (chosen for cost efficiency over re-processing audio).
- Every import passes through a refinement stage before it is stored, so a passage
  reads like an article rather than raw extraction output. Auto-captions get
  punctuation, capitalization, and paragraphs, and lose sound cues, fillers, and
  channel meta-speech; PDF and pasted text get their layout repaired (hyphenation
  rejoined, page numbers and running headers dropped) without any wording changed.
  Refinement is best-effort: if it fails, the import still succeeds with the
  mechanically cleaned text, and a rewrite that drifts too far from its source is
  discarded rather than stored.
- The import screen offers rewrite options before the source is chosen: tone and target
  length in words (150 up to the plan's ceiling). Schema: `passageGenerationOptionsSchema`
  in `src/shared/passage/schema.ts`.
- The rewrite always stays close to the source and about as difficult.
- After writing a passage, a second AI call rates its CEFR level. The badge shows a band
  (A1–A2, B1–B2 or C1–C2), because the rating is not exact enough for one level. When the
  rating fails, the passage is saved without a badge. Passages made before this change show
  the band of the level the learner had asked for.
- Every source must have at least 50 words. Text and PDF also have a maximum per plan (Free
  3,000, Pro 12,000 words); a video is limited by its length instead.
  The server checks this before spending quota; the client checks it first for a precise
  message. Limits live in `PLAN_PASSAGE_LIMITS` in `src/shared/plan/plans.ts`.
