"use client";

import { useEffect } from "react";
import { Link } from "react-router";
import { Volume2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import type { ReviewRating } from "@/shared/enums";
import type { ReviewCard as ReviewCardData } from "@/shared/vocabulary/review-schema";
import { splitByTerm } from "../lib/cloze";
import { formatInterval } from "../lib/format-interval";
import { POS_LABEL } from "../lib/part-of-speech";
import { RATING_ORDER, shortcutFor } from "../lib/review-shortcuts";
import { canSpeak, speak } from "../lib/speak";

const RATINGS: Record<ReviewRating, { label: string; color: string }> = {
  AGAIN: { label: "Quên", color: "var(--danger)" },
  HARD: { label: "Khó", color: "var(--amber-text)" },
  GOOD: { label: "Được", color: "var(--status-known-text)" },
  EASY: { label: "Dễ", color: "var(--indigo-hover)" },
};

interface ReviewCardProps {
  card: ReviewCardData;
  /** When the card was shown; the button intervals are measured from here. */
  shownAt: number;
  flipped: boolean;
  rating: boolean;
  onFlip: () => void;
  onRate: (rating: ReviewRating) => void;
}

export function ReviewCard({ card, shownAt, flipped, rating, onFlip, onRate }: ReviewCardProps) {
  // With the word blanked in its own sentence the front asks for it; otherwise it shows it.
  const parts = card.contextSentence ? splitByTerm(card.contextSentence, card.term) : null;
  // Saying the word while it is blanked would give the answer away.
  const termVisible = flipped || !parts;
  const speakable = termVisible && canSpeak();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (rating || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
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

  const partOfSpeech = card.partofSpeech !== "OTHER" && (
    <div className="text-xs text-ink-3">{POS_LABEL[card.partofSpeech]}</div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div
        className="relative bg-white border border-border rounded-2xl px-8 py-10 min-h-[260px] flex flex-col items-center justify-center text-center gap-3"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        {speakable && (
          <button
            type="button"
            onClick={() => speak(card.term)}
            aria-label="Phát âm"
            title="Phát âm (R)"
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-xl border border-border text-muted-foreground cursor-pointer hover:border-primary hover:text-indigo-hover"
          >
            <Volume2 className="size-4" />
          </button>
        )}

        {!flipped && parts ? (
          <>
            <p data-testid="cloze" className="text-xl font-semibold text-foreground leading-relaxed max-w-[46ch]">
              {parts.map((part) => (part.isTerm ? "____" : part.text)).join("")}
            </p>
            {partOfSpeech}
          </>
        ) : (
          <>
            <div className="text-3xl font-extrabold text-foreground">{card.term}</div>
            {partOfSpeech}
          </>
        )}

        {flipped && (
          <div className="mt-4 pt-5 border-t border-border w-full flex flex-col items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none">
            <div className="text-xl font-semibold text-indigo-hover">{card.translation}</div>
            {card.contextSentence && (
              <p className="text-sm text-muted-foreground leading-relaxed max-w-[52ch] italic">
                {card.contextGenerated && (
                  <span
                    title="Câu ví dụ do AI viết"
                    className="mr-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold not-italic text-primary"
                  >
                    AI
                  </span>
                )}
                “
                {parts
                  ? parts.map((part, index) =>
                      part.isTerm ? (
                        <b key={index} className="text-foreground">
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
            {card.contextTranslation && (
              <p className="-mt-1.5 text-sm text-ink-3 max-w-[52ch]">{card.contextTranslation}</p>
            )}
            {card.passage && (
              <Link
                to={`/study?passageId=${card.passage.id}`}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {/* An AI sentence is not from the passage, only the word is. */}
                {card.contextGenerated ? "Từ này gặp trong bài" : "Từ bài đọc"}:{" "}
                {card.passage.title || "Không có tiêu đề"}
              </Link>
            )}
          </div>
        )}
      </div>

      {flipped ? (
        <div className="grid grid-cols-4 gap-2 animate-in fade-in duration-200 motion-reduce:animate-none">
          {RATING_ORDER.map((value, index) => {
            const { label, color } = RATINGS[value];
            return (
              <button
                key={value}
                type="button"
                disabled={rating}
                onClick={() => onRate(value)}
                className="group flex flex-col items-center gap-0.5 rounded-xl border border-transparent px-2 py-3 cursor-pointer transition-colors bg-[color-mix(in_srgb,var(--tint)_10%,white)] text-[var(--tint)] hover:bg-[var(--tint)] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed dark:bg-[color-mix(in_srgb,var(--tint)_15%,transparent)] dark:hover:bg-[var(--tint)] dark:hover:text-black"
                style={{ "--tint": color } as React.CSSProperties}
              >
                <span className="text-sm font-bold">{label}</span>
                <span className="text-[11px] opacity-80">{formatInterval(shownAt, card.nextDue[value])}</span>
                <kbd className="mt-1 rounded border border-current px-1.5 font-mono text-[10px] opacity-60">
                  {index + 1}
                </kbd>
              </button>
            );
          })}
        </div>
      ) : (
        <Button onClick={onFlip} className="h-11 rounded-xl text-sm font-semibold gap-2">
          Hiện đáp án
          <kbd className="rounded border border-white/50 px-1.5 font-mono text-[10px]">Space</kbd>
        </Button>
      )}
    </div>
  );
}
