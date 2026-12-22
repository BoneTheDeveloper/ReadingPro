import { createMiddleware } from "hono/factory";
import { AppError } from "@/server/lib/errors";
import { isAdminUser } from "@/server/modules/admin";
import type { AuthEnv } from "@/server/env";

/** Use after requireSession. Admins are granted with scripts/admin.ts, never from the app. */
export const requireAdmin = createMiddleware<AuthEnv>(async (c, next) => {
  if (!(await isAdminUser(c.var.user.id))) {
    throw new AppError("admin.required", "Admin access required");
  }
  await next();
});
