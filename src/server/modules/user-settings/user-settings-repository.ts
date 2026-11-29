// The only file that queries the app's own "User" columns. Better Auth owns the
// rest of the row and creates it; the settings columns get their defaults then.
import { pool, type Queryable } from "@/server/lib/db";
import type { StudySettings } from "@/shared/vocabulary/settings-schema";

type UserSettings = Omit<StudySettings, "level"> & {
  timezone: string;
  desiredRetention: number;
  /** Optimized FSRS weights; null means the library defaults. */
  fsrsParams: unknown;
};

const SETTINGS_COLUMNS = `"timezone", "desiredRetention", "fsrsParams", "dailyNewLimit",
  "dailyReviewLimit", "newCardOrder", "studyOrder", "autoSpeak"`;

export async function findUserSettings(
  userId: string,
  db: Queryable = pool,
): Promise<UserSettings | null> {
  const { rows } = await db.query<UserSettings>(
    `SELECT ${SETTINGS_COLUMNS} FROM "User" WHERE "id" = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

/** `undefined` leaves a setting unchanged. Null when there is no user. */
export async function updateStudySettings(
  userId: string,
  fields: Partial<Omit<StudySettings, "level"> & { desiredRetention: number }>,
  db: Queryable = pool,
): Promise<UserSettings | null> {
  const { rows } = await db.query<UserSettings>(
    `UPDATE "User"
     SET "dailyNewLimit" = COALESCE($2::int, "dailyNewLimit"),
         "dailyReviewLimit" = COALESCE($3::int, "dailyReviewLimit"),
         "newCardOrder" = COALESCE($4, "newCardOrder"),
         "studyOrder" = COALESCE($5, "studyOrder"),
         "desiredRetention" = COALESCE($6::double precision, "desiredRetention"),
         "autoSpeak" = COALESCE($7::boolean, "autoSpeak")
     WHERE "id" = $1
     RETURNING ${SETTINGS_COLUMNS}`,
    [
      userId,
      fields.dailyNewLimit ?? null,
      fields.dailyReviewLimit ?? null,
      fields.newCardOrder ?? null,
      fields.studyOrder ?? null,
      fields.desiredRetention ?? null,
      fields.autoSpeak ?? null,
    ],
  );
  return rows[0] ?? null;
}

/**
 * Locks the user row until `tx` ends, serializing per-user writes such as
 * creating the default vocabulary set. Returns false when there is no user.
 */
export async function lockUser(userId: string, tx: Queryable): Promise<boolean> {
  const { rowCount } = await tx.query(`SELECT "id" FROM "User" WHERE "id" = $1 FOR UPDATE`, [
    userId,
  ]);
  return rowCount === 1;
}
