"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/client/components/ui/input";
import { useIsPro } from "@/client/features/subscription";
import { errorText } from "@/client/lib/api/error-message";
import { SET_NAME_MAX, SetNameSchema } from "@/shared/vocabulary/set-schema";
import { vocabularySetQueries } from "../api/queries";
import { useCreateVocabularySetMutation } from "../api/set-mutations";
import { GenerateDeckDialog } from "./generate-deck-dialog";
import { CHECKBOX_CLASS, FIELD_LABEL } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

/** Creates an empty set; Pro can switch to the AI generator. */
export function CreateDeckDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [auto, setAuto] = useState(false);
  const isPro = useIsPro();
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const create = useCreateVocabularySetMutation();

  const parsed = SetNameSchema.safeParse(name);
  const taken = parsed.success && sets.some((set) => set.name === parsed.data);
  // The input limits the length, so the separator is the one thing a user can get wrong.
  const error = taken
    ? "Đã có bộ cùng tên."
    : name.trim() && !parsed.success
      ? errorText("set.name_has_separator")
      : null;

  if (auto) {
    return (
      <GenerateDeckDialog
        initialName={name}
        onBack={(typed) => {
          setName(typed);
          setAuto(false);
        }}
        onClose={onClose}
      />
    );
  }

  return (
    <Modal title="Tạo bộ" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success || taken) return;
          create.mutate(
            { name: parsed.data },
            {
              onSuccess: () => {
                toast.success(`Đã tạo bộ ${parsed.data}`);
                onClose();
              },
            },
          );
        }}
      >
        <label className={FIELD_LABEL}>
          Tên bộ
          <Input value={name} maxLength={SET_NAME_MAX} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus />
        </label>
        {error && (
          <p className="-mt-2 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
        {isPro && (
          <label className="flex items-center gap-2 text-sm font-semibold text-foreground cursor-pointer">
            <input type="checkbox" className={CHECKBOX_CLASS} checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            <Sparkles className="size-3.5 text-primary" />
            Tự động
          </label>
        )}
        <ModalActions confirm="Tạo" onClose={onClose} disabled={!parsed.success || taken} pending={create.isPending} />
      </form>
    </Modal>
  );
}
