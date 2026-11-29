"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { StatsPeriod, VocabularyStats } from "@/shared/vocabulary/stats-schema";
import { vocabularyQueries } from "../api/queries";
import { formatDuration } from "../lib/format-duration";
import { calendarDays, calendarLevel } from "../lib/study-calendar";
import { STATUS_STYLE } from "../lib/status-display";
import { StatsBarChart } from "./stats-bar-chart";

const PANEL = "min-w-0 rounded-[8px] border border-border bg-surface px-5 py-4";
const HEADING = "text-[17px] font-extrabold tracking-tight";
const LEVEL_COLORS = ["bg-muted", "bg-primary/25", "bg-primary/45", "bg-primary/70", "bg-primary"];

export function StatsPageClient() {
  const [periods, setPeriods] = useState<{ added: StatsPeriod; reviews: StatsPeriod }>({ added: "m1", reviews: "m1" });
  const [year, setYear] = useState<number>();
  const stats = useQuery(vocabularyQueries.stats({ ...periods, year })).data;

  return (
    <div className="flex-1 overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-4 py-6 pb-16 sm:px-8">
        <header className="flex flex-col gap-1.5">
          <Link to="/vocabulary" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            <ChevronLeft className="size-4" />
            Từ vựng
          </Link>
          <h1 className="text-[32px] font-extrabold leading-none tracking-tight">Thống kê</h1>
        </header>

        {!stats ? (
          <Loader2 className="mx-auto mt-10 size-5 animate-spin text-ink-3" />
        ) : (
          <>
            <Today today={stats.today} />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] gap-4">
              <StatsBarChart
                title="Từ đã thêm"
                series={stats.added}
                period={periods.added}
                onPeriod={(added) => setPeriods({ ...periods, added })}
              />
              <StatsBarChart
                title="Lượt ôn"
                series={stats.reviews}
                period={periods.reviews}
                onPeriod={(reviews) => setPeriods({ ...periods, reviews })}
              />
            </div>
            <Calendar calendar={stats.calendar} today={stats.today.date} onYear={setYear} />
            <Counts counts={stats.counts} />
          </>
        )}
      </div>
    </div>
  );
}

function Today({ today }: { today: VocabularyStats["today"] }) {
  const tiles = [
    { value: today.reviewed, label: "Thẻ đã học" },
    { value: formatDuration(today.studyMs), label: "Thời gian học" },
    { value: today.correctRate === null ? "—" : `${Math.round(today.correctRate * 100)}%`, label: "Nhớ đúng" },
    { value: today.added, label: "Từ mới thêm" },
  ];
  return (
    <section className={PANEL}>
      <h2 className={cn(HEADING, "mb-3.5")}>Hôm nay</h2>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(9em,1fr))] gap-3.5">
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col-reverse">
            <dt className="mt-1 text-[13px] text-muted-foreground">{tile.label}</dt>
            <dd className="text-[30px] font-extrabold leading-none tabular-nums">{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Calendar({
  calendar,
  today,
  onYear,
}: {
  calendar: VocabularyStats["calendar"];
  today: string;
  onYear: (year: number) => void;
}) {
  const thisYear = Number(today.slice(0, 4));
  return (
    <section className={PANEL}>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <h2 className={HEADING}>Lịch học</h2>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" className="rounded" aria-label="Năm trước" disabled={calendar.year <= calendar.firstYear} onClick={() => onYear(calendar.year - 1)}>
            <ChevronLeft />
          </Button>
          <b className="min-w-10 text-center text-[15px] tabular-nums">{calendar.year}</b>
          <Button variant="outline" size="icon-sm" className="rounded" aria-label="Năm sau" disabled={calendar.year >= thisYear} onClick={() => onYear(calendar.year + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="grid w-max auto-cols-[13px] grid-flow-col grid-rows-[repeat(7,13px)] gap-[3px]">
          {calendarDays(calendar.year, calendar.days, today).map((day, index) =>
            day ? (
              <span
                key={day.date}
                title={day.future ? day.date : `${day.date}: ${day.count} thẻ`}
                className={cn("rounded-[2px]", day.future ? "bg-muted/40" : LEVEL_COLORS[calendarLevel(day.count)])}
              />
            ) : (
              <span key={`lead-${index}`} />
            ),
          )}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[13px] text-muted-foreground">
        <span>{calendar.days.length} ngày có học</span>
        <span className="flex items-center gap-1 text-xs text-ink-3">
          Ít
          {LEVEL_COLORS.map((color) => (
            <span key={color} className={cn("size-3 rounded-[2px]", color)} />
          ))}
          Nhiều
        </span>
      </div>
    </section>
  );
}

function Counts({ counts }: { counts: VocabularyStats["counts"] }) {
  const rows = [
    { label: "Mới", value: counts.new, color: STATUS_STYLE.NEW.dot },
    { label: "Đang học", value: counts.learning, color: STATUS_STYLE.LEARNING.dot },
    { label: "Học lại", value: counts.relearning, color: STATUS_STYLE.RELEARNING.dot },
    { label: "Ôn định kỳ", value: counts.review, color: STATUS_STYLE.REVIEW.dot },
    { label: "Tạm hoãn", value: counts.suspended, color: "#9AABA8" },
  ];
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <section className={cn(PANEL, "lg:w-1/2")}>
      <h2 className={cn(HEADING, "mb-3.5")}>Số thẻ</h2>
      <div
        role="img"
        aria-label={rows.map((row) => `${row.label} ${row.value}`).join(", ")}
        className="flex h-6 gap-0.5 overflow-hidden rounded-[2px] bg-muted"
      >
        {rows
          .filter((row) => row.value > 0)
          .map((row) => (
            <span key={row.label} style={{ flex: `${row.value} 1 0`, background: row.color }} />
          ))}
      </div>
      <table className="mt-3 w-full text-sm">
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-border">
              <td className="py-1.5">
                <span className="mr-2 inline-block size-2.5 rounded-[2px]" style={{ background: row.color }} />
                {row.label}
              </td>
              <td className="py-1.5 text-right font-bold tabular-nums">{row.value}</td>
              <td className="w-14 py-1.5 text-right tabular-nums text-ink-3">
                {total ? `${Math.round((100 * row.value) / total)}%` : "0%"}
              </td>
            </tr>
          ))}
          <tr>
            <td className="py-2 font-bold">Tổng</td>
            <td className="py-2 text-right font-extrabold tabular-nums">{total}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </section>
  );
}
