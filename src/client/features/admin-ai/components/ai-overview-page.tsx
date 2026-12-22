import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, OctagonAlert } from "lucide-react";
import { SingleChoice } from "@/client/components/option-chips";
import { getErrorMessage } from "@/client/lib/api/error-message";
import { cn } from "@/client/lib/utils";
import type { AiOverview, AiOverviewWindow } from "@/shared/ai-job/overview";
import { adminAiQueries } from "../api/queries";

const WINDOW_OPTIONS = [
  { value: "24h", label: "24 giờ" },
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
] as const satisfies readonly { value: AiOverviewWindow; label: string }[];

const KIND_LABELS: Record<string, string> = { PASSAGE: "Bài đọc", ARTIFACT: "Học liệu", QUIZ: "Bài ôn" };

const number = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

function formatMs(ms: number | null): string {
  if (ms == null) return "–";
  return ms < 1_000 ? `${ms} ms` : `${(ms / 1_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} s`;
}

/** Admin: how model calls and AI jobs behaved, across all users. Refreshes every minute. */
export function AiOverviewPage() {
  const [range, setRange] = useState<AiOverviewWindow>("7d");
  const query = useQuery({ ...adminAiQueries.overview(range), placeholderData: keepPreviousData });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Theo dõi AI</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Lượt gọi model và job AI của mọi người dùng. Không lưu nội dung người dùng.
            </p>
          </div>
          <div className="w-full sm:w-72">
            <SingleChoice options={WINDOW_OPTIONS} value={range} onChange={setRange} />
          </div>
        </div>

        {query.data ? (
          <Overview data={query.data} />
        ) : query.isPending ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : (
          <p className="text-sm text-destructive">{getErrorMessage(query.error)}</p>
        )}
      </div>
    </div>
  );
}

function Overview({ data }: { data: AiOverview }) {
  const calls = data.calls.reduce((sum, row) => sum + row.calls, 0);
  const errors = data.calls.reduce((sum, row) => sum + row.errors, 0);
  const timeouts = data.calls.reduce((sum, row) => sum + row.timeouts, 0);
  const inputTokens = data.calls.reduce((sum, row) => sum + row.inputTokens, 0);
  const outputTokens = data.calls.reduce((sum, row) => sum + row.outputTokens, 0);
  const jobs = data.jobs.reduce((sum, row) => sum + row.total, 0);
  const failedJobs = data.jobs.reduce((sum, row) => sum + row.failed, 0);
  const refunded = data.jobs.reduce((sum, row) => sum + row.refunded, 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Lượt gọi model" value={number.format(calls)} />
        <StatTile
          label="Gọi lỗi hoặc timeout"
          value={calls ? percent.format((errors + timeouts) / calls) : "–"}
          detail={`${number.format(errors)} lỗi · ${number.format(timeouts)} timeout`}
          status={calls ? rateStatus((errors + timeouts) / calls) : undefined}
        />
        <StatTile
          label="Job thất bại"
          value={jobs ? percent.format(failedJobs / jobs) : "–"}
          detail={`${number.format(failedJobs)} / ${number.format(jobs)} job · ${number.format(refunded)} đã hoàn lượt`}
          status={jobs ? rateStatus(failedJobs / jobs) : undefined}
        />
        <StatTile
          label="Token"
          value={number.format(inputTokens + outputTokens)}
          detail={`${number.format(inputTokens)} vào · ${number.format(outputTokens)} ra`}
        />
      </div>

      <Panel title="Lượt gọi theo ngày" description="Theo giờ UTC. Di chuột lên cột để xem lỗi và timeout.">
        <DailyCalls data={data} />
      </Panel>

      <Panel title="Theo tính năng và model">
        <Table
          empty="Chưa có lượt gọi nào trong khoảng này."
          head={["Tính năng", "Model", "Lượt gọi", "Lỗi", "Timeout", "p50", "p95", "Lâu nhất", "Token vào", "Token ra"]}
          numericFrom={2}
          rows={data.calls.map((row) => [
            row.feature,
            row.model,
            number.format(row.calls),
            number.format(row.errors),
            number.format(row.timeouts),
            formatMs(row.p50Ms),
            formatMs(row.p95Ms),
            formatMs(row.maxMs),
            number.format(row.inputTokens),
            number.format(row.outputTokens),
          ])}
        />
      </Panel>

      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Job theo loại" description="Thời gian là trung vị từ lúc tạo đến khi xong hoặc lỗi.">
          <Table
            empty="Chưa có job nào."
            head={["Loại", "Tổng", "Xong", "Lỗi", "Đang chạy", "Hoàn lượt", "Thời gian"]}
            numericFrom={1}
            rows={data.jobs.map((row) => [
              KIND_LABELS[row.kind] ?? row.kind,
              number.format(row.total),
              number.format(row.completed),
              number.format(row.failed),
              number.format(row.open),
              number.format(row.refunded),
              formatMs(row.p50Ms),
            ])}
          />
        </Panel>
        <Panel title="Lý do thất bại">
          <Table
            empty="Không có job thất bại."
            head={["Loại", "Mã lỗi", "Số lần", "Gần nhất"]}
            numericFrom={2}
            rows={data.failureReasons.map((row) => [
              KIND_LABELS[row.kind] ?? row.kind,
              <code key="code" className="text-xs">{row.errorCode}</code>,
              number.format(row.count),
              dateTime.format(new Date(row.lastAt)),
            ])}
          />
        </Panel>
      </div>

      <Panel title="Job thất bại gần đây" description="50 job mới nhất. Mã đối tượng giúp tra lại trong cơ sở dữ liệu.">
        <Table
          empty="Không có job thất bại."
          head={["Lúc tạo", "Loại", "Đối tượng", "Lần", "Mã lỗi", "Chi tiết", "Hoàn lượt"]}
          numericFrom={7}
          rows={data.recentFailures.map((row) => [
            dateTime.format(new Date(row.createdAt)),
            KIND_LABELS[row.kind] ?? row.kind,
            <code key="entity" className="text-xs" title={row.entityId}>{row.entityId.slice(0, 8)}</code>,
            number.format(row.attempt),
            <code key="code" className="text-xs">{row.errorCode ?? "unknown"}</code>,
            <span key="message" className="line-clamp-2 max-w-md break-words text-muted-foreground" title={row.errorMessage ?? undefined}>
              {row.errorMessage ?? "–"}
            </span>,
            row.quotaRefunded ? "Có" : "Không",
          ])}
        />
      </Panel>
    </div>
  );
}

