import { pool, type Queryable } from "@/server/lib/db";

/** True when the user has a row in "AdminUser", which only scripts/admin.ts writes. */
export async function isAdminUser(userId: string, db: Queryable = pool): Promise<boolean> {
  const { rowCount } = await db.query(`SELECT 1 FROM "AdminUser" WHERE "userId" = $1`, [userId]);
  return rowCount === 1;
}
