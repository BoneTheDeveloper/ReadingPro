"use client";

import { Link } from "react-router";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { useIsPro } from "@/client/features/subscription";
import { cn } from "@/client/lib/utils";
import { ProPill } from "./pro-pill";
import type { VocabularySet } from "@/shared/vocabulary/set-schema";

export type DeckAction = "quiz" | "settings" | "export" | "delete";

const ROW =
  "grid grid-cols-[minmax(0,1fr)_44px_44px_44px_92px] items-center gap-1 border-b border-border px-3 py-1.5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_64px_64px_64px_112px]";

/** A count column: coloured when there is something, faded at zero. */
function Count({ value, color }: { value: number; color: string }) {
  return (
    <span className={cn("text-right text-[15px] tabular-nums", value > 0 ? `${color} font-bold` : "text-ink-3/60")}>
      {value}
    </span>
  );
}

/** Every set with the cards waiting today. */
export function DeckTable({
  sets,
  onAction,
}: {
  sets: VocabularySet[];
  onAction: (action: DeckAction, set: VocabularySet) => void;
}) {
  const isPro = useIsPro();
  return (
    <section className="rounded-[8px] border border-border bg-surface">
      <div className={cn(ROW, "rounded-t-[7px] bg-panel text-xs font-bold text-muted-foreground")}>
        <span className="pl-1">Bộ từ</span>
        <span className="text-right">Mới</span>
        <span className="text-right">
          <span className="sm:hidden">Học</span>
          <span className="hidden sm:inline">Đang học</span>
        </span>
        <span className="text-right">
          <span className="sm:hidden">Hạn</span>
          <span className="hidden sm:inline">Đến hạn</span>
        </span>
        <span />
      </div>
      {sets.map((set) => (
        <div key={set.id} data-testid="deck-row" className={ROW}>
          <Link
            to={`/review?setId=${set.id}`}
            className="truncate px-1 py-1.5 text-[15px] font-semibold text-foreground hover:text-indigo-hover hover:underline"
          >
            {set.name}
          </Link>
          <Count value={set.today.new} color="text-blue-700 dark:text-blue-300" />
          <Count value={set.today.learning} color="text-danger" />
          <Count value={set.today.due} color="text-success" />
          <div className="flex justify-end gap-1">
            <Button asChild variant="outline" size="sm" className="h-8 rounded-[8px] px-2.5">
              <Link to={`/review?setId=${set.id}`}>Học</Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="rounded-[8px]" aria-label={`Tác vụ cho bộ ${set.name}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[180px]">
                <DropdownMenuItem onSelect={() => onAction("quiz", set)}>
                  Ôn tập bằng AI
                  {!isPro && <ProPill className="ml-auto" />}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAction("settings", set)}>Cài đặt bộ</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAction("export", set)}>Xuất bộ</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => onAction("delete", set)}
                  className="text-danger focus:bg-danger-soft focus:text-danger"
                >
                  Xoá
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      ))}
    </section>
  );
}
