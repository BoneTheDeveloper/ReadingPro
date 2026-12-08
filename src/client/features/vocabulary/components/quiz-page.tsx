"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, Loader2, X } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { QuizDetail, QuizQuestion } from "@/shared/vocabulary/quiz-schema";
import { quizQueries, useApplyQuizMutation, useSaveQuizProgressMutation } from "../api/quiz-api";
import { previousScore } from "../lib/quiz-defaults";

const TYPE_LABEL: Record<QuizQuestion["type"], string> = {
  meaning: "Chọn nghĩa đúng",
  cloze: "Điền vào chỗ trống",
  usage: "Câu nào dùng từ đúng?",
};
/** A right answer moves on by itself after this; a wrong one waits for the learner. */
const AUTO_NEXT_MS = 1_000;
const BUTTON = "h-10 rounded-[8px]";

/** Focus mode: one quiz on its own page, answered by click or keys 1–4. */
export function QuizPageClient({ id }: { id: string }) {
  const quiz = useQuery(quizQueries.detail(id)).data;
  const save = useSaveQuizProgressMutation(id);
  // This sitting's answers, on top of what was saved before.
  const [answers, setAnswers] = useState<number[]>();
  const current = answers ?? quiz?.answers;

  return (
    <div className="flex-1 overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-[680px] flex-col gap-5 px-4 py-6 pb-16 sm:px-8 sm:py-8">
        <Button asChild variant="ghost" size="sm" className="-ml-2 h-9 gap-1 self-start rounded-[8px]">
          <Link to="/vocabulary">
            <ChevronLeft className="size-4" />
            Từ vựng
          </Link>
        </Button>
        {!quiz || !current ? (
          <Centered>
            <Loader2 className="size-6 animate-spin text-primary" />
          </Centered>
        ) : quiz.status === "PENDING" ? (
          <Centered>
            <Loader2 className="size-6 animate-spin text-primary" />
            <p className="text-muted-foreground">AI đang soạn bài ôn. Trang sẽ tự mở khi xong.</p>
          </Centered>
        ) : !quiz.questions ? (
          <Centered>
            <p className="text-muted-foreground">AI không tạo được bài này. Lượt đã được hoàn, bạn có thể thử lại.</p>
          </Centered>
        ) : current.length < quiz.questions.length ? (
          <Question
            key={current.length}
            index={current.length}
            total={quiz.questions.length}
            question={quiz.questions[current.length]!}
            onAnswer={(choice) => {
              const next = [...current, choice];
              setAnswers(next);
              save.mutate(next);
            }}
          />
        ) : (
          <Results quiz={quiz} questions={quiz.questions} answers={current} />
        )}
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center" role="status">
      {children}
    </div>
  );
}

