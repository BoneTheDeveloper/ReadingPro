import type { ErrorCode, ErrorReason } from "@/shared/api-error";
import { isApiError } from "@/client/lib/api/fetch-json";
import { MAX_VIDEO_MINUTES } from "@/shared/plan/plans";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  type CredentialErrorKey,
} from "@/shared/auth/credential-rules";

/** Failures the browser catches before sending a request. */
type ClientErrorReason =
  | "text.empty"
  | "file.too_large"
  | "file.invalid_type"
  | "file.empty"
  | "file.corrupt"
  | "file.filename_too_long"
  | "file.invalid_filename"
  | "file.invalid"
  | "upload.failed"
  | "set.name_has_separator"
  | "import.file_too_large"
  | "import.too_many_rows"
  | "import.missing_term"
  | "import.missing_translation"
  | "import.term_too_long"
  | "import.translation_too_long"
  | "import.sentence_too_long"
  | "import.invalid_deck"
  | "import.cloze_needs_sentence";

export type ErrorMessageKey = ErrorReason | ClientErrorReason;

// Every user-facing error string lives in this file; components and the server
// pass keys, never text. Vietnamese is the only locale for now: when an i18n
// library arrives, these two tables become its catalog and the keys stay.

/** Fallback per category, for responses whose reason this client does not know. */
const CODE_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.",
  UNAUTHORIZED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  NOT_FOUND: "Không tìm thấy dữ liệu.",
  CONFLICT: "Dữ liệu đã thay đổi. Vui lòng tải lại trang.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng thử lại sau.",
  INTERNAL: "Đã có lỗi xảy ra. Vui lòng thử lại.",
};

