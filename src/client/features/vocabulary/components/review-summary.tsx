import { Link } from "react-router";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { StudyState } from "../lib/study-history";

/** What one session added up to. */
export function ReviewSummary({
  deckName,
  results,
  dueTomorrow,
}: {
  deckName?: string;
  results: StudyState["results"];
  dueTomorrow: number | null;
}) {
  const forgot = results.filter((result) => result.rating === "AGAIN");
  const words = [...new Set(forgot.map((result) => result.term))];
  const figures = [
    { value: results.length, label: "Thẻ đã ôn", color: "text-foreground" },
    { value: results.length - forgot.length, label: "Nhớ", color: "text-success" },
    { value: forgot.length, label: "Quên", color: "text-danger" },
  ];

  return (
    <div className="flex w-full max-w-[560px] flex-col gap-5 rounded-[8px] border border-border bg-surface p-8">
      <div className="text-center">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
          {results.length === 0
            ? "Hiện không có thẻ nào cần học"
            : `Đã xong ${deckName ? `bộ ${deckName}` : "mọi bộ"} hôm nay`}
        </h1>
        {dueTomorrow !== null && (
          <p className="mt-2 text-muted-foreground">
            Ngày mai có <b className="text-foreground">{dueTomorrow} thẻ</b> cần ôn.
          </p>
        )}
      </div>

      {results.length > 0 && (
        <dl className="grid grid-cols-3 divide-x divide-border rounded-[8px] border border-border">
          {figures.map((figure) => (
            <div key={figure.label} className="flex flex-col-reverse px-2 py-3.5 text-center">
              <dt className="mt-1 text-[13px] text-muted-foreground">{figure.label}</dt>
              <dd className={cn("text-[26px] font-extrabold leading-none tabular-nums", figure.color)}>{figure.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {words.length > 0 && (
        <div>
          <div className="mb-2 text-sm font-bold">Từ cần chú ý</div>
          <ul className="flex flex-wrap gap-1.5">
            {words.map((word) => (
              <li key={word} className="rounded bg-danger-soft px-2.5 py-1 text-sm font-semibold text-danger">
                {word}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-ink-3">Các từ này sẽ quay lại sớm trong lần học tới.</p>
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild className="h-9 rounded-[8px]">
          <Link to="/vocabulary">Về danh sách bộ</Link>
        </Button>
        <Button asChild variant="outline" className="h-9 rounded-[8px]">
          <Link to="/vocabulary/stats">Xem thống kê</Link>
        </Button>
      </div>
    </div>
  );
}
