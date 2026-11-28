"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  GeneratedDeckPreviewSchema,
  VocabularySetDeleteResponseSchema,
  VocabularySetSchema,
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
      fetchJson("/api/vocabulary-set/generate", VocabularySetSchema, {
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
      fetchJson(`/api/vocabulary-set/${id}`, VocabularySetSchema, {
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

export function useAddVocabularySetItemsMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "add-items"] as const,
    mutationFn: ({ id, itemIds }: { id: string; itemIds: string[] }) =>
      fetchJson(`/api/vocabulary-set/${id}/items`, z.void(), {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ itemIds }),
      }),
    onSuccess: useInvalidateVocabulary(),
  });
}

export function useRemoveVocabularySetItemMutation() {
  return useMutation({
    mutationKey: ["vocabulary", "sets", "remove-item"] as const,
    mutationFn: ({ id, itemId }: { id: string; itemId: string }) =>
      fetchJson(`/api/vocabulary-set/${id}/items/${itemId}`, z.void(), { method: "DELETE" }),
    onSuccess: useInvalidateVocabulary(),
  });
}
