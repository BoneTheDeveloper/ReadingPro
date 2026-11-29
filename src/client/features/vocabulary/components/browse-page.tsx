"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChevronLeft, Search } from "lucide-react";
import { Input } from "@/client/components/ui/input";
import { cn } from "@/client/lib/utils";
import { VocabularyStatus } from "@/shared/enums";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { vocabularyQueries, vocabularySetQueries } from "../api/queries";
import {
  browseItems,
  matchesFilter,
  type BrowseFilter,
  type BrowseSort,
  type SortKey,
} from "../lib/browse-filters";
import { formatDate } from "../lib/format-date";
import { STATUS_LABEL, STATUS_STYLE } from "../lib/status-display";
import { BrowseDetail } from "./browse-detail";

const GRID = "grid grid-cols-[minmax(110px,1fr)_minmax(110px,1.4fr)_100px] items-center gap-3 px-4";

const COLUMNS: Array<[SortKey, string]> = [
  ["term", "Từ"],
  ["translation", "Nghĩa"],
  ["due", "Đến hạn"],
];

type SideEntry = { filter: NonNullable<BrowseFilter>; label: string; dot?: string };

/** Every saved word: one sidebar filter at a time, search, sort and edit. */
export function BrowsePageClient() {
  const items = useQuery(vocabularyQueries.list()).data ?? [];
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const [filter, setFilter] = useState<BrowseFilter>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<BrowseSort>({ key: "saved", dir: -1 });
  const [selectedId, setSelectedId] = useState<string>();

  const now = new Date();
  const rows = browseItems(items, { filter, search, sort }, now);
  const selected = items.find((item) => item.id === selectedId);

  const sections: Array<{ title: string; entries: SideEntry[] }> = [
    {
      title: "Hôm nay",
      entries: [
        { filter: { key: "today", id: "due" }, label: "Đến hạn", dot: "var(--success)" },
        { filter: { key: "today", id: "overdue" }, label: "Quá hạn", dot: "var(--danger)" },
        { filter: { key: "today", id: "added" }, label: "Mới thêm", dot: "#1D4ED8" },
        { filter: { key: "today", id: "studied" }, label: "Đã học", dot: "#748985" },
      ],
    },
    {
      title: "Trạng thái",
      entries: Object.values(VocabularyStatus).map((status) => ({
        filter: { key: "status", id: status },
        label: STATUS_LABEL[status],
        dot: STATUS_STYLE[status].dot,
      })),
    },
    {
      title: "Bộ",
      entries: sets.map((set) => ({ filter: { key: "deck", id: set.id }, label: set.name })),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="flex h-15 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
        <Link to="/vocabulary" className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary hover:underline">
          <ChevronLeft className="size-4" />
          Từ vựng
        </Link>
        <h1 className="text-lg font-extrabold">Duyệt</h1>
      </header>

      <div className="flex flex-wrap items-stretch xl:min-h-0 xl:flex-1 xl:flex-nowrap">
        <nav aria-label="Bộ lọc" className="min-w-0 flex-[1_1_230px] overflow-auto border-r border-border bg-panel py-2 xl:max-w-[260px]">
          <SideButton label="Tất cả từ" count={items.length} on={!filter} onClick={() => setFilter(null)} />
          {sections.map((section) => (
            <div key={section.title}>
              <h2 className="mb-1 mt-3.5 px-3 text-xs font-bold text-muted-foreground">{section.title}</h2>
              {section.entries.map((entry) => {
                const on = filter?.key === entry.filter.key && filter.id === entry.filter.id;
                return (
                  <SideButton
                    key={entry.filter.id}
                    label={entry.label}
                    dot={entry.dot ?? "transparent"}
                    count={items.filter((item) => matchesFilter(item, entry.filter, now)).length}
                    on={on}
                    onClick={() => setFilter(on ? null : entry.filter)}
                  />
                );
              })}
            </div>
          ))}
        </nav>

        <section aria-label="Danh sách từ" className="min-w-0 flex-[999_1_460px] overflow-auto bg-surface">
          <div className="min-w-[400px]">
            <div className="sticky top-0 z-10 h-15 border-b border-border bg-surface px-4 py-2.5">
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <Input
                  type="search"
                  aria-label="Tìm từ hoặc nghĩa"
                  placeholder="Tìm từ hoặc nghĩa"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="pl-9"
                />
              </label>
            </div>
            <div className={cn(GRID, "sticky top-15 z-10 border-b border-border bg-surface py-2")}>
              {COLUMNS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={`Sắp xếp theo ${label}`}
                  onClick={() => setSort({ key, dir: sort.key === key ? (sort.dir === 1 ? -1 : 1) : 1 })}
                  className="flex cursor-pointer items-center gap-1 text-left text-xs font-bold text-muted-foreground"
                >
                  {label}
                  <span className="text-primary">{sort.key === key ? (sort.dir === 1 ? "↑" : "↓") : ""}</span>
                </button>
              ))}
            </div>
            {rows.map((item) => (
              <Row key={item.id} item={item} now={now} on={item.id === selectedId} onSelect={() => setSelectedId(item.id)} />
            ))}
            {rows.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink-3">Không có từ nào khớp.</p>}
          </div>
        </section>

        <aside aria-label="Chi tiết từ" className="flex min-w-0 flex-[1_1_320px] flex-col overflow-auto border-l border-border bg-surface xl:max-w-[360px]">
          {selected ? (
            <BrowseDetail key={selected.id} item={selected} />
          ) : (
            <p className="px-5 py-12 text-center text-sm text-ink-3">Chọn một từ để xem và sửa.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function SideButton({
  label,
  count,
  dot,
  on,
  onClick,
}: {
  label: string;
  count: number;
  dot?: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("flex min-h-8.5 w-full cursor-pointer items-center gap-2 px-3 py-1 text-left text-sm hover:bg-muted", on && "bg-primary/10 font-bold")}
    >
      {dot && <span className="size-2 shrink-0 rounded-full" style={{ background: dot }} />}
      <span className="truncate">{label}</span>
      <span className="ml-auto text-xs tabular-nums text-ink-3">{count}</span>
    </button>
  );
}

function Row({ item, now, on, onSelect }: { item: VocabularyItem; now: Date; on: boolean; onSelect: () => void }) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const isNew = item.status === "NEW";
  const overdue = !isNew && item.dueAt < today;
  const dueToday = !isNew && !overdue && item.dueAt.toDateString() === now.toDateString();

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onSelect}
      className={cn(
        GRID,
        "w-full cursor-pointer border-b border-border py-2 text-left text-sm hover:bg-muted",
        on && "bg-primary/10",
        item.suspended && "italic text-amber-text",
      )}
    >
      <span className="truncate font-bold">{item.term}</span>
      <span className="truncate">{item.translation}</span>
      <span className={cn("tabular-nums", overdue && "font-semibold text-danger", dueToday && "font-semibold text-success")}>
        {isNew ? "—" : dueToday ? "Hôm nay" : formatDate(item.dueAt)}
      </span>
    </button>
  );
}
