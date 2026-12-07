"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/client/components/ui/input";
import { errorText } from "@/client/lib/api/error-message";
import { SET_NAME_MAX, SetNameSchema, type VocabularySet } from "@/shared/vocabulary/set-schema";
import { canCloze, type NoteType } from "@/shared/vocabulary/note-type";
import { vocabularySetQueries } from "../api/queries";
import { useDeleteVocabularySetMutation, useUpdateVocabularySetMutation } from "../api/set-mutations";
import { CHECKBOX_CLASS, FIELD_LABEL } from "../lib/field-classes";
import { DefaultNoteTypeField } from "./create-deck-dialog";
import { Modal, ModalActions } from "./modal";

/** How many words of the deck would keep their type: a cloze needs a sentence holding the word. */
const wordsKept = (set: VocabularySet, noteType: NoteType) =>
  noteType === "cloze" ? set.items.filter((item) => !canCloze(item.term, item.contextSentence)).length : 0;

/** Renames the deck and sets the note type its new words get. */
export function DeckSettingsDialog({ set, onClose }: { set: VocabularySet; onClose: () => void }) {
  const [name, setName] = useState(set.name);
  const [noteType, setNoteType] = useState(set.defaultNoteType);
  const [applyToWords, setApplyToWords] = useState(false);
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const update = useUpdateVocabularySetMutation();
  const parsed = SetNameSchema.safeParse(name);
  const taken = parsed.success && sets.some((other) => other.id !== set.id && other.name === parsed.data);
  const typeChanged = noteType !== set.defaultNoteType;
  const invalid = !parsed.success || taken || (parsed.data === set.name && !typeChanged && !applyToWords);
  const kept = applyToWords ? wordsKept(set, noteType) : 0;

  return (
    <Modal title="Cài đặt bộ" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalid || !parsed.success) return;
          update.mutate(
            {
              id: set.id,
              ...(parsed.data !== set.name && { name: parsed.data }),
              ...((typeChanged || applyToWords) && { defaultNoteType: noteType, applyToWords }),
            },
            {
              onSuccess: ({ wordsKept }) => {
                toast.success(
                  wordsKept > 0
                    ? `Đã lưu. ${wordsKept} từ không có câu chứa từ nên giữ kiểu cũ.`
                    : `Đã lưu cài đặt bộ ${parsed.data}`,
                );
                onClose();
              },
            },
          );
        }}
      >
        <label className={FIELD_LABEL}>
          Tên bộ
          <Input value={name} maxLength={SET_NAME_MAX} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        {(taken || (name.trim() && !parsed.success)) && (
          <p className="-mt-2 text-xs text-danger" role="alert">
            {taken ? "Đã có bộ cùng tên." : errorText("set.name_has_separator")}
          </p>
        )}
        <DefaultNoteTypeField value={noteType} onChange={setNoteType} />
        {set.itemCount > 0 && (
          <label className="-mt-1 flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className={CHECKBOX_CLASS}
              checked={applyToWords}
              onChange={(e) => setApplyToWords(e.target.checked)}
            />
            Đổi luôn {set.itemCount} từ đang có trong bộ sang kiểu này
          </label>
        )}
        {kept > 0 && (
          <p role="alert" className="-mt-2 rounded bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {kept} từ không có câu chứa từ sẽ giữ kiểu cũ.
          </p>
        )}
        <ModalActions confirm="Lưu" onClose={onClose} disabled={invalid} pending={update.isPending} />
      </form>
    </Modal>
  );
}

export function DeleteDeckDialog({ set, onClose }: { set: VocabularySet; onClose: () => void }) {
  const remove = useDeleteVocabularySetMutation();

  return (
    <Modal title="Xoá bộ" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          remove.mutate(set.id, {
            onSuccess: () => {
              toast.success(`Đã xoá bộ ${set.name}`);
              onClose();
            },
          });
        }}
      >
        <p className="text-sm text-muted-foreground wrap-anywhere">
          Xoá bộ <b className="text-foreground">{set.name}</b> và {set.itemCount} từ trong bộ? Không thể hoàn tác.
        </p>
        <ModalActions confirm="Xoá bộ" destructive onClose={onClose} pending={remove.isPending} />
      </form>
    </Modal>
  );
}
