import { Crown } from "lucide-react";
import { cn } from "@/client/lib/utils";

/** Marks a Pro feature where it is offered, so Free users know before they click. */
export function ProPill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-px text-[11px] font-bold leading-4 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200",
        className,
      )}
    >
      <Crown className="size-3" aria-hidden />
      Pro
    </span>
  );
}
