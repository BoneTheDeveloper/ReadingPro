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

/** A card and the word it belongs to: a delete removes the whole word. */
export type CardTarget = { cardId: string; itemId: string };

/** Sends one action; returns what undoes it, when it was given a session. */
export async function sendCardAction({ cardId, itemId }: CardTarget, action: CardAction): Promise<string | null> {
  if (action.type === "delete") {
    if (!action.sessionId) {
      await fetchJson(`/api/vocabulary-items/${itemId}`, z.void(), { method: "DELETE" });
      return null;
    }
    const url = `/api/vocabulary-items/${itemId}?sessionId=${action.sessionId}&cardId=${cardId}`;
    return (await fetchJson(url, CardDeleteResponseSchema, { method: "DELETE" })).undoId;
  }
  const { type, ...body } = action;
  return (await fetchJson(`/api/vocabulary-items/cards/${cardId}/${type}`, CardActionResponseSchema, post(body)))
    .undoId;
}

/** A card action from a page that shows the saved words, which reload afterwards. */
export function useCardActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["vocabulary", "card-action"] as const,
    mutationFn: ({ target, action }: { target: CardTarget; action: CardAction }) => sendCardAction(target, action),
    onSettled: () => queryClient.invalidateQueries({ queryKey: vocabularyQueries.all() }),
  });
}
