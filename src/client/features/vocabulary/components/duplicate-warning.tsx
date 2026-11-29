"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import type { VocabularyDuplicate } from "@/shared/vocabulary/schema";

interface DuplicateWarningProps {
  existing: VocabularyDuplicate[];
  pending: boolean;
  onSaveAnyway: () => void;
  onCancel: () => void;
}

/** Shown instead of saving when the word and meaning exist; the user decides. */
export function DuplicateWarning({ existing, pending, onSaveAnyway, onCancel }: DuplicateWarningProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
    >
      <div className="flex items-center gap-1.5 font-semibold">
        <TriangleAlert className="size-3.5 shrink-0" />
        Từ này với nghĩa này đã có
      </div>
      <ul className="max-h-24 overflow-y-auto">
        {existing.map((item) => (
          <li key={item.id}>
            Đã có: <b>{item.term}</b> – {item.translation} trong {item.setName}
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={pending} className="h-8 rounded-lg">
          Huỷ lưu
        </Button>
        <Button type="button" size="sm" onClick={onSaveAnyway} disabled={pending} className="h-8 rounded-lg gap-1.5">
          {pending && <Loader2 className="size-3.5 animate-spin" />}
          Vẫn lưu
        </Button>
      </div>
    </div>
  );
}
