// Table styles shared by the eval page, matching the admin AI page's tables.
import type { ReactNode } from "react";
import { cn } from "@/client/lib/utils";

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      <div className="overflow-hidden rounded-[12px] border border-border bg-surface">{children}</div>
    </section>
  );
}

export function Th({ children, numeric, className }: { children?: ReactNode; numeric?: boolean; className?: string }) {
  return (
    <th scope="col" className={cn("px-4 py-3 text-left font-medium whitespace-nowrap text-muted-foreground", numeric && "text-right", className)}>
      {children}
    </th>
  );
}

export function Td({ children, numeric, className }: { children?: ReactNode; numeric?: boolean; className?: string }) {
  return <td className={cn("px-4 py-2.5 align-top", numeric && "text-right whitespace-nowrap tabular-nums", className)}>{children}</td>;
}

/** Two-column name/value table; values wrap, nothing scrolls sideways. */
export function KeyValueTable({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
      <table className="w-full table-fixed text-sm">
        <tbody className="divide-y divide-border">
          {rows.map(([key, value]) => (
            <tr key={key}>
              <th scope="row" className="w-2/5 px-4 py-2.5 text-left align-top font-normal break-words text-muted-foreground">
                {key}
              </th>
              <td className="px-4 py-2.5 align-top break-words">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Status({ result }: { result: { pass: boolean; error?: string | null } | null }) {
  if (!result) return <span className="text-muted-foreground">–</span>;
  if (result.error) return <span className="font-semibold text-amber-text">Error</span>;
  return result.pass ? <span className="font-semibold text-success">Pass</span> : <span className="font-semibold text-destructive">Fail</span>;
}

/** Uncoloured status, for places with their own colours such as a selected button. */
export function statusText(result: { pass: boolean; error?: string | null } | null): string {
  return !result ? "–" : result.error ? "Error" : result.pass ? "Pass" : "Fail";
}
