"use client";

import { useEffect, useRef } from "react";
import { queryOptions, skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRefreshSubscription } from "@/client/features/subscription";
import { z } from "zod";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  QuizApplyResponseSchema,
  QuizDetailSchema,
  QuizSummarySchema,
  type QuizApplyInput,
  type QuizCreateInput,
} from "@/shared/vocabulary/quiz-schema";
import { vocabularyQueries } from "./queries";

const JSON_HEADERS = { "Content-Type": "application/json" };
const POLL_MS = 3_000;

export const quizQueries = {
  all: () => ["vocabulary-quiz"] as const,

  /** Polls while a quiz is still being written, so it turns ready on its own. */
  list: (enabled = true) =>
    queryOptions({
      queryKey: [...quizQueries.all(), "list"] as const,
      queryFn: enabled
        ? ({ signal }) => fetchJson("/api/vocabulary-quizzes", QuizSummarySchema.array(), { signal })
        : skipToken,
      refetchInterval: (query) => (query.state.data?.some((q) => q.status === "PENDING") ? POLL_MS : false),
      refetchIntervalInBackground: true,
    }),

  detail: (id: string) =>
    queryOptions({
      queryKey: [...quizQueries.all(), "detail", id] as const,
      queryFn: ({ signal }) => fetchJson(`/api/vocabulary-quizzes/${id}`, QuizDetailSchema, { signal }),
      refetchInterval: (query) => (query.state.data?.status === "PENDING" ? POLL_MS : false),
    }),
};

export function useCreateQuizMutation() {
  const queryClient = useQueryClient();
  const refresh = useRefreshSubscription();
  return useMutation({
    mutationKey: ["vocabulary", "quiz", "create"] as const,
    // The dialog shows the failure itself.
    meta: { silent: true },
    mutationFn: (input: QuizCreateInput) =>
      fetchJson("/api/vocabulary-quizzes", QuizSummarySchema, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quizQueries.all() }),
    // A unit is spent once the quiz is accepted.
    onSettled: refresh,
  });
}

export function useRetryQuizMutation() {
  const queryClient = useQueryClient();
  const refresh = useRefreshSubscription();
  return useMutation({
    mutationKey: ["vocabulary", "quiz", "retry"] as const,
    mutationFn: (id: string) =>
      fetchJson(`/api/vocabulary-quizzes/${id}/retry`, QuizSummarySchema, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quizQueries.all() }),
    onSettled: refresh,
  });
}

export function useSaveQuizProgressMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "quiz", "progress", id] as const,
    mutationFn: (answers: number[]) =>
      fetchJson(`/api/vocabulary-quizzes/${id}/progress`, z.void(), {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ answers }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...quizQueries.all(), "list"] }),
  });
}

export function useApplyQuizMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "quiz", "apply", id] as const,
    mutationFn: (input: QuizApplyInput) =>
      fetchJson(`/api/vocabulary-quizzes/${id}/apply`, QuizApplyResponseSchema, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
        queryClient.invalidateQueries({ queryKey: quizQueries.all() }),
      ]),
  });
}

/**
 * Quizzes ready to take (written, not finished), for a badge; and a toast
 * when one being written turns ready, wherever the dialog is.
 */
export function useReadyQuizCount(enabled: boolean): number {
  const quizzes = useQuery(quizQueries.list(enabled)).data;
  const pending = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!quizzes) return;
    const previous = pending.current;
    if (previous) {
      for (const quiz of quizzes) {
        if (!previous.has(quiz.id)) continue;
        if (quiz.status === "COMPLETED") toast.success("Bài ôn bằng AI đã sẵn sàng.");
        if (quiz.status === "FAILED") toast.error("Không tạo được bài ôn. Lượt dùng vẫn được tính.");
      }
    }
    pending.current = new Set(quizzes.filter((q) => q.status === "PENDING").map((q) => q.id));
  }, [quizzes]);

  return (quizzes ?? []).filter((q) => q.status === "COMPLETED" && q.answered < q.questionCount).length;
}
