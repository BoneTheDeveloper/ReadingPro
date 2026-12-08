"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, MoreHorizontal, Pencil } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { getErrorMessage } from "@/client/lib/api/error-message";
import { isApiError } from "@/client/lib/api/fetch-json";
import { cn } from "@/client/lib/utils";
import type { ReviewRating } from "@/shared/enums";
import type { ReviewCard as ReviewCardData } from "@/shared/vocabulary/review-schema";
import { sendCardAction, type CardAction } from "../api/card-action-mutations";
import { useUpdateVocabularyMutation } from "../api/mutations";
import { reviewQueries, vocabularyQueries, vocabularySetQueries } from "../api/queries";
import {
  endReviewSession,
  useRateCardMutation,
  useStartReviewSessionMutation,
  useUndoMutation,
} from "../api/review-mutations";
import { dueOptions } from "../lib/due-options";
import { advance, countLeft, editCard, startStudy, takeBack } from "../lib/study-history";
import { ResetCardDialog } from "./reset-card-dialog";
import { ReviewCard } from "./review-card";
import { ReviewSummary } from "./review-summary";
import { parseDraft, toDraft, type WordDraft } from "../lib/word-draft";
import { WordFields } from "./word-fields";

const MAX_DURATION_MS = 600_000;
const TOOL = "h-9 rounded-[8px]";

