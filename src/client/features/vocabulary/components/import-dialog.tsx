"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { errorText, type ErrorMessageKey } from "@/client/lib/api/error-message";
import { cn } from "@/client/lib/utils";
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, type VocabularyImportInput } from "@/shared/vocabulary/import-schema";
import { useImportVocabularyMutation } from "../api/mutations";
import { vocabularyQueries, vocabularySetQueries } from "../api/queries";
import { useDeckSelection } from "../hooks/use-deck-selection";
import { parseAnkiText } from "../lib/import-anki";
import { previewImport } from "../lib/import-preview";
import { DeckPicker } from "./deck-picker";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

const DECK_ROW = "grid grid-cols-[minmax(0,1fr)_56px_88px] items-center gap-2.5 px-3 py-2";

type Picked = ReturnType<typeof parseAnkiText> & { fileName: string };

/** Pick a text file, check which sets it holds, then save its words. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState<ErrorMessageKey | null>(null);
  const [duplicates, setDuplicates] = useState<VocabularyImportInput["duplicates"]>("skip");
  const [setId, setSetId] = useDeckSelection();
  const sets = useQuery(vocabularySetQueries.list()).data;
  const saved = useQuery(vocabularyQueries.list()).data;
  const importWords = useImportVocabularyMutation();

  const preview =
    picked && sets && saved
      ? previewImport(picked.rows, saved, sets.map((set) => set.name), duplicates)
      : null;

  const pick = async (file: File | undefined) => {
    setPicked(null);
    setFileError(null);
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) return setFileError("import.file_too_large");
    const parsed = parseAnkiText(await file.text());
    if (parsed.rows.length > IMPORT_MAX_ROWS) return setFileError("import.too_many_rows");
    if (parsed.rows.length + parsed.skipped.length === 0) return setFileError("file.empty");
    setPicked({ ...parsed, fileName: file.name });
  };

  return (
    <Modal title="Nhập bộ" onClose={onClose} className="sm:max-w-lg">
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!picked || !preview?.total) return;
          importWords.mutate(
            { rows: picked.rows, defaultSetId: setId, duplicates },
            {
              onSuccess: (result) => {
                toast.success(`Đã nhập ${result.created} từ, tạo ${result.decksCreated.length} bộ mới`);
                onClose();
              },
            },
          );
        }}
      >
        {!picked ? (
          <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-[8px] border border-dashed border-input bg-panel px-4 py-8 text-center text-sm font-semibold focus-within:ring-2 focus-within:ring-primary">
            Chọn file
            <span className="text-xs font-normal text-ink-3">
              File .txt, tối đa 2 MB và {IMPORT_MAX_ROWS} dòng.
            </span>
            <input
              type="file"
              accept=".txt,.tsv,.csv,text/plain,text/csv,text/tab-separated-values"
              aria-label="Chọn file để nhập"
              onChange={(event) => void pick(event.target.files?.[0])}
              className="absolute size-px opacity-0"
            />
          </label>
        ) : (
          <div className="flex items-center gap-2.5 text-sm">
            <b className="flex-1 wrap-anywhere">{picked.fileName}</b>
            <Button type="button" variant="outline" size="sm" onClick={() => setPicked(null)} className="h-8 rounded-[8px]">
              Đổi file
            </Button>
          </div>
        )}
        {fileError && (
          <p className="text-sm text-danger" role="alert">
            {errorText(fileError)}
          </p>
        )}

        {picked && picked.skipped.length > 0 && (
          <ul className="max-h-24 overflow-y-auto rounded-[8px] border border-border px-3 py-2 text-xs text-danger">
            {picked.skipped.map(({ line, reason }) => (
              <li key={line}>
                Dòng {line}: {errorText(reason)}
              </li>
            ))}
          </ul>
        )}

        {preview && (
          <>
            {preview.decks.length > 0 && (
              <div className="max-h-56 shrink-0 overflow-y-auto rounded-[8px] border border-border">
                <div className={cn(DECK_ROW, "border-b border-border bg-panel text-xs font-bold text-muted-foreground")}>
                  <span>Bộ trong file</span>
                  <span className="text-right">Số từ</span>
                  <span />
                </div>
                {preview.decks.map((deck) => (
                  <div key={deck.name} className={cn(DECK_ROW, "border-b border-border text-sm last:border-b-0")}>
                    <span className="wrap-anywhere">{deck.name}</span>
                    <span className="text-right tabular-nums">{deck.count}</span>
                    <span
                      className={cn(
                        "justify-self-end rounded px-2 py-0.5 text-xs font-semibold",
                        deck.exists ? "bg-muted text-muted-foreground" : "bg-primary/10 text-indigo-hover",
                      )}
                    >
                      {deck.exists ? "Đã có" : "Tạo mới"}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              {preview.withoutDeck > 0 && (
                <label className={FIELD_LABEL}>
                  {preview.withoutDeck} từ không ghi bộ, đưa vào
                  <DeckPicker value={setId} onChange={setSetId} />
                </label>
              )}
              <label className={FIELD_LABEL}>
                {preview.dupes} từ đã có
                <select
                  className={SELECT_CLASS}
                  value={duplicates}
                  onChange={(e) => setDuplicates(e.target.value as VocabularyImportInput["duplicates"])}
                >
                  <option value="skip">Bỏ qua</option>
                  <option value="allow">Vẫn thêm bản trùng</option>
                </select>
              </label>
            </div>
          </>
        )}

        <ModalActions
          confirm={preview ? `Nhập ${preview.total} từ` : "Nhập"}
          onClose={onClose}
          disabled={!preview?.total}
          pending={importWords.isPending}
        />
      </form>
    </Modal>
  );
}
