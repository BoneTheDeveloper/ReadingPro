"use client";

import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Input } from "@/client/components/ui/input";
import { Button } from "@/client/components/ui/button";
import { PronunciationButtons } from "@/client/features/pronunciation";
import { cn } from "@/client/lib/utils";
import type { ReviewRating } from "@/shared/enums";
import type { ReviewCard as ReviewCardData } from "@/shared/vocabulary/review-schema";
import { splitByTerm } from "../lib/cloze";
import { formatInterval } from "../lib/format-interval";
import { TEMPLATE_LABEL } from "../lib/note-type-labels";
import { POS_LABEL } from "../lib/part-of-speech";
import { RATING_DISPLAY } from "../lib/rating-display";
import { RATING_ORDER, shortcutFor } from "../lib/review-shortcuts";
import { compareTyped } from "../lib/type-answer-diff";

interface ReviewCardProps {
  card: ReviewCardData;
  /** When the card was shown; the button intervals are measured from here. */
  shownAt: number;
  flipped: boolean;
  busy: boolean;
  onFlip: () => void;
  onRate: (rating: ReviewRating) => void;
}

/**
 * One card, laid out like Anki's default templates: the front, then on the back
 * the front again, a rule and the answer.
 */
export function ReviewCard({ card, shownAt, flipped, busy, onFlip, onRate }: ReviewCardProps) {
  const [typed, setTyped] = useState("");
  const parts = card.contextSentence ? splitByTerm(card.contextSentence, card.term) : null;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (busy || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      // A menu, dialog or the answer box keeps its own keys.
      if (target.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog]")) return;
      const action = shortcutFor(event.key, flipped, !!target.closest("button, a"));
      if (!action) return;
      event.preventDefault();
      if (action.type === "flip") onFlip();
      else onRate(action.rating);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const pos = card.partofSpeech !== "OTHER" && (
    <span className="text-[15px] italic text-ink-3 first-letter:uppercase">{POS_LABEL[card.partofSpeech]}</span>
  );
  const term = (
    <div className="flex flex-col items-center gap-2.5">
      <h1 className="text-4xl font-extrabold leading-none tracking-tight text-foreground wrap-anywhere sm:text-5xl">
        {card.term}
      </h1>
      <PronunciationButtons term={card.term} className="justify-center" />
    </div>
  );
  const meaning = (big: boolean) => (
    <p className={cn("font-bold text-primary wrap-anywhere", big ? "text-3xl sm:text-4xl" : "text-2xl")}>
      {card.translation}
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      <article
        aria-label={`Thẻ ${TEMPLATE_LABEL[card.template]}`}
        className="relative flex min-h-[380px] flex-col items-center gap-2.5 rounded-[8px] border border-border bg-surface px-6 py-10 text-center sm:px-12"
      >
        <span className="absolute left-3 top-2.5 text-[11px] font-semibold text-ink-3">{TEMPLATE_LABEL[card.template]}</span>

        {card.template === "forward" && (
          <>
            {term}
            {pos}
          </>
        )}
        {card.template === "typing" && (
          <>
            {meaning(true)}
            {pos}
          </>
        )}
        {card.template === "typing" && !flipped && (
          <form
            className="mt-4 w-full max-w-sm"
            onSubmit={(event) => {
              event.preventDefault();
              onFlip();
            }}
          >
            <Input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-label="Gõ từ tiếng Anh"
              placeholder="Gõ từ tiếng Anh"
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="h-11 text-center text-lg"
            />
          </form>
        )}
        {card.template === "cloze" && (
          <p data-testid="cloze" className="max-w-[46ch] font-serif text-xl leading-relaxed text-foreground">
            {flipped && parts
              ? parts.map((part, index) =>
                  part.isTerm ? (
                    <b key={index} className="rounded bg-primary/10 px-0.5 text-primary">
                      {part.text}
                    </b>
                  ) : (
                    part.text
                  ),
                )
              : (parts?.map((part) => (part.isTerm ? "____" : part.text)).join("") ?? card.contextSentence)}
          </p>
        )}

        {flipped && (
          <div className="mt-2.5 flex w-full flex-col items-center gap-3.5 border-t border-border pt-5">
            {card.template === "typing" && <TypedAnswer typed={typed} answer={card.term} />}
            {card.template === "forward" ? meaning(false) : term}
            {card.template === "cloze" && meaning(false)}
            {card.contextSentence && card.template !== "cloze" && (
              <p className="max-w-[520px] font-serif text-[19px] leading-relaxed text-foreground">
                {card.contextGenerated && <AiMark />}“
                {parts
                  ? parts.map((part, index) =>
                      part.isTerm ? (
                        <b key={index} className="bg-primary/10 px-0.5">
                          {part.text}
                        </b>
                      ) : (
                        part.text
                      ),
                    )
                  : card.contextSentence}
                ”
              </p>
            )}
            {card.contextTranslation && <p className="-mt-1.5 max-w-[52ch] text-sm text-ink-3">{card.contextTranslation}</p>}
            {card.passage && (
              <Link to={`/study?passageId=${card.passage.id}`} className="text-xs font-semibold text-primary hover:underline">
                {/* An AI sentence is not from the passage, only the word is. */}
                {card.contextGenerated ? "Từ này gặp trong bài" : "Từ bài đọc"}:{" "}
                {card.passage.title || "Không có tiêu đề"}
              </Link>
            )}
          </div>
        )}
      </article>

      {flipped ? (
        <div role="group" aria-label="Chấm mức nhớ" className="grid grid-cols-4 gap-2">
          {RATING_ORDER.map((rating, index) => (
            <button
              key={rating}
              type="button"
              disabled={busy}
              onClick={() => onRate(rating)}
              aria-keyshortcuts={String(index + 1)}
              className={cn(
                "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-[8px] border bg-surface text-[15px] font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                RATING_DISPLAY[rating].className,
              )}
            >
              <span className="text-xs font-semibold text-muted-foreground">
                {formatInterval(shownAt, card.nextDue[rating])}
              </span>
              {RATING_DISPLAY[rating].label}
            </button>
          ))}
        </div>
      ) : (
        <Button onClick={onFlip} className="h-14 w-full rounded-[8px] text-base" autoFocus={card.template !== "typing"}>
          Hiện đáp án
          <kbd className="rounded border border-white/40 px-1.5 font-mono text-[11px]">
            {card.template === "typing" ? "Enter" : "Space"}
          </kbd>
        </Button>
      )}
    </div>
  );
}

function AiMark() {
  return (
    <span title="Câu ví dụ do AI viết" className="mr-1.5 rounded bg-primary/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-primary">
      AI
    </span>
  );
}

/**
 * What was typed against the answer: wrong characters struck through in red,
 * missed ones underlined, so colour is never the only sign.
 */
function TypedAnswer({ typed, answer }: { typed: string; answer: string }) {
  if (!typed.trim()) return <p className="text-sm text-ink-3">Bạn chưa gõ gì.</p>;
  const result = compareTyped(typed, answer);
  if (result.exact) {
    return <p className="font-mono text-lg font-bold text-success">✓ {typed.trim()}</p>;
  }
  return (
    <div className="flex flex-col items-center gap-1 font-mono text-lg" aria-label="So sánh câu trả lời">
      <p>
        <span className="sr-only">Bạn gõ: </span>
        {result.typed.map((part, index) => (
          <span key={index} className={part.ok ? "text-success" : "text-danger line-through decoration-2"}>
            {part.text}
          </span>
        ))}
      </p>
      <p>
        <span className="sr-only">Đáp án: </span>
        {result.expected.map((part, index) => (
          <span key={index} className={part.ok ? "text-foreground" : "font-bold text-danger underline decoration-2 underline-offset-4"}>
            {part.text}
          </span>
        ))}
      </p>
    </div>
  );
}
