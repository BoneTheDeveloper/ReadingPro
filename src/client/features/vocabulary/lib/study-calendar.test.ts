import { describe, expect, it } from "vitest";
import { calendarDays, calendarLevel } from "./study-calendar";

describe("study calendar", () => {
  it("starts the grid on a Monday and covers the whole year", () => {
    // 1 January 2026 is a Thursday.
    const cells = calendarDays(2026, [{ date: "2026-01-02", count: 4 }], "2026-01-02");

    expect(cells.slice(0, 3)).toEqual([null, null, null]);
    expect(cells).toHaveLength(3 + 365);
    expect(cells[4]).toEqual({ date: "2026-01-02", count: 4, future: false });
    expect(cells[5]).toEqual({ date: "2026-01-03", count: 0, future: true });
  });

  it("grades a day by its count", () => {
    expect([0, 1, 20, 35, 50].map(calendarLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});
