"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { subscriptionQueries } from "@/client/features/subscription";
import { errorText, getErrorMessage } from "@/client/lib/api/error-message";
import {
  GENERATED_SET_MAX_SIZE,
  GENERATED_SET_MIN_SIZE,
  SET_NAME_MAX,
  SetNameSchema,
  type GeneratedDeckPreview,
} from "@/shared/vocabulary/set-schema";
import { vocabularySetQueries } from "../api/queries";
import {
  useConfirmGeneratedDeckMutation,
  usePreviewGeneratedDeckMutation,
} from "../api/set-mutations";
import { flattenDeckPath } from "@/shared/vocabulary/deck-name";
import { acceptPreview } from "../lib/accept-preview";
import { POS_LABEL } from "../lib/part-of-speech";
import { DeckPicker } from "./deck-picker";

const SIZE_DEFAULT = 20;
const LABEL = "text-xs font-semibold text-muted-foreground";

interface GenerateDeckDialogProps {
  initialName: string;
  /** Returns to the plain "new set" form, keeping the name typed here. */
  onBack: (name: string) => void;
  onClose: () => void;
}

/** AI deck generator: choose, wait, look at the proposal, then save it. */
export function GenerateDeckDialog({ initialName, onBack, onClose }: GenerateDeckDialogProps) {
  const nameId = useId();
  const sourceId = useId();
  const sizeId = useId();
  const sets = useQuery(vocabularySetQueries.list()).data;
  const quota = useQuery(subscriptionQueries.status()).data?.usage.find((u) => u.feature === "set_generate");
  const remaining = quota ? Math.max(0, quota.limit - quota.used) : undefined;

  const [name, setName] = useState(initialName);
  const [chosenSource, setChosenSource] = useState<string>();
  const [size, setSize] = useState(SIZE_DEFAULT);
  const source = chosenSource ?? sets?.find((set) => set.isDefault)?.id;

  const preview = usePreviewGeneratedDeckMutation();
  // The last proposal received. A retry costs a unit, so one that fails or is
  // cancelled must leave this one in place.
  const [proposal, setProposal] = useState<GeneratedDeckPreview>();
  const confirm = useConfirmGeneratedDeckMutation();
  const request = useRef<AbortController | null>(null);
  // Closing the dialog drops a request still in flight.
  useEffect(() => () => request.current?.abort(), []);

  const parsedName = SetNameSchema.safeParse(name);
  const sizeValid = Number.isInteger(size) && size >= GENERATED_SET_MIN_SIZE && size <= GENERATED_SET_MAX_SIZE;
  const canGenerate = parsedName.success && sizeValid && !!source && remaining !== 0;

  const generate = () => {
    if (!parsedName.success) return;
    request.current = new AbortController();
    preview.mutate(
      {
        input: { parentName: parsedName.data, sourceSetId: source, size },
        signal: request.current.signal,
      },
      { onSuccess: setProposal },
    );
  };

  const cancel = () => {
    request.current?.abort();
    preview.reset();
  };

  const quotaText = remaining === undefined ? "" : `Còn ${remaining}/${quota?.limit} lượt trong kỳ này`;
  const retryNote = ["“Tạo lại” dùng thêm một lượt.", quotaText && `${quotaText}.`].filter(Boolean).join(" ");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl rounded-2xl p-6 gap-4 max-h-[90vh] overflow-y-auto" showCloseButton>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-foreground">Tạo bộ từ bằng AI</DialogTitle>
        </DialogHeader>

        {preview.isPending ? (
          <div className="flex flex-col items-center gap-3 py-10" role="status">
            <Loader2 className="size-6 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Đang nhóm từ và viết ví dụ…</p>
            <Button variant="outline" size="sm" onClick={cancel} className="h-9 rounded-xl">
              Huỷ
            </Button>
          </div>
        ) : proposal ? (
          <>
            <Preview preview={proposal} />
            {preview.error && (
              <p className="text-sm text-danger" role="alert">
                {getErrorMessage(preview.error)} Bản xem trước trước đó vẫn còn.
              </p>
            )}
            <p className="text-xs text-ink-3">{retryNote}</p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={generate}
                disabled={!canGenerate || confirm.isPending}
                className="h-9 rounded-xl"
              >
                Tạo lại
              </Button>
              <Button
                size="sm"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate(acceptPreview(proposal), { onSuccess: onClose })}
                className="h-9 rounded-xl gap-1.5"
              >
                {confirm.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Lưu bộ
              </Button>
            </div>
          </>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (canGenerate) generate();
            }}
          >
            <p className="text-sm text-muted-foreground">
              AI chia từ thành các bộ theo chủ đề và viết ví dụ cho từ chưa có câu. Bạn xem trước rồi mới lưu.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={nameId} className={LABEL}>
                Tên chủ đề
              </Label>
              <Input
                id={nameId}
                value={name}
                maxLength={SET_NAME_MAX}
                onChange={(event) => setName(event.target.value)}
                autoComplete="off"
                autoFocus
              />
              {name.trim() && !parsedName.success && (
                <p className="text-xs text-danger" role="alert">
                  {errorText("set.name_has_separator")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={sourceId} className={LABEL}>
                Lấy từ bộ
              </Label>
              <DeckPicker id={sourceId} value={source} onChange={setChosenSource} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={sizeId} className={LABEL}>
                Số từ ({GENERATED_SET_MIN_SIZE}–{GENERATED_SET_MAX_SIZE})
              </Label>
              <Input
                id={sizeId}
                type="number"
                min={GENERATED_SET_MIN_SIZE}
                max={GENERATED_SET_MAX_SIZE}
                value={size || ""}
                onChange={(event) => setSize(Number(event.target.value))}
                className="w-28"
              />
              <p className="text-xs text-ink-3">Từ đến hạn được lấy trước, rồi đến từ mới.</p>
            </div>

            {preview.error && (
              <p className="text-sm text-danger" role="alert">
                {getErrorMessage(preview.error)}
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => onBack(name)} className="h-9 rounded-xl">
                Quay lại
              </Button>
              <span className="flex-1 text-xs text-ink-3">{quotaText}</span>
              <Button type="submit" size="sm" disabled={!canGenerate} className="h-9 rounded-xl gap-1.5">
                <Sparkles className="size-3.5" />
                Tạo bằng AI
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Preview({ preview }: { preview: GeneratedDeckPreview }) {
  return (
    // Scrolls on its own, so the save button stays in view.
    <div className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">
      {preview.groups.map((group) => (
        <details key={group.name} open className="group shrink-0 rounded-xl border border-border">
          <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm font-bold text-foreground">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            {flattenDeckPath(`${preview.parentName}::${group.name}`)}
            <span className="font-normal text-ink-3">· {group.items.length} từ</span>
          </summary>
          <ul className="divide-y divide-border border-t border-border">
            {group.items.map((item) => (
              <li key={item.id} className="px-3 py-2">
                <div className="text-sm">
                  <b className="text-foreground">{item.term}</b>
                  <span className="text-muted-foreground"> – {item.translation}</span>
                  {item.partofSpeech !== "OTHER" && (
                    <span className="text-xs text-ink-3"> ({POS_LABEL[item.partofSpeech]})</span>
                  )}
                </div>
                {item.contextSentence && (
                  <p className="mt-0.5 text-xs italic text-muted-foreground">
                    {item.generated && (
                      <span className="mr-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold not-italic text-primary">
                        AI
                      </span>
                    )}
                    {item.contextSentence}
                  </p>
                )}
                {item.generated && item.contextTranslation && (
                  <p className="text-xs text-ink-3">{item.contextTranslation}</p>
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
