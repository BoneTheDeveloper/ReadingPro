import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { ZodError } from "zod";
import { AppError } from "@/server/lib/errors";

/** A stable failure reason stored on jobs and calls, plus a message for debugging. */
export type AiErrorInfo = { code: string; message: string };

const MESSAGE_LIMIT = 500;

/** True for an abort from `AbortSignal.timeout`, here or in any cause behind it. */
function isTimeout(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth++) {
    if (current.name === "TimeoutError" || current.name === "AbortError") return true;
    current = current.cause;
  }
  return false;
}

/**
 * Names the reason behind a failed AI job or call. Runs inside the step,
 * where the original error object (and its class) is still available.
 */
export function classifyAiError(error: unknown): AiErrorInfo {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, MESSAGE_LIMIT);
  if (error instanceof AppError) return { code: error.reason, message };
  if (isTimeout(error)) return { code: "ai.timeout", message };
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    error instanceof ZodError
  ) {
    return { code: "ai.invalid_output", message };
  }
  if (APICallError.isInstance(error)) return { code: "ai.provider_error", message };
  return { code: "internal", message };
}

/**
 * Failures caused by the user's own input or action, such as a video without a
 * transcript or a passage deleted while it was processing. These keep the
 * quota use; every other failure is ours and gives it back.
 */
export function isUserCaused(code: string): boolean {
  return code.startsWith("youtube.") || code.endsWith(".not_found");
}
