import { Link } from "react-router";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import type { ReviewRating } from "@/shared/enums";
import { formatDuration } from "../lib/format-duration";
import { RATING_ORDER } from "../lib/review-shortcuts";
import type { SessionTally } from "../lib/session-tally";

const LABELS: Record<ReviewRating, string> = { AGAIN: "Quên", HARD: "Khó", GOOD: "Được", EASY: "Dễ" };

export function ReviewSummary({ cardsReviewed, tally }: { cardsReviewed: number; tally: SessionTally }) {
  return (
    <>
      <CheckCircle2 className="size-10 text-success" />
      <div className="text-lg font-bold text-foreground">Hoàn thành phiên ôn tập</div>
      <p className="text-sm text-muted-foreground">
        Bạn đã chấm {cardsReviewed} lượt thẻ trong {formatDuration(tally.durationMs)}.
      </p>
      <dl className="my-2 grid w-full max-w-sm grid-cols-4 gap-2">
        {RATING_ORDER.map((rating) => (
          <div key={rating} className="rounded-xl bg-muted py-2">
            <dt className="text-xs text-muted-foreground">{LABELS[rating]}</dt>
            <dd className="text-xl font-extrabold text-foreground">{tally.grades[rating]}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild variant="outline" className="h-10 rounded-xl">
          <Link to="/vocabulary?tab=sets">Ôn tiếp bộ khác</Link>
        </Button>
        <Button asChild className="h-10 rounded-xl">
          <Link to="/vocabulary">Về trang từ vựng</Link>
        </Button>
      </div>
    </>
  );
}
