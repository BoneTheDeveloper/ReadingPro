import type { VocabularyStatus } from "@/shared/enums";
import type { ReviewCard } from "@/shared/vocabulary/review-schema";

const GROUPS: Array<{ label: string; statuses: VocabularyStatus[]; color: string }> = [
  { label: "Mới", statuses: ["NEW"], color: "text-blue-700 dark:text-blue-300" },
  { label: "Đang học", statuses: ["LEARNING", "RELEARNING"], color: "text-danger" },
  { label: "Đến hạn", statuses: ["REVIEW"], color: "text-success" },
];

/** What is left in the queue by kind, the current card's kind underlined, and a progress bar. */
export function ReviewProgress({ queue, rated }: { queue: ReviewCard[]; rated: number }) {
  const percent = Math.round((rated / (rated + queue.length)) * 100);
  return (
    <div className="mb-3 flex flex-col gap-2">
      <div className="flex justify-center gap-5 text-sm font-semibold">
        {GROUPS.map(({ label, statuses, color }) => {
          const current = queue[0] !== undefined && statuses.includes(queue[0].status);
          return (
            <span
              key={label}
              aria-current={current || undefined}
              className={`${color} ${current ? "underline underline-offset-4 decoration-2" : ""}`}
            >
              {label} {queue.filter((card) => statuses.includes(card.status)).length}
            </span>
          );
        })}
      </div>
      <div
        role="progressbar"
        aria-label="Tiến độ phiên ôn"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
