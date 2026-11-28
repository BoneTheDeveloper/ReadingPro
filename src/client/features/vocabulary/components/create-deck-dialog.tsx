"use client";

import { useId, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { useIsPro } from "@/client/features/subscription";
import { errorText } from "@/client/lib/api/error-message";
import { SET_NAME_MAX, SetNameSchema } from "@/shared/vocabulary/set-schema";
import { useCreateVocabularySetMutation } from "../api/set-mutations";
import { DeckPicker } from "./deck-picker";
import { GenerateDeckDialog } from "./generate-deck-dialog";

const LABEL = "text-xs font-semibold text-muted-foreground";

/** Creates an empty set, under an optional parent; Pro can switch to the AI generator. */
export function CreateDeckDialog({ parentId, onClose }: { parentId?: string; onClose: () => void }) {
  const nameId = useId();
  const parentFieldId = useId();

  const [name, setName] = useState("");
  const [parent, setParent] = useState(parentId);
  const [auto, setAuto] = useState(false);
  const isPro = useIsPro();

  const create = useCreateVocabularySetMutation();
  const pending = create.isPending;

  const parsed = SetNameSchema.safeParse(name);
  // The input limits the length, so the separator is the one thing a user can get wrong.
  const nameError = name.trim() && !parsed.success ? errorText("set.name_has_separator") : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!parsed.success) return;
    create.mutate({ name: parsed.data, parentId: parent }, { onSuccess: onClose });
  };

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 gap-5" showCloseButton>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-foreground">Tạo bộ từ</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId} className={LABEL}>
              Tên bộ
            </Label>
            <Input
              id={nameId}
              value={name}
              maxLength={SET_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              autoFocus
            />
            {nameError && (
              <p className="text-xs text-danger" role="alert">
                {nameError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={parentFieldId} className={LABEL}>
              Nằm trong bộ
            </Label>
            <DeckPicker id={parentFieldId} value={parent} onChange={setParent} rootLabel="Không (cấp cao nhất)" />
          </div>

          {/* The generator always makes a top-level parent, so not offered for a subset. */}
          {isPro && !parent && (
            <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold text-foreground cursor-pointer">
              <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />
              <Sparkles className="size-3.5 text-primary" />
              Tự động
            </label>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9 rounded-xl">
              Huỷ
            </Button>
            <Button type="submit" size="sm" disabled={!parsed.success || pending} className="h-9 rounded-xl gap-1.5">
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              Tạo
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
