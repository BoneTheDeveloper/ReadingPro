"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/client/components/ui/input";
import { errorText } from "@/client/lib/api/error-message";
import { SET_NAME_MAX, SetNameSchema, type VocabularySet } from "@/shared/vocabulary/set-schema";
import { vocabularySetQueries } from "../api/queries";
import { useDeleteVocabularySetMutation, useUpdateVocabularySetMutation } from "../api/set-mutations";
import { FIELD_LABEL } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

export function RenameDeckDialog({ set, onClose }: { set: VocabularySet; onClose: () => void }) {
  const [name, setName] = useState(set.name);
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const update = useUpdateVocabularySetMutation();
  const parsed = SetNameSchema.safeParse(name);
  const taken = parsed.success && sets.some((other) => other.id !== set.id && other.name === parsed.data);
  const invalid = !parsed.success || taken || parsed.data === set.name;

  return (
    <Modal title="Đổi tên bộ" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalid || !parsed.success) return;
          update.mutate(
            { id: set.id, name: parsed.data },
            {
              onSuccess: () => {
                toast.success(`Đã đổi tên thành ${parsed.data}`);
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