const MESSAGES: Record<ErrorMessageKey, string> = {
  "request.invalid": CODE_MESSAGES.VALIDATION,
  "route.not_found": CODE_MESSAGES.NOT_FOUND,
  "auth.required": CODE_MESSAGES.UNAUTHORIZED,
  "internal": CODE_MESSAGES.INTERNAL,
  "passage.not_found": "Không tìm thấy bài đọc.",
  "passage.not_ready": "Bài đọc chưa xử lý xong. Vui lòng thử lại sau.",
  "artifact.not_found": "Không tìm thấy nội dung học tập.",
  "vocabulary.not_found": "Không tìm thấy từ vựng.",
  "dictionary.not_found": "Không có trong từ điển.",
  "word_lookup.not_found": "Không tìm thấy lượt tra từ này.",
  "vocabulary.duplicate": "Từ này với nghĩa này đã có trong kho từ.",
  "vocabulary.card_not_found": "Không tìm thấy thẻ.",
  "vocabulary.cloze_needs_sentence": "Thẻ điền từ cần câu ví dụ có chứa từ này.",
  "vocabulary_set.not_found": "Không tìm thấy bộ từ.",
  "vocabulary_set.name_taken": "Đã có bộ từ mang tên này.",
  "vocabulary_quiz.too_few_words": "Cần ít nhất 4 từ đã học phù hợp bộ lọc để tạo bài ôn.",
  "vocabulary_quiz.not_found": "Không tìm thấy bài ôn.",
  "vocabulary_quiz.not_ready": "Bài ôn chưa tạo xong.",
  "ai.generation_failed": "AI không tạo được bài ôn. Vui lòng thử lại.",
  "admin.required": "Trang này chỉ dành cho quản trị viên.",
  "plan.pro_required": "Tính năng này chỉ dành cho gói Pro.",
  "plan.quota_exceeded": "Bạn đã dùng hết lượt của gói trong kỳ này. Nâng cấp Pro hoặc chờ kỳ mới.",
  "payment.order_not_found": "Không tìm thấy đơn thanh toán.",
  "payment.webhook_unauthorized": CODE_MESSAGES.UNAUTHORIZED,
  "payment.not_configured": "Thanh toán tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
  "review.session_not_found": "Không tìm thấy phiên ôn tập.",
  "review.session_ended": "Phiên ôn tập đã kết thúc.",
  "review.undo_stale": "Thao tác này đã được hoàn tác hoặc không còn là thao tác mới nhất.",
  "review.undo_conflict": "Không thể hoàn tác vì từ đã được thay đổi ở nơi khác.",
  "passage.too_short": "Nguồn quá ngắn: cần ít nhất 50 từ.",
  "passage.too_long": "Nguồn quá dài so với giới hạn của gói hiện tại. Hãy chia nhỏ hoặc nâng cấp Pro.",
  "youtube.url_invalid": "YouTube URL không hợp lệ",
  "youtube.video_unavailable": "Không mở được video này. Video có thể đã bị xóa, ở chế độ riêng tư hoặc đang phát trực tiếp.",
  "youtube.too_long": `Video dài quá ${MAX_VIDEO_MINUTES} phút. Hãy chọn video ngắn hơn.`,
  "youtube.no_transcript": "Video không có phụ đề. Bạn không bị trừ lượt, hãy chọn video khác.",
  "youtube.fetch_failed": "Tạm thời không lấy được phụ đề. Bạn không bị trừ lượt, hãy thử lại sau.",
  "chat.invalid_request": "Yêu cầu không hợp lệ. Hãy chọn bài đọc và nhập tin nhắn.",
  "text.empty": "Văn bản trống.",
  "file.too_large": "File vượt quá giới hạn 10MB.",
  "file.invalid_type": "Chỉ hỗ trợ file PDF và văn bản thuần.",
  "file.empty": "File rỗng, vui lòng chọn file khác.",
  "file.corrupt": "Nội dung file không khớp với phần mở rộng.",
  "file.filename_too_long": "Tên file vượt quá 100 kí tự.",
  "file.invalid_filename": "Tên file không hợp lệ.",
  "file.invalid": "File không hợp lệ, vui lòng thử lại.",
  "upload.failed": "Tải lên thất bại",
  "set.name_has_separator": 'Tên bộ không được chứa "::" hoặc bắt đầu, kết thúc bằng ":".',
  "import.file_too_large": "File vượt quá giới hạn 2MB.",
  "import.too_many_rows": "File có quá 2000 dòng. Hãy chia nhỏ file.",
  "import.missing_term": "thiếu từ",
  "import.missing_translation": "thiếu nghĩa",
  "import.term_too_long": "từ dài quá 80 ký tự",
  "import.translation_too_long": "nghĩa dài quá 200 ký tự",
  "import.sentence_too_long": "câu ví dụ dài quá 1000 ký tự",
  "import.invalid_deck": "tên bộ không hợp lệ (tối đa 5 cấp, mỗi tên 60 ký tự)",
  "import.cloze_needs_sentence": "thẻ điền từ thiếu câu chứa từ",
};

