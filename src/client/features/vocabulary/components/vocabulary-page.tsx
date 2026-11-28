"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { BookOpen, CheckCircle2, GraduationCap, Library } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { VocabularyList } from "./vocabulary-list";
import { VocabularySetList } from "./vocabulary-set-list";
import { VocabularyFormDialog } from "./vocabulary-form-dialog";
import { VocabularySetDialog } from "./vocabulary-set-dialog";
import { DeckActionDialog, type DeckAction } from "./deck-action-dialog";
import { ImportDialog } from "./import-dialog";
import { reviewQueries, vocabularyQueries, vocabularySetQueries } from "../api/queries";
import {
  useCreateVocabularyMutation,
  useDeleteVocabularyMutation,
  useUpdateVocabularyMutation,
} from "../api/mutations";
import { VocabularyStatus } from "@/shared/enums";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { getDuplicates } from "../lib/duplicates";
import { ankiFileName, buildAnkiText, downloadText } from "../lib/export-anki";
import { filterItems } from "../lib/filter-items";
import { listedDecks } from "../lib/listed-decks";

const PAGE_SIZE = 20;

type ViewTab = "words" | "sets";

const TAB_BASE =
  "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer";
const TAB_ON = "bg-primary text-white shadow-sm";

function StatCard({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: number;
  sublabel: string;
  accent: string;
}) {
  return (
    <div
      className="relative bg-white border rounded-lg pl-4 pr-2 py-4 overflow-hidden shadow-sm"
      style={{
        borderColor: `color-mix(in srgb, ${accent} 19%, transparent)`,
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        className="absolute top-0 left-0 bottom-0 w-1"
        style={{ background: accent }}
      />
      <div
        className="text-[10px] font-bold uppercase tracking-wide mb-2 lg:whitespace-nowrap"
        // Darkened toward the ink so small amber/green labels stay above 4.5:1.
        style={{ color: `color-mix(in srgb, ${accent} 70%, var(--foreground))` }}
      >
        {label}
      </div>
      <div className="text-3xl font-extrabold text-foreground leading-none mb-1">
        {value}
      </div>
      <div className="text-xs text-ink-3">{sublabel}</div>
    </div>
  );
}

const STAT_CONFIG: Array<{
  key: keyof import("@/shared/vocabulary/schema").VocabularyStats | "dueToday";
  label: string;
  sublabel: string;
  accent: string;
}> = [
  { key: "total", label: "Tổng", sublabel: "từ đã lưu", accent: "var(--foreground)" },
  { key: "dueToday", label: "Đến hạn hôm nay", sublabel: "cần ôn ngay", accent: "var(--success)" },
  { key: "new", label: "Mới", sublabel: "chưa học", accent: "var(--amber)" },
  { key: "learning", label: "Đang học", sublabel: "đang tiến", accent: "var(--primary)" },
  { key: "review", label: "Ôn định kỳ", sublabel: "ôn theo ngày", accent: "var(--success)" },
  { key: "relearning", label: "Học lại", sublabel: "vừa quên", accent: "var(--coral)" },
];

export function VocabularyPageClient() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<VocabularyStatus | "ALL">(
    "ALL",
  );
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<ViewTab>(
    searchParams.get("tab") === "sets" ? "sets" : "words",
  );
  const [openSetId, setOpenSetId] = useState<string | null>(null);
  const [deckAction, setDeckAction] = useState<DeckAction | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VocabularyItem | null>(null);

  const listQuery = useQuery(vocabularyQueries.list());
  const statsQuery = useQuery(vocabularyQueries.stats());
  const setsQuery = useQuery(vocabularySetQueries.list());
  const dueQuery = useQuery(reviewQueries.due());

  const items = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const stats = statsQuery.data;
  const total = stats?.total ?? items.length;
  const sets = setsQuery.data ?? [];
  const dueCount = dueQuery.data?.dueCount ?? 0;
  const newCount = dueQuery.data?.newCount ?? 0;
  const nothingToReview = dueQuery.isSuccess && dueCount + newCount === 0;

  const filteredItems = useMemo(
    () => filterItems(items, search, statusFilter),
    [items, search, statusFilter],
  );
  // Deleting the last word of the last page must not leave an empty page.
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE)));
  const pageItems = filteredItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleExport = () => {
    const paths = new Map(sets.map((set) => [set.id, set.path]));
    downloadText(ankiFileName(new Date()), buildAnkiText(filteredItems, paths));
  };

  const createItem = useCreateVocabularyMutation();
  const updateItem = useUpdateVocabularyMutation();
  const deleteItem = useDeleteVocabularyMutation();

  const dialogMode: "create" | "edit" = editingItem ? "edit" : "create";
  const dialogPending =
    dialogMode === "edit" ? updateItem.isPending : createItem.isPending;

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingItem(null);
    createItem.reset();
  };

  const handleDialogSubmit = (values: {
    term: string;
    translation: string;
    partofSpeech: VocabularyItem["partofSpeech"];
    vocabularySetId?: string;
  }) => {
    if (editingItem) {
      updateItem.mutate(
        { id: editingItem.id, ...values },
        { onSuccess: closeDialog },
      );
    } else {
      createItem.mutate(
        {
          term: values.term,
          translation: values.translation,
          partofSpeech: values.partofSpeech,
          vocabularySetId: values.vocabularySetId,
          sourceLanguage: "en",
          targetLanguage: "vi",
        },
        { onSuccess: closeDialog },
      );
    }
  };

  const handleAddClick = () => {
    setEditingItem(null);
    setDialogOpen(true);
  };

  const handleEdit = (item: VocabularyItem) => {
    setEditingItem(item);
    setDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    deleteItem.mutate(id);
  };

  const wOn = activeTab === "words";
  const sOn = activeTab === "sets";

  return (
    <div className="flex-1 overflow-y-auto bg-background">
      <div className="mx-auto max-w-[1020px] px-4 py-6 pb-16 sm:px-10 sm:py-10">
        <div className="mb-7 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-extrabold tracking-tight text-foreground mb-1">
              Từ vựng
            </h1>
          </div>
          {nothingToReview ? (
            <Button asChild size="sm" variant="secondary" className="h-9 rounded-xl gap-1.5 shrink-0">
              <Link to="/review">
                <CheckCircle2 className="size-3.5" />
                Đã ôn xong hôm nay
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm" className="h-9 rounded-xl gap-1.5 shrink-0">
              <Link to="/review" title={`${dueCount} đến hạn · ${newCount} mới`}>
                <GraduationCap className="size-3.5" />
                Ôn tất cả
                {dueCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-white/25">
                    {dueCount}
                  </span>
                )}
              </Link>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 mb-8 lg:grid-cols-6">
          {STAT_CONFIG.map(({ key, label, sublabel, accent }) => (
            <StatCard
              key={key}
              label={label}
              value={key === "dueToday" ? dueCount : (stats?.[key] ?? 0)}
              sublabel={sublabel}
              accent={accent}
            />
          ))}
        </div>

        <div className="flex bg-white border border-border rounded-xl p-0.5 max-w-xs mb-6">
          <button
            type="button"
            className={`${TAB_BASE} ${wOn ? TAB_ON : ""}`}
            onClick={() => setActiveTab("words")}
          >
            <BookOpen className="size-3.5" strokeWidth={2} />
            Từ vựng
            <span
              className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              style={{
                background: wOn ? "rgba(255,255,255,0.25)" : "var(--muted)",
                color: wOn ? "#fff" : "var(--ink-3)",
              }}
            >
              {total}
            </span>
          </button>
          <button
            type="button"
            className={`${TAB_BASE} ${sOn ? TAB_ON : ""}`}
            onClick={() => setActiveTab("sets")}
          >
            <Library className="size-3.5" strokeWidth={2} />
            Bộ từ
            <span
              className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              style={{
                background: sOn ? "rgba(255,255,255,0.25)" : "var(--muted)",
                color: sOn ? "#fff" : "var(--ink-3)",
              }}
            >
              {listedDecks(sets).length}
            </span>
          </button>
        </div>

        {activeTab === "words" && (
          <VocabularyList
            items={pageItems}
            total={filteredItems.length}
            page={currentPage}
            pageSize={PAGE_SIZE}
            search={search}
            statusFilter={statusFilter}
            loading={listQuery.isPending}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            onStatusFilterChange={(s) => {
              setStatusFilter(s);
              setPage(1);
            }}
            onPageChange={setPage}
            onAddClick={handleAddClick}
            onImport={() => setImportOpen(true)}
            // The set list supplies the deck of each word, so wait for it.
            onExport={filteredItems.length > 0 && setsQuery.isSuccess ? handleExport : undefined}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        )}

        {activeTab === "sets" && (
          <VocabularySetList
            sets={sets}
            loading={setsQuery.isPending}
            onOpenSet={setOpenSetId}
            onAction={setDeckAction}
          />
        )}
      </div>

      {openSetId && (
        <VocabularySetDialog
          key={openSetId}
          setId={openSetId}
          onClose={() => setOpenSetId(null)}
          onDelete={() => {
            setDeckAction({ type: "delete", setId: openSetId });
            setOpenSetId(null);
          }}
        />
      )}

      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}

      {deckAction && <DeckActionDialog action={deckAction} onClose={() => setDeckAction(null)} />}

      {/* Mounted only while open, so each opening starts from fresh fields. */}
      {dialogOpen && (
        <VocabularyFormDialog
          open
          mode={dialogMode}
          item={editingItem}
          pending={dialogPending}
          onSubmit={handleDialogSubmit}
          duplicates={getDuplicates(createItem.error)}
          onSaveAnyway={() =>
            createItem.variables &&
            createItem.mutate({ ...createItem.variables, allowDuplicate: true }, { onSuccess: closeDialog })
          }
          onDismissDuplicates={() => createItem.reset()}
          // Closing mid-save would hide a duplicate warning, so wait for the answer.
          onOpenChange={(next) => {
            if (!next && !dialogPending) closeDialog();
          }}
        />
      )}
    </div>
  );
}