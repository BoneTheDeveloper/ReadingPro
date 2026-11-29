import { cn } from "@/client/lib/utils";
import type { StatsPeriod, StatsSeries } from "@/shared/vocabulary/stats-schema";

const PERIODS: Array<[StatsPeriod, string]> = [
  ["m1", "1 tháng"],
  ["m3", "3 tháng"],
  ["y1", "1 năm"],
];

const two = (value: number) => String(value).padStart(2, "0");

function labels(start: string, period: StatsPeriod) {
  const [year, month, day] = start.split("-").map(Number);
  if (period === "y1") {
    return { tick: `Thg ${month}`, title: `Tháng ${two(month)}/${year}` };
  }
  const date = `${two(day)}/${two(month)}`;
  return { tick: date, title: period === "m3" ? `Tuần từ ${date}/${year}` : `${date}/${year}` };
}

export function StatsBarChart({
  title,
  series,
  period,
  onPeriod,
}: {
  title: string;
  series: StatsSeries;
  period: StatsPeriod;
  onPeriod: (period: StatsPeriod) => void;
}) {
  const max = Math.max(1, ...series.buckets.map((bucket) => bucket.count));
  const step = Math.ceil(series.buckets.length / 5);
  const last = series.buckets.length - 1;

  return (
    <section className="min-w-0 rounded-[8px] border border-border bg-surface px-5 py-4">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-[17px] font-extrabold tracking-tight">{title}</h2>
        <div role="group" aria-label={`Khoảng thời gian của ${title}`} className="inline-flex h-8 overflow-hidden rounded border border-input">
          {PERIODS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => onPeriod(value)}
              className={cn(
                "cursor-pointer border-l border-input px-2.5 text-[13px] font-medium first:border-l-0",
                period === value && "bg-primary text-primary-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-2 text-[13px] text-muted-foreground">
        Tổng <b className="text-foreground">{series.total}</b>
      </p>
      <div role="img" aria-label={`${title}: tổng ${series.total}`} className="flex h-40 items-end gap-0.5 border-b border-input">
        {series.buckets.map((bucket, index) => {
          const shown = index === last || (bucket.count === max && bucket.count > 0);
          return (
            <div
              key={bucket.start}
              title={`${labels(bucket.start, period).title}: ${bucket.count}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            >
              <span className={cn("text-[11px] font-bold tabular-nums", !shown && "invisible")}>{bucket.count}</span>
              <span
                className={cn("w-full rounded-t-[2px]", index === last ? "bg-primary" : bucket.count === max ? "bg-indigo-hover" : "bg-primary/40")}
                // Leaves room above the tallest bar for its number.
                style={{ height: bucket.count ? `${Math.max(2, (85 * bucket.count) / max)}%` : "2px" }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-0.5">
        {series.buckets.map((bucket, index) => (
          <span key={bucket.start} className="flex-1 whitespace-nowrap text-[11px] tabular-nums text-ink-3">
            {(last - index) % step === 0 && index !== last ? labels(bucket.start, period).tick : ""}
          </span>
        ))}
      </div>
    </section>
  );
}
