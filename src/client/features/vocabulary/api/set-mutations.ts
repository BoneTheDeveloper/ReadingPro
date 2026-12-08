"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  VocabularySetDeleteResponseSchema,
  VocabularySetSchema,
  VocabularySetUpdateResponseSchema,
  type VocabularySetCreateInput,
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
      fetchJson("/api/vocabulary-sets", VocabularySetSchema, {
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
      fetchJson(`/api/vocabulary-sets/${id}`, VocabularySetUpdateResponseSchema, {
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
      fetchJson(`/api/vocabulary-sets/${id}`, VocabularySetDeleteResponseSchema, { method: "DELETE" }),
    onSuccess: useInvalidateVocabulary(),
  });
}

