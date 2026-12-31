"use client";

import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeletePassageMutation } from "../api/mutations";
import { passageQueries } from "../api/queries";
import { subscriptionQueries } from "@/client/features/subscription";
import type { PassageListItem } from "@/shared/passage/schema";

const PASSAGE_PARAM = "passageId";

function getMostRecentPassageId(passages: PassageListItem[]): string | null {
  const completed = passages.filter((p) => p.status === "COMPLETED");
  return (
    completed.reduce<PassageListItem | null>((latest, passage) => {
      if (!latest) return passage;
      return passage.createdAt > latest.createdAt ? passage : latest;
    }, null)?.id ?? null
  );
}

/**
 * Owns which passage the workspace is reading. The id lives in the URL
 * (`?passageId=`) so a refresh, a bookmark, or a shared link all reopen the
 * same passage.
 */
export function usePassageLibrary() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: passages = [] } = useQuery(passageQueries.list());
  const deleteMutation = useDeletePassageMutation();

  // A failed import is given back in the background, so the usage shown has to be read again.
  const queryClient = useQueryClient();
  const failedCount = passages.filter((p) => p.status === "FAILED").length;
  useEffect(() => {
    if (failedCount > 0) void queryClient.invalidateQueries({ queryKey: subscriptionQueries.status().queryKey });
  }, [failedCount, queryClient]);

  // Resolving the param against the list is the single COMPLETED guard: a
  // stale, deleted, or hand-edited id reads as "nothing selected", so callers
  // never have to re-check the status themselves.
  const paramId = searchParams.get(PASSAGE_PARAM);
  const activeId = passages.some((p) => p.id === paramId && p.status === "COMPLETED")
    ? paramId
    : null;

  const setActiveId = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(searchParams);
      if (id) next.set(PASSAGE_PARAM, id);
      else next.delete(PASSAGE_PARAM);

      setSearchParams(next, { replace: true, preventScrollReset: true });
    },
    [searchParams, setSearchParams],
  );

  // Opens the most recent passage when nothing is selected yet. Self-limiting:
  // once the param resolves this returns early, so a passage finishing in the
  // background can never pull the reader away from what they are reading.
  useEffect(() => {
    if (activeId) return;

    const fallback = getMostRecentPassageId(passages);
    if (fallback) setActiveId(fallback);
  }, [activeId, passages, setActiveId]);

  const select = useCallback(
    (id: string) => {
      const target = passages.find((p) => p.id === id);
      if (target?.status !== "COMPLETED") return;
      setActiveId(id);
    },
    [passages, setActiveId],
  );

  const remove = useCallback(
    (id: string) => {
      deleteMutation.mutate(id, {
        onSuccess: () => {
          if (id === activeId) setActiveId(null);
        },
      });
    },
    [deleteMutation, activeId, setActiveId],
  );

  return {
    activeId,
    isDeleting: deleteMutation.isPending,
    select,
    remove,
  };
}
