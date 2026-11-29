"use client";

import { useEffect } from "react";
import { Link } from "react-router";
import { Volume2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { ReviewRating } from "@/shared/enums";
import type { ReviewCard as ReviewCardData } from "@/shared/vocabulary/review-schema";
import { splitByTerm } from "../lib/cloze";
import { formatInterval } from "../lib/format-interval";
import { POS_LABEL } from "../lib/part-of-speech";
import { RATING_DISPLAY } from "../lib/rating-display";
import { RATING_ORDER, shortcutFor } from "../lib/review-shortcuts";
import { canSpeak, speak } from "../lib/speak";

interface ReviewCardProps {
  card: ReviewCardData;
  /** When the card was shown; the button intervals are measured from here. */
  shownAt: number;
  flipped: boolean;
  busy: boolean;
  autoSpeak: boolean;
  onFlip: () => void;
  onRate: (rating: ReviewRating) => void;
}

export function ReviewCard({ card, shownAt, flipped, busy, autoSpeak, onFlip, onRate }: ReviewCardProps) {
  // With the word blanked in its own sentence the front asks for it; otherwise it shows it.
  const parts = card.contextSentence ? splitByTerm(card.contextSentence, card.term) : null;
  // Saying the word while it is blanked would give the answer away.
  const termVisible = flipped || !parts;
  const speakable = termVisible && canSpeak();

  useEffect(() => {
    if (autoSpeak && termVisible) speak(card.term);
  }, [autoSpeak, termVisible, card.term, shownAt]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (busy || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      // A menu or dialog over the card keeps its own keys.
      if (target.closest("input, textarea, select, [contenteditable], [role=menu], [role=dialog]")) return;
      const action = shortcutFor(event.key, flipped, !!target.closest("button, a"));
      if (!action) return;
      event.preventDefault();
      if (action.type === "flip") onFlip();
      else if (action.type === "rate") onRate(action.rating);
      else if (speakable) speak(card.term);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="flex flex-col gap-4">
      <article className="flex min-h-[380px] flex-col items-center gap-2.5 rounded-[8px] border border-border bg-surface px-6 py-10 text-center sm:px-12">
        {!flipped && parts ? (
          <p data-testid="cloze" className="max-w-[46ch] font-serif text-xl leading-relaxed text-foreground">
            {parts.map((part) => (part.isTerm ? "____" : part.text)).join("")}
          </p>
        ) : (
          <div className="flex items-center gap-2.5">
            <h1 className="text-4xl font-extrabold leading-none tracking-tight text-foreground wrap-anywhere sm:text-5xl">
              {card.term}
            </h1>
            {speakable && (
              <button
                type="button"
                onClick={() => speak(card.term)}
                aria-label="Nghe phát âm"
                title="Phát âm (R)"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-border text-primary hover:border-primary"
              >
                <Volume2 className="size-4.5" />
              </button>
            )}
          </div>
        )}
        {card.partofSpeech !== "OTHER" && (
          <span className="text-[15px] italic text-ink-3 first-letter:uppercase">{POS_LABEL[card.partofSpeech]}</span>
        )}

        {flipped && (
          <div className="mt-2.5 flex w-full flex-col items-center gap-3.5 border-t border-border pt-5">
            <p className="text-2xl font-bold text-primary">{card.translation}</p>
            {card.contextSentence && (
              <p className="max-w-[520px] font-serif text-[19px] leading-relaxed text-foreground">
                {card.contextGenerated && (
                  <span
                    title="Câu ví dụ do AI viết"
                    className="mr-1.5 rounded bg-primary/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-primary"
                  >
                    AI
                  </span>
                )}
                “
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
        <Button onClick={onFlip} className="h-14 w-full rounded-[8px] text-base" autoFocus>
          Hiện đáp án
          <kbd className="rounded border border-white/40 px-1.5 font-mono text-[11px]">Space</kbd>
        </Button>
      )}
    </div>
  );
}