/** Study one set, or all of them: answer, put aside or fix each card in turn. */
export function ReviewPageClient({ setId }: { setId?: string }) {
  const queryClient = useQueryClient();
  const due = useQuery(reviewQueries.due(setId));
  const sets = useQuery(vocabularySetQueries.list()).data;
  const startSession = useStartReviewSessionMutation();
  const rateCard = useRateCardMutation();
  const undo = useUndoMutation();
  const update = useUpdateVocabularyMutation();

  // The queue the page opened with; later refetches must not reshuffle it.
  const [study, setStudy] = useState(() => startStudy(due.data?.cards ?? []));
  const [flipped, setFlipped] = useState(false);
  const [shownAt, setShownAt] = useState(() => Date.now());
  const [draft, setDraft] = useState<WordDraft | null>(null);
  const [dialog, setDialog] = useState<"reset" | "delete" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // One id per rating attempt, kept across retries so a resend is not counted twice.
  const pendingReviewId = useRef<string | null>(null);
  // Set at once, unlike state, so a quick second key press is ignored.
  const inFlight = useRef(false);
  const session = useRef<Promise<string> | null>(null);

  const card = study.queue[0];
  const deckName = sets?.find((set) => set.id === setId)?.name;
  const left = countLeft(study.queue);
  const lastStep = study.history.at(-1);

  /** The session starts with the first thing the user does to a card. */
  const sessionId = () => {
    session.current ??= startSession.mutateAsync(setId).then(
      (started) => started.id,
      (error) => {
        session.current = null;
        throw error;
      },
    );
    return session.current;
  };

  // Closing or reloading the tab skips the cleanup below, so close the session here too.
  useEffect(() => {
    const onPageHide = () => {
      const started = session.current;
      if (!started) return;
      session.current = null;
      // The page may come back from the back/forward cache: nothing left to undo then.
      setStudy((state) => ({ ...state, history: [] }));
      void started.then(endReviewSession).catch(() => {});
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  // Leaving closes the session, which ends what can be undone.
  useEffect(
    () => () => {
      const started = session.current;
      session.current = null;
      void (async () => {
        if (started) await endReviewSession(await started).catch(() => {});
        await queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() });
      })().catch(() => {});
    },
    [queryClient],
  );

  const showNext = () => {
    setFlipped(false);
    setDraft(null);
    setShownAt(Date.now());
  };

  /** Runs one request at a time; a failure is already toasted by the query client. */
  const run = async (work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const rate = (rating: ReviewRating) =>
    run(async () => {
      if (!card) return;
      pendingReviewId.current ??= crypto.randomUUID();
      const result = await rateCard.mutateAsync({
        sessionId: await sessionId(),
        cardId: card.id,
        rating,
        clientReviewId: pendingReviewId.current,
        durationMs: Math.min(MAX_DURATION_MS, Date.now() - shownAt),
      });
      pendingReviewId.current = null;
      setStudy((state) => advance(state, { undoId: result.undoId, rating, card: result.card }));
      setNotice(null);
      showNext();
    }).catch(() => {});

  /** Takes the card out of today's session. */
  const putAside = (
    action: (id: string) => CardAction,
    message: (term: string) => string,
  ) =>
    run(async () => {
      if (!card) return;
      try {
        const undoId = await sendCardAction({ cardId: card.id, itemId: card.itemId }, action(await sessionId()));
        pendingReviewId.current = null;
        setStudy((state) => advance(state, { undoId }));
        setNotice(message(card.term));
        showNext();
      } catch (error) {
        setNotice(getErrorMessage(error));
      }
    });

  const takeLastBack = () =>
    run(async () => {
      if (!lastStep?.undoId) return;
      try {
        const result = await undo.mutateAsync({ sessionId: await sessionId(), undoId: lastStep.undoId });
        pendingReviewId.current = null;
        setStudy((state) => takeBack(state, result.card));
        setNotice(null);
        showNext();
      } catch (error) {
        // The server can no longer undo it, so neither can this page.
        if (isApiError(error) && error.reason?.startsWith("review.undo")) {
          setStudy((state) => ({ ...state, history: [] }));
          setNotice(null);
        }
      }
    });

  const saveEdit = () =>
    run(async () => {
      const fields = draft && parseDraft(draft);
      if (!card || !fields) return;
      const saved = await update.mutateAsync({ id: card.itemId, ...fields });
      setStudy((state) =>
        editCard(state, card.itemId, {
          term: saved.term,
          translation: saved.translation,
          partofSpeech: saved.partofSpeech,
          contextSentence: saved.contextSentence,
          contextTranslation: saved.contextTranslation,
          contextGenerated: saved.contextGenerated,
        }),
      );
      setDraft(null);
      setFlipped(true);
    }).catch(() => {});

  useEffect(() => {
    if (!draft) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDraft(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draft]);

  const dueTomorrow = sets ? countDueTomorrow(sets, setId) : null;

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border bg-surface px-4 py-2.5">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-x-5 gap-y-3">
          <Link to="/vocabulary" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            <ChevronLeft className="size-4" />
            Từ vựng
          </Link>
          <span className="min-w-0 flex-[1_1_160px] truncate text-lg font-extrabold">{deckName ?? "Tất cả bộ"}</span>
          <div className="flex gap-3.5 text-lg font-extrabold tabular-nums" aria-label="Thẻ còn lại hôm nay">
            {(
              [
                ["Mới", left.new, "text-blue-700 dark:text-blue-300", card?.status === "NEW"],
                ["Đang học", left.learning, "text-danger", card?.status === "LEARNING" || card?.status === "RELEARNING"],
                ["Đến hạn", left.due, "text-success", card?.status === "REVIEW"],
              ] as const
            ).map(([label, value, color, current]) => (
              <span
                key={label}
                title={label}
                aria-label={`${label} ${value}`}
                aria-current={current || undefined}
                className={cn(color, current && "underline decoration-[3px] underline-offset-4")}
              >
                {value}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className={TOOL}
              disabled={!card || busy}
              aria-pressed={!!draft}
              onClick={() => setDraft(draft ? null : toDraft(card!))}
            >
              <Pencil />
              Sửa
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={TOOL}
              disabled={!card || busy}
              title="Giấu thẻ tới hết hôm nay"
              onClick={() => putAside((id) => ({ type: "bury", sessionId: id }), (term) => `Đã để “${term}” sang ngày mai`)}
            >
              Để mai
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={TOOL}
              disabled={!lastStep?.undoId || busy}
              title="Hoàn tác thao tác gần nhất"
              onClick={takeLastBack}
            >
              Hoàn tác
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon-sm" className="size-9 rounded-[8px]" disabled={!card || busy} aria-label="Thao tác khác">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-60"
                // Focus must not return to the trigger: Space would reopen the menu
                // instead of turning the next card over.
                onCloseAutoFocus={(event) => event.preventDefault()}
              >
                <DropdownMenuItem
                  onSelect={() =>
                    putAside((id) => ({ type: "suspend", suspended: true, sessionId: id }), (term) => `Đã tạm hoãn “${term}”`)
                  }
                >
                  Tạm hoãn
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setDialog("reset")}>Đặt lại…</DropdownMenuItem>
                <DropdownMenuLabel className="text-xs font-bold text-muted-foreground">Đặt ngày ôn</DropdownMenuLabel>
                {dueOptions(new Date()).map((option) => (
                  <DropdownMenuItem
                    key={option.days}
                    className="pl-6"
                    // A studied card in this session is already due today.
                    disabled={option.days === 0 && card?.status !== "NEW"}
                    onSelect={() =>
                      putAside(
                        (id) => ({ type: "due", days: option.days, sessionId: id }),
                        (term) => `Đã đặt ngày ôn “${term}” vào ${option.date}`,
                      )
                    }
                  >
                    <span className="flex-1">{option.label}</span>
                    <span className="text-xs text-ink-3">{option.date}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-danger focus:bg-danger-soft focus:text-danger"
                  onSelect={() => setDialog("delete")}
                >
                  Xoá
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center gap-5 px-4 py-6 sm:py-10">
        {notice && (
          <div role="status" className="flex items-center gap-3 rounded-[6px] bg-foreground py-2 pl-3.5 pr-2 text-sm text-background">
            {notice}
            {lastStep?.undoId && (
              <button type="button" onClick={takeLastBack} disabled={busy} className="cursor-pointer rounded px-2 py-1 font-semibold underline">
                Hoàn tác
              </button>
            )}
          </div>
        )}

        {dialog === "delete" && card && (
          <div role="alertdialog" aria-label="Xác nhận xoá" className="flex w-full max-w-[720px] flex-wrap items-center gap-2.5 rounded-[6px] border border-danger/40 bg-danger-soft px-4 py-3 text-sm">
            <span className="flex-1">
              Xoá từ “{card.term}”?
            </span>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => {
                setDialog(null);
                void putAside((id) => ({ type: "delete", sessionId: id }), (term) => `Đã xoá “${term}”`);
              }}
            >
              Xoá
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDialog(null)}>
              Huỷ
            </Button>
          </div>
        )}

        {!card ? (
          <ReviewSummary deckName={deckName} setId={setId} results={study.results} dueTomorrow={dueTomorrow} />
        ) : (
          <div className="w-full max-w-[720px]">
            {draft ? (
              <form
                className="flex flex-col gap-3.5 rounded-[8px] border border-primary bg-surface p-6"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveEdit();
                }}
              >
                <h2 className="text-lg font-extrabold">Sửa thẻ</h2>
                <WordFields draft={draft} onChange={setDraft} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" className={TOOL} onClick={() => setDraft(null)}>
                    Huỷ <kbd className="font-mono text-[11px] text-ink-3">Esc</kbd>
                  </Button>
                  <Button type="submit" size="sm" className={TOOL} disabled={!parseDraft(draft) || busy}>
                    Lưu &amp; học tiếp
                  </Button>
                </div>
              </form>
            ) : (
              <ReviewCard
                key={`${card.id}-${shownAt}`}
                card={card}
                shownAt={shownAt}
                flipped={flipped}
                busy={busy || dialog !== null}
                onFlip={() => setFlipped(true)}
                onRate={rate}
              />
            )}
          </div>
        )}
      </main>

      {dialog === "reset" && card && (
        <ResetCardDialog
          onClose={() => setDialog(null)}
          onConfirm={(choice) =>
            void putAside((id) => ({ type: "reset", ...choice, sessionId: id }), (term) => `Đã đặt lại “${term}” thành từ mới`)
          }
        />
      )}
    </div>
  );
}

/** Studied cards of the set (or of every set) that will be due by the end of tomorrow. */
function countDueTomorrow(
  sets: Array<{
    id: string;
    items: Array<{ cards: Array<{ status: ReviewCardData["status"]; dueAt: Date; suspended: boolean }> }>;
  }>,
  setId?: string,
): number {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  return sets
    .filter((set) => !setId || set.id === setId)
    .flatMap((set) => set.items.flatMap((item) => item.cards))
    .filter((card) => !card.suspended && card.status !== "NEW" && card.dueAt < end).length;
}
