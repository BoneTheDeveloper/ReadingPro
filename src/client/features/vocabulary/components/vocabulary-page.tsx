"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChevronDown, Settings } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import type { VocabularySet } from "@/shared/vocabulary/set-schema";
import { vocabularySetQueries } from "../api/queries";
import { AddWordDialog } from "./add-word-dialog";
import { CreateDeckDialog } from "./create-deck-dialog";
import { DeleteDeckDialog, DeckSettingsDialog } from "./deck-action-dialog";
import { DeckTable, type DeckAction } from "./deck-table";
import { ExportDialog } from "./export-dialog";
import { ImportDialog } from "./import-dialog";
import { StudySettingsDialog } from "./study-settings-dialog";

type Open =
  | { type: "add" | "create" | "import" | "study-settings" }
  | { type: DeckAction; set: VocabularySet }
  | null;

const HEADER_BUTTON = "h-9 rounded-[8px]";

export function VocabularyPageClient() {
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  return (
    <div className="flex-1 overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-[920px] flex-col gap-4 px-4 py-6 pb-16 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[32px] font-extrabold leading-none tracking-tight text-foreground">Từ vựng</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className={HEADER_BUTTON}>
              <Link to="/vocabulary/stats">Thống kê</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className={HEADER_BUTTON}>
              <Link to="/vocabulary/browse">Duyệt</Link>
            </Button>
            <Button variant="outline" size="sm" className={HEADER_BUTTON} onClick={() => setOpen({ type: "study-settings" })}>
              <Settings />
              Cài đặt
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className={HEADER_BUTTON}>
                  Thêm
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[200px]">
                <DropdownMenuItem onSelect={() => setOpen({ type: "add" })}>Thêm từ</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setOpen({ type: "create" })}>Tạo bộ</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setOpen({ type: "import" })}>Nhập bộ</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <DeckTable sets={sets} onAction={(type, set) => setOpen({ type, set })} />
      </div>

      {/* Mounted only while open, so each opening starts from fresh fields. */}
      {open?.type === "add" && <AddWordDialog onClose={close} />}
      {open?.type === "create" && <CreateDeckDialog onClose={close} />}
      {open?.type === "import" && <ImportDialog onClose={close} />}
      {open?.type === "study-settings" && <StudySettingsDialog onClose={close} />}
      {open?.type === "settings" && <DeckSettingsDialog set={open.set} onClose={close} />}
      {open?.type === "export" && <ExportDialog sets={sets} initialSetId={open.set.id} onClose={close} />}
      {open?.type === "delete" && <DeleteDeckDialog set={open.set} onClose={close} />}
    </div>
  );
}
