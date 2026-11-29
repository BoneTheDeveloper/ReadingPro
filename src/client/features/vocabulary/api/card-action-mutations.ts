import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { fetchJson } from "@/client/lib/api/fetch-json";
import {
  CardActionResponseSchema,
  CardDeleteResponseSchema,
  type CardDueInput,
  type CardGradeInput,
  type CardResetInput,
  type CardSuspendInput,
} from "@/shared/vocabulary/card-action-schema";
import { vocabularyQueries } from "./queries";

const post = (body: object) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type CardAction =
  | ({ type: "due" } & CardDueInput)
  | ({ type: "reset" } & CardResetInput)
  | ({ type: "suspend" } & CardSuspendInput)
  | { type: "bury"; sessionId?: string }
  | ({ type: "grade" } & CardGradeInput)
  | { type: "delete"; sessionId?: string };

/** Sends one action; returns what undoes it, when it was given a session. */
export async function sendCardAction(id: string, action: CardAction): Promise<string | null> {
  if (action.type === "delete") {
    if (!action.sessionId) {
      await fetchJson(`/api/vocabulary/${id}`, z.void(), { method: "DELETE" });
      return null;
    }
    const url = `/api/vocabulary/${id}?sessionId=${action.sessionId}`;
    return (await fetchJson(url, CardDeleteResponseSchema, { method: "DELETE" })).undoId;
  }
  const { type, ...body } = action;
  return (await fetchJson(`/api/vocabulary/${id}/${type}`, CardActionResponseSchema, post(body)))
    .undoId;
}

/** A card action from a page that shows the saved words, which reload afterwards. */
export function useCardActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "card-action"] as const,
    mutationFn: ({ id, action }: { id: string; action: CardAction }) => sendCardAction(id, action),
    onSettled: () => queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
  });
}
