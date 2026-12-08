"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/client/lib/api/error-message";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  VocabularyItemSchema,
  VocabularyUpdateInputSchema,
  type VocabularyInput,
  type VocabularyUpdateInput,
} from "@/shared/vocabulary/schema";
import { VocabularyImportResultSchema, type VocabularyImportInput } from "@/shared/vocabulary/import-schema";
import { StudySettingsSchema, type StudySettingsUpdate } from "@/shared/vocabulary/settings-schema";
import { vocabularyQueries } from "./queries";
import { getDuplicates } from "../lib/duplicates";
import { writeLastDeck } from "../lib/last-deck";

export function useCreateVocabularyMutation() {
  const queryClient = useQueryClient();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useMutation({
    mutationKey: ["vocabulary", "create"] as const,
    mutationFn: (input: VocabularyInput) =>
      fetchJson("/api/vocabulary-items", VocabularyItemSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    // The form shows the duplicate warning itself. Other failures, and a warning
    // whose form is gone, are toasted so no save fails in silence.
    meta: { silent: true },
    onError: (error) => {
      if (!getDuplicates(error)) toast.error(getErrorMessage(error));
      else if (!mounted.current) toast.warning(`Chưa lưu: ${getErrorMessage(error)}`);
    },
    onSuccess: (_item, input) => {
      if (input.vocabularySetId) writeLastDeck(input.vocabularySetId);
      return queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() });
    },
  });
}

export function useImportVocabularyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "import"] as const,
    mutationFn: (input: VocabularyImportInput) =>
      fetchJson("/api/vocabulary-items/import", VocabularyImportResultSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
  });
}

export function useUpdateVocabularyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "update"] as const,
    mutationFn: ({ id, ...input }: { id: string } & VocabularyUpdateInput) =>
      fetchJson(`/api/vocabulary-items/${id}`, VocabularyItemSchema, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(VocabularyUpdateInputSchema.parse(input)),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
  });
}

export function useUpdateStudySettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "settings", "update"] as const,
    mutationFn: (input: StudySettingsUpdate) =>
      fetchJson("/api/vocabulary-items/settings", StudySettingsSchema, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
  });
}
