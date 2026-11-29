"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { VocabularySet } from "@/shared/vocabulary/set-schema";
import { buildAnkiText, downloadText, exportFileName } from "../lib/export-decks";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

const ALL = "all";

/** Writes one set, or every set, to a text file; each word keeps its set's name. */
export function ExportDialog({
  sets,
  initialSetId,
  onClose,
}: {
  sets: VocabularySet[];
  initialSetId?: string;
  onClose: () => void;
}) {
  const [setId, setSetId] = useState(initialSetId ?? ALL);
  const chosen = sets.filter((set) => (setId === ALL || set.id === setId) && set.itemCount > 0);
  const count = chosen.reduce((sum, set) => sum + set.itemCount, 0);
  const fileName = exportFileName(new Date(), sets.find((set) => set.id === setId)?.name);

  return (
    <Modal title="Xuất bộ" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (count === 0) return;
          const names = new Map(chosen.map((set) => [set.id, set.name]));
          downloadText(fileName, buildAnkiText(chosen.flatMap((set) => set.items), names));
          toast.success(`Đã xuất ${count} từ ra ${fileName}`);
          onClose();
        }}
      >
        <label className={FIELD_LABEL}>
          Bộ
          <select className={SELECT_CLASS} value={setId} onChange={(e) => setSetId(e.target.value)}>
            <option value={ALL}>Tất cả bộ</option>
            {sets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1.5 rounded-[8px] border border-border bg-panel px-3.5 py-3 text-sm">
          <b>{count} từ</b>
          {/* One chosen set is already named above, so only "every set" is broken down. */}
          {setId === ALL && (
            <div className="max-h-40 overflow-y-auto">
              {chosen.map((set) => (
                <div key={set.id} className="flex justify-between gap-3 text-xs text-muted-foreground">
                  <span className="wrap-anywhere">{set.name}</span>
                  <span className="tabular-nums">{set.itemCount}</span>
                </div>
              ))}
            </div>
          )}
          <span className="border-t border-border pt-1.5 text-xs text-ink-3 wrap-anywhere">Tên file: {fileName}</span>
        </div>
        <ModalActions confirm="Xuất file" onClose={onClose} disabled={count === 0} />
      </form>
    </Modal>
  );
}
