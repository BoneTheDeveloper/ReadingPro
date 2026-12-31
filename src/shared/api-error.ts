const ERROR_CODES = {
  VALIDATION: "VALIDATION",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL: "INTERNAL",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * Every specific failure the API can report. `code` is the broad category the
 * client branches on (e.g. UNAUTHORIZED → sign in again); the reason itself is
 * the key the client translates. The server never sends user-facing text.
 */
export const ERROR_REASONS = {
  "request.invalid": { status: 400, code: ERROR_CODES.VALIDATION },
  "route.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "auth.required": { status: 401, code: ERROR_CODES.UNAUTHORIZED },
  "admin.required": { status: 403, code: ERROR_CODES.FORBIDDEN },
  "passage.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "passage.not_ready": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "artifact.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "vocabulary.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "dictionary.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "word_lookup.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "vocabulary.duplicate": { status: 409, code: ERROR_CODES.CONFLICT },
  "vocabulary.card_not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "vocabulary.cloze_needs_sentence": { status: 400, code: ERROR_CODES.VALIDATION },
  "vocabulary_set.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "vocabulary_set.name_taken": { status: 409, code: ERROR_CODES.CONFLICT },
  "vocabulary_quiz.too_few_words": { status: 422, code: ERROR_CODES.VALIDATION },
  "vocabulary_quiz.not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "vocabulary_quiz.not_ready": { status: 409, code: ERROR_CODES.CONFLICT },
  "ai.generation_failed": { status: 502, code: ERROR_CODES.INTERNAL },
  "plan.pro_required": { status: 403, code: ERROR_CODES.FORBIDDEN },
  "plan.quota_exceeded": { status: 429, code: ERROR_CODES.RATE_LIMITED },
  "payment.order_not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "payment.webhook_unauthorized": { status: 401, code: ERROR_CODES.UNAUTHORIZED },
  "payment.not_configured": { status: 503, code: ERROR_CODES.INTERNAL },
  "review.session_not_found": { status: 404, code: ERROR_CODES.NOT_FOUND },
  "review.session_ended": { status: 409, code: ERROR_CODES.CONFLICT },
  "review.undo_stale": { status: 409, code: ERROR_CODES.CONFLICT },
  "review.undo_conflict": { status: 409, code: ERROR_CODES.CONFLICT },
  "passage.too_short": { status: 400, code: ERROR_CODES.VALIDATION },
  "passage.too_long": { status: 400, code: ERROR_CODES.VALIDATION },
  "youtube.url_invalid": { status: 400, code: ERROR_CODES.VALIDATION },
  "youtube.video_unavailable": { status: 400, code: ERROR_CODES.VALIDATION },
  "youtube.too_long": { status: 400, code: ERROR_CODES.VALIDATION },
  "youtube.no_transcript": { status: 400, code: ERROR_CODES.VALIDATION },
  "youtube.fetch_failed": { status: 502, code: ERROR_CODES.INTERNAL },
  "chat.invalid_request": { status: 400, code: ERROR_CODES.VALIDATION },
  "internal": { status: 500, code: ERROR_CODES.INTERNAL },
} as const satisfies Record<string, { status: number; code: ErrorCode }>;

export type ErrorReason = keyof typeof ERROR_REASONS;

export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    reason: ErrorReason;
    /** English, for developers and logs. Never shown to users. */
    message: string;
    details?: unknown;
  };
};
