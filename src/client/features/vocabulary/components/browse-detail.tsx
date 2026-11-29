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
import { cn } from "@/client/lib/utils";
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
import { WordFields } from "./word-fields";

const TOOL = "h-8 rounded-[8px]";

/** The selected word: edit its text and set, or act on its schedule. */
export function BrowseDetail({ item }: { item: VocabularyItem }) {
  // Null until the user types, so the fields follow the saved word.
  const [edits, setEdits] = useState<{ draft: WordDraft; setId: string } | null>(null);
  const [dialog, setDialog] = useState<"reset" | "delete" | null>(null);
  const update = useUpdateVocabularyMutation();
  const act = useCardActionMutation();
  const busy = update.isPending || act.isPending;

  const saved = { draft: toDraft(item), setId: item.vocabularySetId };
  const current = edits ?? saved;
  const dirty = JSON.stringify(current) !== JSON.stringify(saved);
  const fields = parseDraft(current.draft);
  const run = (action: CardAction) => act.mutate({ id: item.id, action });

  return (
    <>
      <form
        className="flex flex-1 flex-col gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!dirty || !fields) return;
          update.mutate(
            { id: item.id, ...fields, vocabularySetId: current.setId },
            { onSuccess: () => setEdits(null) },
          );
        }}
      >
        {item.suspended && (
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
        {dirty && (
          <div className="flex gap-2">
            <Button type="submit" size="sm" className={cn(TOOL, "flex-1")} disabled={!fields || busy}>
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
          <span className="flex-1">Xoá “{item.term}”? Không thể hoàn tác.</span>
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
            id={item.id}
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
            aria-pressed={item.suspended}
            onClick={() => run({ type: "suspend", suspended: !item.suspended })}
          >
            {item.suspended ? "Bỏ tạm hoãn" : "Tạm hoãn"}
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
