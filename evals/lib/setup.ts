import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });
process.env.LOG_LEVEL ??= "warn";
// Some models ignore `temperature`; the SDK would warn about it on every call.
globalThis.AI_SDK_LOG_WARNINGS = false;
