"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { errorText, type ErrorMessageKey } from "@/client/lib/api/error-message";
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, type VocabularyImportInput } from "@/shared/vocabulary/import-schema";
import { useImportVocabularyMutation } from "../api/mutations";
import { useDeckSelection } from "../hooks/use-deck-selection";
import { parseAnkiText } from "../lib/import-anki";
import { DeckPicker } from "./deck-picker";

const PREVIEW_ROWS = 20;
const HEAD = "px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-widest text-ink-3";

type Picked = ReturnType<typeof parseAnkiText>;

/** Pick an Anki text file, check what was read, then save it. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [parsed, setParsed] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState<ErrorMessageKey | null>(null);
  const [duplicates, setDuplicates] = useState<VocabularyImportInput["duplicates"]>("skip");
  const [setId, setSetId] = useDeckSelection();
  const importWords = useImportVocabularyMutation();
  const result = importWords.data;

  const pick = async (file: File | undefined) => {
    setParsed(null);
    setFileError(null);
    importWords.reset();
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) return setFileError("import.file_too_large");
    const next = parseAnkiText(await file.text());
    if (next.rows.length > IMPORT_MAX_ROWS) return setFileError("import.too_many_rows");
    if (next.rows.length + next.skipped.length === 0) return setFileError("file.empty");
    setParsed(next);
  };

  const needsDeck = parsed?.rows.some((row) => !row.deckPath);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl rounded-2xl p-6 gap-4 max-h-[90vh] overflow-y-auto" showCloseButton>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-foreground">Nhập từ vựng</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="flex flex-col gap-3 text-sm" role="status">
            <p className="font-semibold text-foreground">Đã nhập {result.created} từ.</p>
            <ul className="text-muted-foreground">
              <li>Bỏ qua {result.skippedDuplicates} từ trùng.</li>
              <li>
                Tạo {result.decksCreated.length} bộ mới
                {result.decksCreated.length > 0 && `: ${result.decksCreated.join(", ")}`}.
              </li>
              <li>{parsed?.skipped.length ?? 0} dòng không hợp lệ.</li>
            </ul>
            <Button size="sm" onClick={onClose} className="self-end h-9 rounded-xl">
              Xong
            </Button>
          </div>
        ) : (
          <>
            <input
              type="file"
              accept=".txt,.tsv,.csv,text/plain,text/csv,text/tab-separated-values"
              aria-label="Chọn file để nhập"
              onChange={(event) => void pick(event.target.files?.[0])}
              className="text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:cursor-pointer"
            />
            <p className="text-xs text-ink-3">
              File .txt xuất từ ReadingPro hoặc Anki (“Notes in Plain Text”, loại Basic). Tối đa 2 MB và{" "}
              {IMPORT_MAX_ROWS} dòng. Lịch ôn không được nhập.
            </p>
            {fileError && (
              <p className="text-sm text-danger" role="alert">
                {errorText(fileError)}
              </p>
            )}

            {parsed && (
              <>
                <div className="text-sm text-muted-foreground">
                  <b className="text-foreground">{parsed.rows.length}</b> dòng hợp lệ ·{" "}
                  <b className="text-foreground">{parsed.skipped.length}</b> dòng bỏ qua
                </div>
                {parsed.skipped.length > 0 && (
                  <ul className="max-h-24 overflow-y-auto rounded-xl border border-border px-3 py-2 text-xs text-danger">
                    {parsed.skipped.map(({ line, reason }) => (
                      <li key={line}>
                        Dòng {line}: {errorText(reason)}
                      </li>
                    ))}
                  </ul>
                )}

                {parsed.rows.length > 0 && (
                  <div className="max-h-56 shrink-0 overflow-y-auto rounded-xl border border-border">
                    <table className="w-full table-fixed text-xs">
                      <thead className="sticky top-0 bg-panel">
                        <tr>
                          <th className={HEAD}>Từ</th>
                          <th className={HEAD}>Nghĩa</th>
                          <th className={HEAD}>Bộ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.rows.slice(0, PREVIEW_ROWS).map((row, index) => (
                          <tr key={index} className="border-t border-border">
                            <td className="truncate px-2 py-1.5 font-semibold text-foreground">{row.term}</td>
                            <td className="truncate px-2 py-1.5 text-muted-foreground">{row.translation}</td>
                            <td className="truncate px-2 py-1.5 text-ink-3">{row.deckPath ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {needsDeck && (
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                    Bộ cho các dòng không ghi bộ
                    <DeckPicker value={setId} onChange={(id) => id && setSetId(id)} />
                  </label>
                )}

                <fieldset className="flex gap-4 text-sm">
                  <legend className="sr-only">Từ trùng</legend>
                  {(
                    [
                      ["skip", "Bỏ qua từ trùng"],
                      ["allow", "Vẫn thêm"],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="duplicates"
                        checked={duplicates === value}
                        onChange={() => setDuplicates(value)}
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={onClose} className="h-9 rounded-xl">
                    Huỷ
                  </Button>
                  <Button
                    size="sm"
                    disabled={parsed.rows.length === 0 || importWords.isPending}
                    onClick={() => importWords.mutate({ rows: parsed.rows, defaultSetId: setId, duplicates })}
                    className="h-9 rounded-xl gap-1.5"
                  >
                    {importWords.isPending && <Loader2 className="size-3.5 animate-spin" />}
                    Nhập
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
