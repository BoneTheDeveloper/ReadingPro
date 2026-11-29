import { describe, expect, it } from "vitest";
import { toSeries } from "./vocabulary-stats-series";

const counts = new Map([
  ["2026-11-29", 2],
  ["2026-11-23", 3],
  ["2026-11-22", 5],
  ["2026-10-31", 7],
  ["2025-12-01", 11],
  ["2025-11-30", 13],
]);

describe("stats series", () => {
  it("gives thirty daily bars ending today, zeros included", () => {
    const series = toSeries(counts, "2026-11-29", "m1");

    expect(series.buckets).toHaveLength(30);
    expect(series.buckets[0]).toEqual({ start: "2026-10-31", count: 7 });
    expect(series.buckets[29]).toEqual({ start: "2026-11-29", count: 2 });
    expect(series.total).toBe(17);
  });

  it("gives thirteen seven-day bars ending today", () => {
    const series = toSeries(counts, "2026-11-29", "m3");

    expect(series.buckets).toHaveLength(13);
    expect(series.buckets[12]).toEqual({ start: "2026-11-23", count: 5 });
    expect(series.buckets[11]).toEqual({ start: "2026-11-16", count: 5 });
  });

  it("gives twelve calendar months ending with this one", () => {
    const series = toSeries(counts, "2026-11-29", "y1");

    expect(series.buckets).toHaveLength(12);
    expect(series.buckets[0]).toEqual({ start: "2025-12-01", count: 11 });
    expect(series.buckets[11]).toEqual({ start: "2026-11-01", count: 10 });
  });
});
