import { pool, type Queryable } from "@/server/lib/db";

export type ReviewDay = {
  date: string;
  count: number;
  studyMs: number;
  correct: number;
};

/** Ratings per local day of `timeZone`, oldest first. */
export async function listReviewDays(
  userId: string,
  timeZone: string,
  db: Queryable = pool,
): Promise<ReviewDay[]> {
  const { rows } = await db.query<ReviewDay>(
    `SELECT to_char(("reviewedAt" AT TIME ZONE $2)::date, 'YYYY-MM-DD') AS "date",
            COUNT(*)::int AS "count",
            COALESCE(SUM("durationMs"), 0)::int AS "studyMs",
            (COUNT(*) FILTER (WHERE "rating" <> 'AGAIN'))::int AS "correct"
     FROM "ReviewLog" WHERE "userId" = $1
     GROUP BY 1 ORDER BY 1`,
    [userId, timeZone],
  );
  return rows;
}

/** Words saved per local day of `timeZone`. */
export async function listAddedDays(
  userId: string,
  timeZone: string,
  db: Queryable = pool,
): Promise<{ date: string; count: number }[]> {
  const { rows } = await db.query<{ date: string; count: number }>(
    `SELECT to_char(("createdAt" AT TIME ZONE $2)::date, 'YYYY-MM-DD') AS "date",
            COUNT(*)::int AS "count"
     FROM "VocabularyItem" WHERE "userId" = $1
     GROUP BY 1`,
    [userId, timeZone],
  );
  return rows;
}
