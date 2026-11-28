"use client";

import { useState } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronRight, FolderInput, GraduationCap, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import type { VocabularySet } from "@/shared/vocabulary/set-schema";
import { deckDepth, descendantsOf, visibleDecks } from "../lib/deck-tree";
import { listedDecks } from "../lib/listed-decks";
import type { DeckAction } from "./deck-action-dialog";

interface VocabularySetListProps {
  sets: VocabularySet[];
  loading: boolean;
  onOpenSet: (id: string) => void;
  onAction: (action: DeckAction) => void;
}

const HEAD = "text-[10px] font-bold uppercase tracking-widest text-ink-3";
// Narrower on a phone, where the name must keep its room.
const COUNT_WIDTH = "w-10 shrink-0 text-center sm:w-20";
const COUNT = `${COUNT_WIDTH} text-sm font-semibold tabular-nums`;
const ACTIONS_WIDTH = "w-8 shrink-0 sm:w-32";

/** A count column: coloured when there is something, faded at zero. */
function Count({ value, color }: { value: number; color: string }) {
  return <div className={`${COUNT} ${value > 0 ? color : "text-ink-3/60"}`}>{value}</div>;
}

/** Anki's deck screen: the tree, with counts that include every set below. */
export function VocabularySetList({ sets, loading, onOpenSet, onAction }: VocabularySetListProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  };

  const listed = listedDecks(sets);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{listed.length} bộ từ trong thư viện</span>
        <Button size="sm" variant="outline" onClick={() => onAction({ type: "create" })} className="h-9 rounded-xl gap-1.5">
          <Plus className="size-3.5" strokeWidth={2.5} />
          Tạo bộ
        </Button>
      </div>

      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="flex items-center px-3 py-2.5 bg-panel border-b border-border sm:px-4">
          <div className={`flex-1 min-w-0 ${HEAD}`}>Bộ từ</div>
          {(
            [
              ["Mới", "Mới", "Từ chưa học"],
              ["Đang học", "Học", "Đang học và học lại"],
              ["Đến hạn", "Hạn", "Thẻ đã học đang đến hạn"],
            ] as const
          ).map(([label, short, title]) => (
            <div key={label} className={`${COUNT_WIDTH} ${HEAD}`} title={title}>
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </div>
          ))}
          <div className={ACTIONS_WIDTH} />
        </div>

        {loading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="px-4 py-3">
                <div className="h-4 w-1/3 rounded bg-muted animate-pulse" />
              </div>
            ))}
          </div>
        ) : listed.length === 0 ? (
          <div className="py-12 text-center text-xs text-ink-3">
            Chưa có bộ từ nào. Bấm “Tạo bộ” hoặc lưu từ trong không gian học tập.
          </div>
        ) : (
          visibleDecks(listed, collapsed).map((set) => {
            const below = descendantsOf(sets, set);
            const studiedToday = set.studiedToday || below.some((s) => s.studiedToday);
            const isOpen = !collapsed.has(set.id);
            return (
              <div
                key={set.id}
                data-testid="deck-row"
                className="flex items-center px-3 py-2.5 border-b border-border last:border-b-0 sm:px-4"
              >
                <div className="flex-1 min-w-0 flex items-center gap-1.5" style={{ paddingLeft: deckDepth(set) * 22 }}>
                  {below.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggle(set.id)}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Thu gọn" : "Mở rộng"} ${set.name}`}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground cursor-pointer hover:bg-muted"
                    >
                      {isOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                    </button>
                  ) : (
                    <span className="size-6 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenSet(set.id)}
                    className="truncate text-left text-sm font-semibold text-foreground cursor-pointer hover:text-indigo-hover"
                  >
                    {set.name}
                  </button>
                  {studiedToday && (
                    <span title="Hôm nay đã học" aria-label="Hôm nay đã học" className="size-1.5 shrink-0 rounded-full bg-success" />
                  )}
                </div>

                <Count value={set.totals.new} color="text-blue-700 dark:text-blue-300" />
                <Count value={set.totals.learning + set.totals.relearning} color="text-danger" />
                <Count value={set.totals.due} color="text-success" />

                <div className={`${ACTIONS_WIDTH} flex items-center justify-end gap-2`}>
                  <Link to={`/review?setId=${set.id}`} className="hidden text-xs font-semibold text-primary hover:underline sm:inline">
                    Ôn tập
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Tác vụ cho bộ ${set.name}`}
                        className="flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground cursor-pointer hover:border-primary hover:text-indigo-hover"
                      >
                        <MoreVertical className="size-[15px]" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[160px]">
                      {/* The row has no room for this link on a phone. */}
                      <DropdownMenuItem asChild className="sm:hidden">
                        <Link to={`/review?setId=${set.id}`}>
                          <GraduationCap className="size-3.5 text-muted-foreground" />
                          Ôn tập
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onAction({ type: "create", parentId: set.id })}>
                        <Plus className="size-3.5 text-muted-foreground" />
                        Thêm bộ con
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onAction({ type: "rename", setId: set.id })}>
                        <Pencil className="size-3.5 text-muted-foreground" />
                        Đổi tên
                      </DropdownMenuItem>
                      {!set.isDefault && (
                        <>
                          <DropdownMenuItem onSelect={() => onAction({ type: "move", setId: set.id })}>
                            <FolderInput className="size-3.5 text-muted-foreground" />
                            Di chuyển
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => onAction({ type: "delete", setId: set.id })}
                            className="text-danger focus:bg-danger-soft focus:text-danger"
                          >
                            <Trash2 className="size-3.5 text-danger" />
                            Xoá
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
