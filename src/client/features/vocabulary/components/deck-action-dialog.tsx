"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { errorText } from "@/client/lib/api/error-message";
import { SET_NAME_MAX, SetNameSchema, type VocabularySet } from "@/shared/vocabulary/set-schema";
import { vocabularySetQueries } from "../api/queries";
import {
  useDeleteVocabularySetMutation,
  useUpdateVocabularySetMutation,
} from "../api/set-mutations";
import { descendantsOf } from "../lib/deck-tree";
import { CreateDeckDialog } from "./create-deck-dialog";
import { DeckPicker } from "./deck-picker";

export type DeckAction =
  | { type: "create"; parentId?: string }
  | { type: "rename" | "move" | "delete"; setId: string };

/** The dialog for whichever deck action is open. */
export function DeckActionDialog({ action, onClose }: { action: DeckAction; onClose: () => void }) {
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];

  if (action.type === "create") return <CreateDeckDialog parentId={action.parentId} onClose={onClose} />;

  const set = sets.find((candidate) => candidate.id === action.setId);
  if (!set) return null;
  if (action.type === "rename") return <RenameDialog set={set} onClose={onClose} />;
  if (action.type === "move") return <MoveDialog set={set} sets={sets} onClose={onClose} />;
  return <DeleteDialog set={set} sets={sets} onClose={onClose} />;
}

function Shell({
  title,
  confirm,
  destructive,
  disabled,
  pending,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  confirm: string;
  destructive?: boolean;
  disabled?: boolean;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 gap-5" showCloseButton>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-foreground">{title}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled) onConfirm();
          }}
        >
          {children}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9 rounded-xl">
              Huỷ
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={disabled || pending}
              className={`h-9 rounded-xl gap-1.5 ${destructive ? "bg-danger text-white hover:bg-danger/90" : ""}`}
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              {confirm}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ set, onClose }: { set: VocabularySet; onClose: () => void }) {
  const [name, setName] = useState(set.name);
  const update = useUpdateVocabularySetMutation();
  const parsed = SetNameSchema.safeParse(name);

  return (
    <Shell
      title="Đổi tên bộ"
      confirm="Lưu"
      disabled={!parsed.success || parsed.data === set.name}
      pending={update.isPending}
      onConfirm={() => parsed.success && update.mutate({ id: set.id, name: parsed.data }, { onSuccess: onClose })}
      onClose={onClose}
    >
      <Input
        aria-label="Tên bộ"
        value={name}
        maxLength={SET_NAME_MAX}
        onChange={(event) => setName(event.target.value)}
        autoFocus
      />
      {name.trim() && !parsed.success && (
        <p className="text-xs text-danger" role="alert">
          {errorText("set.name_has_separator")}
        </p>
      )}
    </Shell>
  );
}

function MoveDialog({ set, sets, onClose }: { set: VocabularySet; sets: VocabularySet[]; onClose: () => void }) {
  const [parentId, setParentId] = useState(set.parentId ?? undefined);
  const update = useUpdateVocabularySetMutation();
  // A set cannot go into itself or anything below it.
  const excluded = new Set([set, ...descendantsOf(sets, set)].map((s) => s.id));

  return (
    <Shell
      title={`Di chuyển bộ “${set.name}”`}
      confirm="Di chuyển"
      disabled={(parentId ?? null) === set.parentId}
      pending={update.isPending}
      onConfirm={() => update.mutate({ id: set.id, parentId: parentId ?? null }, { onSuccess: onClose })}
      onClose={onClose}
    >
      <DeckPicker
        label="Chuyển vào bộ"
        value={parentId}
        onChange={setParentId}
        rootLabel="Không (cấp cao nhất)"
        excludeIds={excluded}
      />
    </Shell>
  );
}

function DeleteDialog({ set, sets, onClose }: { set: VocabularySet; sets: VocabularySet[]; onClose: () => void }) {
  const remove = useDeleteVocabularySetMutation();
  const subsets = descendantsOf(sets, set).length;
  const words = set.totals.new + set.totals.learning + set.totals.review + set.totals.relearning;

  return (
    <Shell
      title="Xoá bộ từ"
      confirm="Xoá"
      destructive
      pending={remove.isPending}
      onConfirm={() => remove.mutate(set.id, { onSuccess: onClose })}
      onClose={onClose}
    >
      <p className="text-sm text-muted-foreground">
        Xoá bộ <b className="text-foreground">{set.path}</b>, {subsets} bộ con và {words} từ? Không thể hoàn tác.
      </p>
    </Shell>
  );
}
