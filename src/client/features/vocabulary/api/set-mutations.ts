"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  GeneratedDeckPreviewSchema,
  GeneratedDeckResultSchema,
  VocabularySetDeleteResponseSchema,
  VocabularySetSchema,
  VocabularySetUpdateResponseSchema,
  type GeneratedDeckConfirmInput,
  type VocabularySetCreateInput,
  type VocabularySetGenerateInput,
  type VocabularySetUpdateInput,
} from "@/shared/vocabulary/set-schema";
import { vocabularyQueries } from "./queries";

const JSON_HEADERS = { "Content-Type": "application/json" };

function useInvalidateVocabulary() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() });
}

export function useCreateVocabularySetMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "create"] as const,
    mutationFn: (input: VocabularySetCreateInput) =>
      fetchJson("/api/vocabulary-set", VocabularySetSchema, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    onSuccess: useInvalidateVocabulary(),
  });
}

export function usePreviewGeneratedDeckMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "generate", "preview"] as const,
    // The dialog shows the failure itself, and ignores a request it cancelled.
    meta: { silent: true },
    mutationFn: ({ input, signal }: { input: VocabularySetGenerateInput; signal: AbortSignal }) =>
      fetchJson("/api/vocabulary-set/generate/preview", GeneratedDeckPreviewSchema, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
        signal,
      }),
  });
}

export function useConfirmGeneratedDeckMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "generate", "confirm"] as const,
    mutationFn: (input: GeneratedDeckConfirmInput) =>
      fetchJson("/api/vocabulary-set/generate", GeneratedDeckResultSchema, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    onSuccess: useInvalidateVocabulary(),
  });
}

export function useUpdateVocabularySetMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "update"] as const,
    mutationFn: ({ id, ...input }: { id: string } & VocabularySetUpdateInput) =>
      fetchJson(`/api/vocabulary-set/${id}`, VocabularySetUpdateResponseSchema, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    onSuccess: useInvalidateVocabulary(),
  });
}

export function useDeleteVocabularySetMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "delete"] as const,
    mutationFn: (id: string) =>
      fetchJson(`/api/vocabulary-set/${id}`, VocabularySetDeleteResponseSchema, { method: "DELETE" }),
    onSuccess: useInvalidateVocabulary(),
  });
}

