"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronUp } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { PronunciationButtons } from "@/client/features/pronunciation";
import { cn } from "@/client/lib/utils";
import type { NoteType } from "@/shared/vocabulary/note-type";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { useCardActionMutation, type CardAction } from "../api/card-action-mutations";
import { useUpdateVocabularyMutation } from "../api/mutations";
import { vocabularyQueries } from "../api/queries";
import { dueOptions } from "../lib/due-options";
import { formatInterval } from "../lib/format-interval";
import { RATING_DISPLAY } from "../lib/rating-display";
import { RATING_ORDER } from "../lib/review-shortcuts";
import { DeckPicker } from "./deck-picker";
import { FIELD_LABEL } from "../lib/field-classes";
import { ResetCardDialog } from "./reset-card-dialog";
import { parseDraft, toDraft, type WordDraft } from "../lib/word-draft";
import { NoteTypeFields } from "./note-type-fields";
import { noteTypeFits } from "../lib/note-type-labels";
import { WordFields } from "./word-fields";

const TOOL = "h-8 rounded-[8px]";

type Edits = { draft: WordDraft; setId: string; type: NoteType };

/**
 * The selected word: edit its text, set and note type, or act on the schedule
 * of its card.
 */
export function BrowseDetail({ item }: { item: VocabularyItem }) {
  // Null until the user types, so the fields follow the saved word.
  const [edits, setEdits] = useState<Edits | null>(null);
  const [dialog, setDialog] = useState<"reset" | "delete" | null>(null);
  const update = useUpdateVocabularyMutation();
  const act = useCardActionMutation();
  const busy = update.isPending || act.isPending;

  const card = item.cards[0];
  const saved: Edits = {
    draft: toDraft(item),
    setId: item.vocabularySetId,
    type: item.noteType,
  };
  const current = edits ?? saved;
  const dirty = JSON.stringify(current) !== JSON.stringify(saved);
  const fields = parseDraft(current.draft);
  const fits = noteTypeFits(current.type, current.draft.term, current.draft.contextSentence);
  const run = (action: CardAction) => card && act.mutate({ target: { cardId: card.id, itemId: item.id }, action });

  return (
    <>
      <form
        className="flex flex-1 flex-col gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!dirty || !fields || !fits) return;
          update.mutate(
            { id: item.id, ...fields, vocabularySetId: current.setId, noteType: current.type },
            { onSuccess: () => setEdits(null) },
          );
        }}
      >
        <PronunciationButtons term={item.term} />
        {card?.suspended && (
          <p className="rounded bg-amber-soft px-3 py-2 text-[13px] font-semibold text-amber-text">
            Thẻ đang tạm hoãn, sẽ không xuất hiện khi học.
          </p>
        )}
        <WordFields draft={current.draft} onChange={(draft) => setEdits({ ...current, draft })}>
          <label className={FIELD_LABEL}>
            Bộ
            <DeckPicker value={current.setId} onChange={(setId) => setEdits({ ...current, setId })} />
          </label>
        </WordFields>
        <NoteTypeFields
          value={current.type}
          onChange={(type) => setEdits({ ...current, type })}
          term={current.draft.term}
          sentence={current.draft.contextSentence}
        />
        {dirty && (
          <div className="flex gap-2">
            <Button type="submit" size="sm" className={cn(TOOL, "flex-1")} disabled={!fields || !fits || busy}>
              Lưu
            </Button>
            <Button type="button" variant="outline" size="sm" className={TOOL} onClick={() => setEdits(null)}>
              Huỷ
            </Button>
          </div>
        )}
      </form>

      {dialog === "delete" && (
        <div className="flex items-center gap-2 border-t border-danger/40 bg-danger-soft px-4 py-2.5 text-[13px]">
          <span className="flex-1">
            Xoá “{item.term}”{item.cards.length > 1 ? ` và ${item.cards.length} thẻ của nó` : ""}? Không thể hoàn tác.
          </span>
          <Button variant="destructive" size="sm" className={TOOL} disabled={busy} onClick={() => run({ type: "delete" })}>
            Xoá
          </Button>
          <Button variant="ghost" size="sm" className={TOOL} onClick={() => setDialog(null)}>
            Huỷ
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-t border-border bg-panel px-3 py-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className={TOOL} disabled={busy}>
                Lịch ôn
                <ChevronUp />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-64">
              <DropdownMenuLabel className="text-xs font-bold text-muted-foreground">Đặt ngày ôn</DropdownMenuLabel>
              {dueOptions(new Date()).map((option) => (
                <DropdownMenuItem key={option.days} onSelect={() => run({ type: "due", days: option.days })}>
                  <span className="flex-1">{option.label}</span>
                  <span className="text-xs text-ink-3">{option.date}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <GradeMenu
            id={card?.id ?? item.id}
            disabled={busy}
            onGrade={(rating) => run({ type: "grade", rating, clientReviewId: crypto.randomUUID() })}
          />
          <Button variant="outline" size="sm" className={TOOL} disabled={busy} onClick={() => setDialog("reset")}>
            Đặt lại
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={TOOL}
            disabled={busy}
            aria-pressed={card?.suspended}
            onClick={() => run({ type: "suspend", suspended: !card?.suspended })}
          >
            {card?.suspended ? "Bỏ tạm hoãn" : "Tạm hoãn"}
          </Button>
        </div>
        <div className="flex gap-1.5">
          <Button asChild variant="ghost" size="sm" className={TOOL}>
            <a
              href={`https://dictionary.cambridge.org/dictionary/english-vietnamese/${encodeURIComponent(item.term)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tra cứu ↗
            </a>
          </Button>
          <Button variant="ghost" size="sm" className={cn(TOOL, "ml-auto text-danger hover:text-danger")} onClick={() => setDialog("delete")}>
            Xoá
          </Button>
        </div>
      </div>

      {dialog === "reset" && (
        <ResetCardDialog onClose={() => setDialog(null)} onConfirm={(choice) => run({ type: "reset", ...choice })} />
      )}
    </>
  );
}

/** The same four answers as the study screen, with the interval each would give. */
function GradeMenu({
  id,
  disabled,
  onGrade,
}: {
  id: string;
  disabled: boolean;
  onGrade: (rating: (typeof RATING_ORDER)[number]) => void;
}) {
  const [open, setOpen] = useState(false);
  const preview = useQuery({ ...vocabularyQueries.preview(id), enabled: open });

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={TOOL} disabled={disabled}>
          Đánh giá
          <ChevronUp />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="grid w-72 grid-cols-4 gap-1 p-2">
        {RATING_ORDER.map((rating) => (
          <DropdownMenuItem
            key={rating}
            onSelect={() => onGrade(rating)}
            className={cn("flex-col justify-center gap-0 rounded border font-bold", RATING_DISPLAY[rating].className)}
          >
            <span className="text-[11px] font-semibold text-muted-foreground">
              {preview.data ? formatInterval(preview.dataUpdatedAt, preview.data.nextDue[rating]) : "…"}
            </span>
            {RATING_DISPLAY[rating].label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
