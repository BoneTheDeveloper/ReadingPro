# Build and deploy

```bash
pnpm build        # builds the web app and the API into .output
pnpm start        # runs the production build on port 3000
```

Vercel deploys from GitHub (`BoneTheDeveloper/ReadingPro`): a push to `main`
goes to production, and a push to any other branch gets a preview deployment.
Migrate the production database before merging a change that needs a new
migration.

## Migrate the production database

This is a manual step:

1. Back up first: `pg_dump "<production url>" > backup.sql`
2. Apply the migrations:
   ```bash
    docker build -t readingpro-flyway db
    docker run --rm readingpro-flyway \
      -url="jdbc:postgresql://<host>:5432/<db>?sslmode=require" \
      -user=<user> -password=<password> migrate
   ```