function Question({
  index,
  total,
  question,
  onAnswer,
}: {
  index: number;
  total: number;
  question: QuizQuestion;
  onAnswer: (choice: number) => void;
}) {
  const [choice, setChoice] = useState<number>();
  const answered = choice !== undefined;
  const right = choice === question.correctIndex;
  const next = useRef<HTMLButtonElement>(null);

  const pick = (i: number) => {
    if (choice === undefined) setChoice(i);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[1-4]$/.test(event.key)) pick(Number(event.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (choice === undefined) return;
    next.current?.focus();
    if (!right) return;
    const timer = window.setTimeout(() => onAnswer(choice), AUTO_NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [choice, right, onAnswer]);

  return (
    <section className="flex flex-col gap-5" aria-label={`Câu ${index + 1} trên ${total}`}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[13px] text-ink-3">
          <span>{TYPE_LABEL[question.type]}</span>
          <span className="tabular-nums">
            {index + 1}/{total}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(index / total) * 100}%` }} />
        </div>
      </div>

      <h1 className="text-center text-[26px] font-extrabold leading-tight tracking-tight text-foreground wrap-anywhere sm:text-[30px]">
        {question.stem}
      </h1>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-label="Đáp án">
        {question.options.map((option, i) => {
          const correct = i === question.correctIndex;
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => pick(i)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-left text-[15px] transition-colors",
                !answered && "hover:border-primary hover:bg-muted",
                answered && correct && "border-success bg-success-soft text-success",
                answered && i === choice && !correct && "border-danger bg-danger-soft text-danger",
              )}
            >
              <kbd className="rounded border border-border px-1.5 text-xs font-semibold text-ink-3">{i + 1}</kbd>
              <span className="flex-1 wrap-anywhere">{option}</span>
              {answered && correct && <Check className="size-4 shrink-0" />}
              {answered && i === choice && !correct && <X className="size-4 shrink-0" />}
            </button>
          );
        })}
      </div>

      <div className="min-h-20" aria-live="polite">
        {answered ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={cn("text-sm", right ? "text-success" : "text-muted-foreground")}>
              <b>{right ? "Chính xác." : "Chưa đúng."}</b> {question.explanationVi}
            </p>
            <Button ref={next} className={BUTTON} onClick={() => onAnswer(choice)}>
              {index + 1 < total ? "Câu tiếp" : "Xem kết quả"}
            </Button>
          </div>
        ) : (
          <p className="text-center text-[13px] text-ink-3">Bấm một đáp án, hoặc phím 1–4.</p>
        )}
      </div>
    </section>
  );
}

function Results({ quiz, questions, answers }: { quiz: QuizDetail; questions: QuizQuestion[]; answers: number[] }) {
  const navigate = useNavigate();
  const quizzes = useQuery(quizQueries.list()).data;
  const missed = questions.filter((q, i) => answers[i] !== q.correctIndex);
  const correct = questions.length - missed.length;
  const before = previousScore(quizzes, quiz);
  const delta = before === null ? null : Math.round((correct / questions.length - before) * questions.length);

  // On by default; turning one off means "I knew it, I just slipped".
  const [relearn, setRelearn] = useState(() => new Set(missed.map((q) => q.cardId)));
  // One id per card, made once, so a resend never grades twice.
  const [reviewIds] = useState(() => new Map(missed.map((q) => [q.cardId, crypto.randomUUID()])));
  const apply = useApplyQuizMutation(quiz.id);
  const applied = quiz.appliedAt !== null;

  const finish = () => {
    const items = [...relearn].map((cardId) => ({ cardId, clientReviewId: reviewIds.get(cardId)! }));
    if (applied || items.length === 0) return void navigate("/vocabulary");
    apply.mutate(
      { items },
      {
        onSuccess: ({ relearning, skipped }) => {
          toast.success(
            `Đã đưa ${relearning.length} từ vào ôn lại` +
              (skipped.length ? `, bỏ qua ${skipped.length} từ đã ôn hôm nay hoặc đang học lại.` : "."),
          );
          void navigate("/vocabulary");
        },
      },
    );
  };

  const R = 40;
  const C = 2 * Math.PI * R;
  return (
    <section className="flex flex-col gap-5" aria-label="Kết quả">
      <div className="flex items-center gap-5">
        <svg viewBox="0 0 100 100" className="size-24 shrink-0" role="img" aria-label={`Đúng ${correct} trên ${questions.length}`}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--muted)" strokeWidth="10" />
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke="var(--success)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - correct / questions.length)}
            transform="rotate(-90 50 50)"
          />
          <text x="50" y="57" textAnchor="middle" fontSize="20" fontWeight="800" fill="currentColor">
            {correct}/{questions.length}
          </text>
        </svg>
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">
            {missed.length === 0 ? "Nhớ hết, tuyệt vời" : `Đúng ${correct}/${questions.length} câu`}
          </h1>
          {delta !== null && delta !== 0 && (
            <p className="text-sm text-muted-foreground">
              {delta > 0 ? `Hơn lần trước ${delta} câu` : `Kém lần trước ${-delta} câu`}
            </p>
          )}
        </div>
      </div>

      {missed.length > 0 && !applied && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {relearn.size > 0
              ? `${relearn.size} từ sẽ quay lại hàng ôn. Bấm vào từ bạn biết nhưng chọn nhầm.`
              : "Không đưa từ nào vào ôn lại."}
          </p>
          <ul className="flex flex-col gap-1.5">
            {missed.map((q) => {
              const on = relearn.has(q.cardId);
              return (
                <li key={q.cardId}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setRelearn((prev) => {
                        const next = new Set(prev);
                        if (on) next.delete(q.cardId);
                        else next.add(q.cardId);
                        return next;
                      })
                    }
                    className="flex min-h-12 w-full items-center gap-3 rounded-[10px] border border-border bg-surface px-4 text-left hover:bg-muted"
                  >
                    <span className="flex-1 font-semibold text-foreground">{q.term}</span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-bold",
                        on ? "bg-danger-soft text-danger" : "bg-success-soft text-success",
                      )}
                    >
                      {on ? "Ôn lại" : "Tôi biết"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {applied && <p className="text-sm text-muted-foreground">Kết quả bài này đã được áp dụng.</p>}

      <div className="flex justify-end">
        <Button className={cn(BUTTON, "gap-1.5")} onClick={finish} disabled={apply.isPending}>
          {apply.isPending && <Loader2 className="size-3.5 animate-spin" />}
          Xong
        </Button>
      </div>
    </section>
  );
}
