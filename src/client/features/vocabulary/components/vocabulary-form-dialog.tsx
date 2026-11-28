"use client";

import { useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";
import { PartOfSpeech } from "@/shared/enums";
import {
  VocabularyUpdateInputSchema,
  type VocabularyDuplicate,
  type VocabularyItem,
} from "@/shared/vocabulary/schema";
import { useDeckSelection } from "../hooks/use-deck-selection";
import { DeckPicker } from "./deck-picker";
import { DuplicateWarning } from "./duplicate-warning";

const POS_OPTIONS: Array<{ value: PartOfSpeech; label: string }> = [
  { value: "NOUN", label: "Danh từ" },
  { value: "VERB", label: "Động từ" },
  { value: "ADJECTIVE", label: "Tính từ" },
  { value: "ADVERB", label: "Trạng từ" },
  { value: "PREPOSITION", label: "Giới từ" },
  { value: "CONJUNCTION", label: "Liên từ" },
  { value: "PHRASE", label: "Cụm từ" },
  { value: "OTHER", label: "Khác" },
];

const FIELD_BASE =
  "h-10 rounded-xl border-border bg-white text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15";

const SELECT_BASE =
  "h-10 rounded-xl border border-border bg-white px-3 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none";

interface VocabularyFormValues {
  term: string;
  translation: string;
  partofSpeech: PartOfSpeech;
}

const EMPTY_VALUES: VocabularyFormValues = {
  term: "",
  translation: "",
  partofSpeech: "OTHER",
};

export interface VocabularyFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  /** When `mode === "edit"` the row being edited; ignored in create mode. */
  item?: VocabularyItem | null;
  /** Pending flag — wired from the caller's mutation hook. */
  pending?: boolean;
  /** Submit handler. Receives validated form values and, when creating, the set. */
  onSubmit: (values: VocabularyFormValues & { vocabularySetId?: string }) => void;
  /** Words already saved with this term and meaning; asks before saving again. */
  duplicates?: VocabularyDuplicate[] | null;
  onSaveAnyway: () => void;
  /** Drops the warning: the user chose not to save, or changed the form. */
  onDismissDuplicates: () => void;
  onOpenChange: (open: boolean) => void;
}

export function VocabularyFormDialog({
  open,
  mode,
  item,
  pending = false,
  onSubmit,
  duplicates,
  onSaveAnyway,
  onDismissDuplicates,
  onOpenChange,
}: VocabularyFormDialogProps) {
  const termId = useId();
  const posId = useId();
  const translationId = useId();
  const deckId = useId();
  const [setId, setSetId] = useDeckSelection();

  const initialValues: VocabularyFormValues =
    mode === "edit" && item
      ? {
          term: item.term,
          translation: item.translation,
          partofSpeech: item.partofSpeech,
        }
      : EMPTY_VALUES;

  const [values, setValues] = useState<VocabularyFormValues>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof VocabularyFormValues, string>>>({});

  const termRef = useRef<HTMLInputElement | null>(null);

  // The parent passes a `key` that changes whenever the dialog opens with a
  // different target item, so this instance is remounted with fresh state.
  // No useEffect-based reset is needed here.

  const title = mode === "edit" ? "Sửa từ vựng" : "Thêm từ vựng";
  const submitLabel = mode === "edit" ? "Lưu thay đổi" : "Thêm";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = VocabularyUpdateInputSchema.safeParse({
      term: values.term,
      translation: values.translation,
      partofSpeech: values.partofSpeech,
    });

    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof VocabularyFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof VocabularyFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      // Auto-focus the first invalid field for keyboard users (focus-management rule).
      const firstInvalid = Object.keys(fieldErrors)[0];
      if (firstInvalid === "term") termRef.current?.focus();
      return;
    }

    setErrors({});
    onSubmit({ ...parsed.data, ...(mode === "create" && { vocabularySetId: setId }) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md rounded-2xl p-6 gap-5"
        showCloseButton
      >
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-foreground">
            {title}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          // A changed form is a different save, so the old warning no longer applies.
          onChange={() => duplicates && onDismissDuplicates()}
          className="flex flex-col gap-4"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={termId}
              className="text-xs font-semibold text-muted-foreground"
            >
              Từ vựng
            </Label>
            <Input
              ref={termRef}
              id={termId}
              value={values.term}
              onChange={(e) =>
                setValues((v) => ({ ...v, term: e.target.value }))
              }
              placeholder="Nhập từ cần học"
              maxLength={80}
              disabled={pending}
              aria-invalid={errors.term ? true : undefined}
              aria-describedby={errors.term ? `${termId}-err` : undefined}
              className={FIELD_BASE}
              autoComplete="off"
              autoFocus
            />
            {errors.term && (
              <p
                id={`${termId}-err`}
                className="text-xs text-danger"
                role="alert"
              >
                {errors.term}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={posId}
              className="text-xs font-semibold text-muted-foreground"
            >
              Loại từ
            </Label>
            <select
              id={posId}
              value={values.partofSpeech}
              onChange={(e) =>
                setValues((v) => ({
                  ...v,
                  partofSpeech: e.target.value as PartOfSpeech,
                }))
              }
              disabled={pending}
              className={SELECT_BASE}
            >
              {POS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={translationId}
              className="text-xs font-semibold text-muted-foreground"
            >
              Nghĩa
            </Label>
            <Textarea
              id={translationId}
              value={values.translation}
              onChange={(e) =>
                setValues((v) => ({ ...v, translation: e.target.value }))
              }
              placeholder="Nghĩa tiếng Việt..."
              maxLength={200}
              disabled={pending}
              aria-invalid={errors.translation ? true : undefined}
              aria-describedby={
                errors.translation ? `${translationId}-err` : undefined
              }
              className="rounded-xl border-border bg-white text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15 min-h-20"
            />
            {errors.translation && (
              <p
                id={`${translationId}-err`}
                className="text-xs text-danger"
                role="alert"
              >
                {errors.translation}
              </p>
            )}
          </div>

          {mode === "create" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={deckId} className="text-xs font-semibold text-muted-foreground">
                Bộ từ
              </Label>
              <DeckPicker id={deckId} value={setId} onChange={(id) => id && setSetId(id)} disabled={pending} />
            </div>
          )}

          {duplicates && (
            <DuplicateWarning
              existing={duplicates}
              pending={pending}
              onSaveAnyway={onSaveAnyway}
              onCancel={onDismissDuplicates}
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={pending}
              className="h-9 px-4 rounded-xl border-border text-sm font-semibold text-muted-foreground hover:border-primary hover:text-indigo-hover"
            >
              Huỷ
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={pending || !!duplicates}
              className="h-9 px-4 rounded-xl text-sm font-semibold gap-1.5"
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