type Status = "good" | "warning" | "critical";

/** Under 2% is healthy, under 10% worth a look, above that broken. */
function rateStatus(rate: number): Status {
  return rate >= 0.1 ? "critical" : rate >= 0.02 ? "warning" : "good";
}

const STATUS_STYLE: Record<Status, { label: string; icon: typeof CheckCircle2; className: string }> = {
  good: { label: "Ổn định", icon: CheckCircle2, className: "bg-success-soft text-success" },
  warning: { label: "Cần xem", icon: AlertTriangle, className: "bg-amber-soft text-amber-text" },
  critical: { label: "Cao", icon: OctagonAlert, className: "bg-destructive/10 text-destructive" },
};

function StatTile({ label, value, detail, status }: { label: string; value: string; detail?: string; status?: Status }) {
  const style = status && STATUS_STYLE[status];
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        {style && (
          <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", style.className)}>
            <style.icon className="h-3.5 w-3.5" aria-hidden />
            {style.label}
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {detail && <p className="mt-1 text-xs text-muted-foreground tabular-nums">{detail}</p>}
    </div>
  );
}

function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="rounded-2xl border border-border bg-surface">{children}</div>
    </section>
  );
}

function Table({
  head,
  rows,
  empty,
  numericFrom,
}: {
  head: string[];
  rows: React.ReactNode[][];
  empty: string;
  /** Columns from this index on are numbers: right-aligned, tabular figures. */
  numericFrom: number;
}) {
  if (rows.length === 0) return <p className="p-5 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            {head.map((cell, index) => (
              <th key={cell} scope="col" className={cn("whitespace-nowrap px-4 py-3 font-medium", index >= numericFrom && "text-right")}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index} className={cn("px-4 py-2.5 align-top", index >= numericFrom && "whitespace-nowrap text-right tabular-nums")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Day = AiOverview["daily"][number];

/** Every UTC day from the window start to today, with zero for days without calls. */
function fillDays(data: AiOverview): Day[] {
  const byDay = new Map(data.daily.map((day) => [day.day, day]));
  const days: Day[] = [];
  const cursor = new Date(`${data.since.slice(0, 10)}T00:00:00Z`);
  const today = new Date().toISOString().slice(0, 10);
  for (let key = cursor.toISOString().slice(0, 10); key <= today; ) {
    days.push(byDay.get(key) ?? { day: key, calls: 0, errors: 0, timeouts: 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    key = cursor.toISOString().slice(0, 10);
  }
  return days;
}

/** One series: calls per day. Errors and timeouts are in the tooltip and the table view. */
function DailyCalls({ data }: { data: AiOverview }) {
  const days = fillDays(data);
  const max = Math.max(1, ...days.map((day) => day.calls));
  const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-baseline justify-between text-xs text-muted-foreground">
        <span>Cao nhất {number.format(max)} lượt/ngày</span>
      </div>
      <div className="flex h-40 items-end gap-0.5 border-b border-border" aria-hidden>
        {days.map((day) => (
          <div key={day.day} className="group relative flex h-full min-w-0 flex-1 items-end justify-center hover:bg-muted/60">
            <div
              className="w-full max-w-10 rounded-t-[4px] bg-primary"
              style={{ height: day.calls ? `max(2px, ${(day.calls / max) * 100}%)` : 0 }}
            />
            <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs shadow-md group-hover:block">
              <p className="font-semibold">{shortDay(day.day)}</p>
              <p className="tabular-nums">{number.format(day.calls)} lượt gọi</p>
              <p className="tabular-nums text-muted-foreground">
                {number.format(day.errors)} lỗi · {number.format(day.timeouts)} timeout
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground tabular-nums" aria-hidden>
        <span>{shortDay(days[0].day)}</span>
        {days.length > 1 && <span>{shortDay(days[days.length - 1].day)}</span>}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Xem dạng bảng</summary>
        <div className="mt-2 rounded-lg border border-border">
          <Table
            empty="Không có dữ liệu."
            head={["Ngày", "Lượt gọi", "Lỗi", "Timeout"]}
            numericFrom={1}
            rows={days.map((day) => [day.day, number.format(day.calls), number.format(day.errors), number.format(day.timeouts)])}
          />
        </div>
      </details>
    </div>
  );
}
