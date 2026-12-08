"use client";

import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, RotateCw, Sparkles, X } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { subscriptionQueries, useIsPro } from "@/client/features/subscription";
import { getErrorMessage } from "@/client/lib/api/error-message";
import { cn } from "@/client/lib/utils";
import { PLAN_QUOTAS } from "@/shared/plan/plans";
import { QUIZ_FILTERS, QUIZ_SIZES, type QuizFilter, type QuizSummary } from "@/shared/vocabulary/quiz-schema";
import { quizQueries, useCreateQuizMutation, useRetryQuizMutation } from "../api/quiz-api";
import { vocabularySetQueries } from "../api/queries";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { quizDefaults, type QuizOptions } from "../lib/quiz-defaults";
import { Modal } from "./modal";
import { ProPill } from "./pro-pill";

const ALL_DECKS = "";
const BUTTON = "h-9 rounded-[8px]";

const FILTER_LABEL: Record<QuizFilter, { name: string; hint: string }> = {
  smart: { name: "Thông minh", hint: "Từ vừa quên, sắp quên và hay quên; thiếu thì thêm từ đã thuộc." },
  today: { name: "Vừa quên hôm nay", hint: "Từ bạn chọn “Again” hôm nay." },
  fading: { name: "Sắp quên", hint: "Đã lâu chưa ôn so với độ nhớ của từ." },
  lapsed: { name: "Hay quên", hint: "Từ đã quên từ 2 lần trở lên." },
  learned: { name: "Đã thuộc", hint: "Mọi từ đang ở giai đoạn ôn tập." },
  recent: { name: "Ôn gần đây", hint: "Từ đã ôn trong 7 ngày qua." },
};

/**
 * AI review quiz. Pro sees a ready-made "quick review" with sensible defaults
 * and a tray of their quizzes; Free sees what the feature does, with a sample
 * question to try, and one quiet way to the plans.
 */
export function ReviewQuizDialog({ initialSetId, onClose }: { initialSetId?: string; onClose: () => void }) {
  const isPro = useIsPro();
  return (
    <Modal title="Ôn tập bằng AI" onClose={onClose} className="sm:max-w-lg">
      {isPro ? (
        <div className="flex flex-col gap-6">
          <QuickReview initialSetId={initialSetId} />
          <QuizTray onOpen={onClose} />
        </div>
      ) : (
        <ProTeaser onClose={onClose} />
      )}
    </Modal>
  );
}

