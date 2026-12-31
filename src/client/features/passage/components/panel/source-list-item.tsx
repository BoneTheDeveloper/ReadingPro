"use client";

import { File, FileText, PlayCircle, Trash2, MoreVertical, Loader2, AlertTriangle, type LucideIcon } from "lucide-react";
import { cn } from "@/client/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/client/components/ui/dropdown-menu";
import { cefrBand, type PassageListItem } from "@/shared/passage/schema";
import { getFailureMessage } from "@/client/lib/api/error-message";
import { ProcessingStatus, type SourceType } from "@/shared/enums";

const SOURCE_TYPE_VISUAL: Record<SourceType, { icon: LucideIcon; color: string }> = {
  TEXT: { icon: FileText, color: "text-primary" },
  PDF: { icon: File, color: "text-gold" },
  YOUTUBE: { icon: PlayCircle, color: "text-coral" },
};

// Exhaustive on purpose: a new ProcessingStatus must be a compile error here,
// not a row that silently renders as normal and clickable.
function mapProcessingStatus(status: ProcessingStatus): "ready" | "pending" | "failed" {
  switch (status) {
    case ProcessingStatus.COMPLETED:
      return "ready";
    case ProcessingStatus.FAILED:
      return "failed";
    case ProcessingStatus.PENDING:
      return "pending";
  }
}

/** dd/mm/yyyy */
function formatDate(createdAt: Date): string {
  return createdAt.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "B1–B2 · 420 từ · 24/11/2026"; without a rated level that part is left out. */
function metaLine(item: PassageListItem): string {
  return [
    item.cefrLevel && cefrBand(item.cefrLevel),
    `${item.wordCount.toLocaleString("vi-VN")} từ`,
    formatDate(new Date(item.createdAt)),
  ]
    .filter(Boolean)
    .join(" · ");
}

interface SourceListItemProps {
  item: PassageListItem;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export function SourceListItem({ item, active, onSelect, onDelete }: SourceListItemProps) {
  const { icon: Icon, color } = SOURCE_TYPE_VISUAL[item.sourceType];
  const state = mapProcessingStatus(item.status);
  const isPending = state === "pending";
  const isFailed = state === "failed";
  // Only a ready row can be opened; pending has nothing yet, failed never will.
  const isInteractive = state === "ready";

  return (
    <div
      role="button"
      tabIndex={isInteractive ? 0 : -1}
      onClick={isInteractive ? onSelect : undefined}
      onKeyDown={(e) => {
        if (!isInteractive) return;
        if (e.key === "Enter" || e.key === " ") onSelect();
      }}
      className={cn(
        "group w-full px-[11px] py-2.5 flex items-center gap-[11px] rounded-[13px] border transition-all",
        !isInteractive
          ? "cursor-default opacity-70 border-transparent"
          : active
            ? "bg-surface border-primary shadow-card cursor-pointer"
            : "border-transparent hover:bg-surface hover:border-border cursor-pointer",
      )}
    >
      {isPending ? (
        <Loader2 className="w-[18px] h-[18px] shrink-0 text-primary animate-spin" />
      ) : isFailed ? (
        <AlertTriangle className="w-[18px] h-[18px] shrink-0 text-destructive" />
      ) : (
        <Icon className={cn("w-[18px] h-[18px] shrink-0", color)} strokeWidth={2} />
      )}
      <div className="flex-1 overflow-hidden">
        <div
          className={cn(
            "text-[13px] truncate leading-tight",
            active ? "font-semibold text-primary" : "font-medium text-foreground",
          )}
        >
          {item.title || (isPending ? "Đang tạo bài đọc" : isFailed ? "Bài đọc lỗi" : "")}
        </div>
        <p
          className={cn(
            "text-[11px] mt-px",
            // A failure is read in full; the other lines stay on one row.
            !isFailed && "truncate",
            isFailed
              ? "text-destructive"
              : isPending
                ? "text-muted-foreground"
                : active
                  ? "text-indigo-hover"
                  : "text-ink-3",
          )}
        >
          {isPending
            ? "Đang xử lý..."
            : isFailed
              ? getFailureMessage(item.failureReason)
              : metaLine(item)}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 p-1 rounded-lg text-muted-foreground/40 hover:text-foreground hover:bg-muted transition-all opacity-0 group-hover:opacity-100"
            aria-label="Tùy chọn"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="end" className="min-w-40">
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="text-destructive focus:text-destructive focus:bg-destructive/10 font-medium [&_svg]:text-destructive"
          >
            <Trash2 />
            Xóa nguồn
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
