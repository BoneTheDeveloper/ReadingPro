-- Admins: accounts that can open the admin pages (AI tracking). No API route
-- writes this table; only `scripts/admin.ts` adds or removes rows, so admin
-- access is granted by someone with database access, never from the app.
CREATE TABLE "AdminUser" (
    "userId" TEXT NOT NULL,
    "grantedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "AdminUser" ADD CONSTRAINT "AdminUser_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