function QuickReview({ initialSetId }: { initialSetId?: string }) {
  const quizzes = useQuery(quizQueries.list()).data;
  // Defaults come from the last quiz once the list is in; until the user changes them.
  const [edited, setEdited] = useState<QuizOptions>();
  const options = edited ?? quizDefaults(quizzes, initialSetId);
  const set = (patch: Partial<QuizOptions>) => setEdited({ ...options, ...patch });

  const deckId = useId();
  const sets = useQuery(vocabularySetQueries.list()).data ?? [];
  const quota = useQuery(subscriptionQueries.status()).data?.usage.find((u) => u.feature === "review_quiz");
  const remaining = quota ? Math.max(0, quota.limit - quota.used) : undefined;
  const create = useCreateQuizMutation();

  const deckName = sets.find((s) => s.id === options.setId)?.name ?? "Tất cả các bộ";
  const summary = options.filters.map((f) => FILTER_LABEL[f].name).join(", ");
  const toggle = (value: QuizFilter) => {
    if (value === "smart") return set({ filters: ["smart"] });
    const rest: QuizFilter[] = options.filters.filter((f) => f !== "smart");
    const next = rest.includes(value) ? rest.filter((f) => f !== value) : [...rest, value];
    set({ filters: next.length ? QUIZ_FILTERS.filter((f) => next.includes(f)) : ["smart"] });
  };

  const start = () =>
    create.mutate(
      { setId: options.setId, filters: options.filters, size: options.size },
      { onSuccess: () => toast.success("Đang soạn bài ôn. Bạn có thể đóng cửa sổ, sẽ có thông báo khi xong.") },
    );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 rounded-[10px] border border-border bg-surface p-4">
        <div className="text-center">
          <div className="text-[30px] font-extrabold leading-none tabular-nums">{options.size}</div>
          <div className="text-xs text-ink-3">câu</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-foreground">Ôn nhanh · {deckName}</div>
          <div className="text-[13px] text-ink-3">{summary}</div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Button
            size="sm"
            className={cn(BUTTON, "gap-1.5")}
            disabled={remaining === 0 || create.isPending}
            onClick={start}
          >
            {create.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            Tạo bài ôn
          </Button>
          {remaining !== undefined && (
            <span className="text-xs tabular-nums text-ink-3">
              Còn {remaining}/{quota?.limit} lượt tháng này
            </span>
          )}
        </div>
      </div>

      {create.error && (
        <p className="text-sm text-danger" role="alert">
          {getErrorMessage(create.error)}
        </p>
      )}

      <details className="group">
        <summary className="cursor-pointer text-[13px] font-semibold text-primary">Tuỳ chỉnh</summary>
        <div className="mt-3 flex flex-col gap-3">
          <label className={FIELD_LABEL} htmlFor={deckId}>
            Bộ từ
            <select
              id={deckId}
              className={SELECT_CLASS}
              value={options.setId ?? ALL_DECKS}
              onChange={(e) => set({ setId: e.target.value || undefined })}
            >
              <option value={ALL_DECKS}>Tất cả các bộ</option>
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div role="group" aria-label="Chọn từ" className="flex flex-wrap gap-1.5">
            {QUIZ_FILTERS.map((value) => {
              const on = options.filters.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  title={FILTER_LABEL[value].hint}
                  onClick={() => toggle(value)}
                  className={cn(
                    "min-h-9 rounded-full border px-3 text-[13px] transition-colors",
                    on ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border hover:bg-muted",
                  )}
                >
                  {FILTER_LABEL[value].name}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-ink-3">
            {options.filters.map((f) => FILTER_LABEL[f].hint).join(" ")}
          </p>
          <div className="flex items-center gap-3">
            <span className="text-[13px] font-semibold text-muted-foreground">Số câu</span>
            <div className="flex gap-1.5" role="group" aria-label="Số câu">
              {QUIZ_SIZES.map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={options.size === value ? "default" : "outline"}
                  aria-pressed={options.size === value}
                  className={cn(BUTTON, "w-12")}
                  onClick={() => set({ size: value })}
                >
                  {value}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}

const STATE: Record<"PENDING" | "READY" | "DOING" | "DONE" | "FAILED", { dot: string; action?: string }> = {
  PENDING: { dot: "bg-primary animate-pulse" },
  READY: { dot: "bg-success", action: "Làm bài" },
  DOING: { dot: "bg-success", action: "Làm tiếp" },
  DONE: { dot: "bg-ink-3", action: "Xem" },
  FAILED: { dot: "bg-danger", action: "Thử lại" },
};

function stateOf(quiz: QuizSummary): keyof typeof STATE {
  if (quiz.status !== "COMPLETED") return quiz.status;
  if (quiz.answered === 0) return "READY";
  return quiz.answered < quiz.questionCount ? "DOING" : "DONE";
}

function stateText(quiz: QuizSummary): string {
  switch (stateOf(quiz)) {
    case "PENDING":
      return "Đang soạn…";
    case "READY":
      return "Sẵn sàng";
    case "DOING":
      return `Đang làm ${quiz.answered}/${quiz.questionCount}`;
    case "DONE":
      return `Đúng ${quiz.correct}/${quiz.questionCount}${quiz.appliedAt ? " · đã áp dụng" : ""}`;
    case "FAILED":
      return "AI không tạo được · đã hoàn lượt";
  }
}

const when = (date: Date) =>
  date.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

/** The learner's quizzes, newest first, each with its one next action. */
function QuizTray({ onOpen }: { onOpen: () => void }) {
  const quizzes = useQuery(quizQueries.list()).data ?? [];
  const navigate = useNavigate();
  const retry = useRetryQuizMutation();
  if (quizzes.length === 0) return null;

  return (
    <section className="flex flex-col gap-1 border-t border-border pt-4">
      <h3 className="text-[13px] font-bold text-foreground">Bài ôn của bạn</h3>
      <ul aria-label="Bài ôn của bạn" className="flex flex-col divide-y divide-border">
        {quizzes.map((quiz) => {
          const state = stateOf(quiz);
          const { dot, action } = STATE[state];
          return (
            <li key={quiz.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className={cn("size-2.5 shrink-0 rounded-full", dot)} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">
                  {quiz.setName ?? "Tất cả các bộ"} · {quiz.questionCount} câu
                </span>
                <span className={cn("block text-xs", state === "FAILED" ? "text-danger" : "text-ink-3")}>
                  {stateText(quiz)} · {when(quiz.createdAt)}
                </span>
              </span>
              {action && (
                <Button
                  size="sm"
                  variant={state === "READY" || state === "DOING" ? "default" : "outline"}
                  className="h-9 gap-1 rounded-[8px]"
                  disabled={state === "FAILED" && retry.isPending}
                  onClick={() => {
                    if (state === "FAILED") return retry.mutate(quiz.id);
                    onOpen();
                    void navigate(`/vocabulary/quiz/${quiz.id}`);
                  }}
                >
                  {state === "FAILED" && <RotateCw className="size-3.5" />}
                  {action}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {retry.error && (
        <p className="text-sm text-danger" role="alert">
          {getErrorMessage(retry.error)}
        </p>
      )}
    </section>
  );
}

/* Free: show the feature honestly, let them try one question, no hard wall. */

const SAMPLE = {
  stem: "Our flight had a two-hour ____ because of the storm.",
  options: ["delay", "journey", "harbour", "ticket"],
  correct: 0,
  explanation: "“delay” là sự trì hoãn, hợp với chuyến bay bị chậm.",
};

function ProTeaser({ onClose }: { onClose: () => void }) {
  const [pick, setPick] = useState<number>();
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <ProPill />
        AI soạn bài trắc nghiệm từ những từ bạn đã học, chọn đúng từ yếu nhất, và đưa từ làm sai vào ôn lại.
      </p>

      <div className="rounded-[10px] border border-border bg-surface p-4">
        <div className="mb-2 text-xs text-ink-3">Câu mẫu · Điền vào chỗ trống</div>
        <p className="mb-3 font-semibold text-foreground">{SAMPLE.stem}</p>
        <div className="grid grid-cols-2 gap-2">
          {SAMPLE.options.map((option, i) => (
            <button
              key={option}
              type="button"
              disabled={pick !== undefined}
              onClick={() => setPick(i)}
              className={cn(
                "flex min-h-11 items-center justify-between rounded-[8px] border border-border px-3 text-left text-sm",
                pick === undefined && "hover:bg-muted",
                pick !== undefined && i === SAMPLE.correct && "border-success bg-success-soft text-success",
                pick === i && i !== SAMPLE.correct && "border-danger bg-danger-soft text-danger",
              )}
            >
              {option}
              {pick !== undefined && i === SAMPLE.correct && <Check className="size-4" />}
              {pick === i && i !== SAMPLE.correct && <X className="size-4" />}
            </button>
          ))}
        </div>
        {pick !== undefined && <p className="mt-3 text-sm text-muted-foreground">{SAMPLE.explanation}</p>}
      </div>

      <ul className="flex flex-col gap-1 text-sm text-foreground">
        <li>· {PLAN_QUOTAS.PRO.review_quiz} bài mỗi tháng, mỗi bài 5–20 câu, chạy nền không phải chờ</li>
        <li>· Ưu tiên từ vừa quên và sắp quên</li>
        <li>· Từ làm sai tự quay lại hàng ôn</li>
      </ul>

      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onClose} className={BUTTON}>
          Để sau
        </Button>
        <Button asChild size="sm" className={BUTTON}>
          <Link to="/pricing">Xem gói Pro</Link>
        </Button>
      </div>
    </div>
  );
}