/** Better Auth error codes the sign-in, sign-up and OTP screens can receive. */
const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email hoặc mật khẩu không đúng.",
  INVALID_USERNAME_OR_PASSWORD: "Tên đăng nhập hoặc mật khẩu không đúng.",
  EMAIL_NOT_VERIFIED: "Email chưa được xác thực.",
  USER_ALREADY_EXISTS: "Email này đã được đăng ký.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Email này đã được đăng ký.",
  USERNAME_IS_ALREADY_TAKEN: "Tên đăng nhập đã có người dùng.",
  USERNAME_TOO_SHORT: `Tên đăng nhập phải có ít nhất ${USERNAME_MIN_LENGTH} ký tự.`,
  USERNAME_TOO_LONG: `Tên đăng nhập tối đa ${USERNAME_MAX_LENGTH} ký tự.`,
  INVALID_USERNAME: "Tên người dùng phải viết liền, chỉ gồm chữ, số và dấu _.",
  INVALID_EMAIL: "Email không hợp lệ.",
  PASSWORD_TOO_SHORT: `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
  PASSWORD_TOO_LONG: `Mật khẩu tối đa ${PASSWORD_MAX_LENGTH} ký tự.`,
  PASSWORD_NO_LETTER: "Mật khẩu phải có ít nhất 1 chữ cái.",
  PASSWORD_NO_DIGIT: "Mật khẩu phải có ít nhất 1 chữ số.",
  INVALID_OTP: "Mã OTP không đúng.",
  OTP_EXPIRED: "Mã OTP đã hết hạn. Hãy gửi lại mã mới.",
  TOO_MANY_ATTEMPTS: "Nhập sai quá nhiều lần. Hãy gửi lại mã mới.",
};

/** Per-field checks on the auth forms (src/shared/auth/credential-rules.ts). */
const CREDENTIAL_MESSAGES: Record<CredentialErrorKey, string> = {
  "username.required": "Vui lòng nhập tên đăng nhập.",
  "username.too_short": AUTH_MESSAGES.USERNAME_TOO_SHORT,
  "username.too_long": AUTH_MESSAGES.USERNAME_TOO_LONG,
  "username.invalid": AUTH_MESSAGES.INVALID_USERNAME,
  "email.required": "Vui lòng nhập email.",
  "email.invalid": AUTH_MESSAGES.INVALID_EMAIL,
  "password.required": "Vui lòng nhập mật khẩu.",
  "password.too_short": AUTH_MESSAGES.PASSWORD_TOO_SHORT,
  "password.too_long": AUTH_MESSAGES.PASSWORD_TOO_LONG,
  "password.no_letter": AUTH_MESSAGES.PASSWORD_NO_LETTER,
  "password.no_digit": AUTH_MESSAGES.PASSWORD_NO_DIGIT,
  "confirmPassword.required": "Vui lòng nhập lại mật khẩu.",
  "confirmPassword.mismatch": "Hai mật khẩu không khớp.",
  "identifier.required": "Vui lòng nhập tên đăng nhập hoặc email.",
};

export function credentialErrorText(key: CredentialErrorKey | undefined): string | undefined {
  return key && CREDENTIAL_MESSAGES[key];
}

/** Shown under the password field on sign-up, so the rule is visible before any error. */
export const PASSWORD_HINT = `Ít nhất ${PASSWORD_MIN_LENGTH} ký tự, gồm cả chữ và số.`;

/** Client-side checks on the auth forms, before any request is sent. */
export const AUTH_FORM_MESSAGES = {
  otpIncomplete: "Hãy nhập đủ 6 chữ số.",
  usernameUnverified: "Email của tài khoản chưa được xác thực. Hãy đăng nhập bằng email để nhận mã OTP.",
  otpSendFailed: "Không gửi được mã OTP. Vui lòng thử lại.",
  googleFailed: "Đăng nhập Google thất bại.",
} as const;

/** User-facing text for a Better Auth client error: by code, then rate limit, then generic. */
export function getAuthErrorMessage(error: { code?: string; status?: number } | null | undefined): string {
  if (error?.code && error.code in AUTH_MESSAGES) return AUTH_MESSAGES[error.code];
  if (error?.status === 429) return CODE_MESSAGES.RATE_LIMITED;
  return CODE_MESSAGES.INTERNAL;
}

export function errorText(key: ErrorMessageKey): string {
  return MESSAGES[key];
}

/** Background failures the user can act on; the card explains these and keeps the others general. */
const EXPLAINED_FAILURES: ReadonlySet<string> = new Set<ErrorReason>([
  "youtube.no_transcript",
  "youtube.fetch_failed",
  "passage.too_short",
]);

/** Text for a passage whose processing failed, from the reason stored with it. */
export function getFailureMessage(reason: string | null): string {
  if (reason && EXPLAINED_FAILURES.has(reason)) return MESSAGES[reason as ErrorReason];
  return "Xử lý thất bại — xoá và tải lên lại";
}

/** User-facing text for any thrown value: by reason, then by category, then generic. */
export function getErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.reason && error.reason in MESSAGES) return MESSAGES[error.reason as ErrorMessageKey];
    if (error.code in CODE_MESSAGES) return CODE_MESSAGES[error.code as ErrorCode];
  }
  return CODE_MESSAGES.INTERNAL;
}
