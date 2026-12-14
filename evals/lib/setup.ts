import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });
process.env.LOG_LEVEL ??= "warn";
