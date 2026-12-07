/* One study session on the client: what is left, what was answered, and what
   can still be taken back. */
import type { ReviewRating } from "@/shared/enums";
import type { ReviewCard } from "@/shared/vocabulary/review-schema";

type Result = { term: string; rating: ReviewRating };

type Step = { undoId: string | null; queue: ReviewCard[]; results: Result[] };

export type StudyState = { queue: ReviewCard[]; results: Result[]; history: Step[] };

export const startStudy = (queue: ReviewCard[]): StudyState => ({ queue, results: [], history: [] });

/**
 * The current card has been dealt with. A rated card still on a short learning
 * step comes back before the session ends.
 */
export function advance(
  state: StudyState,
  step: { undoId: string | null; rating?: ReviewRating; card?: ReviewCard },
): StudyState {
  const [current, ...rest] = state.queue;
  if (!current) return state;
  const again = step.card && step.card.scheduledDays === 0 && step.card.status !== "REVIEW";
  return {
    queue: again ? [...rest, step.card!] : rest,
    results: step.rating
      ? [...state.results, { term: current.term, rating: step.rating }]
      : state.results,
    history: [...state.history, { undoId: step.undoId, queue: state.queue, results: state.results }],
  };
}

/** Goes back one step, showing `card` as the server now has it. */
export function takeBack(state: StudyState, card: ReviewCard): StudyState {
  const last = state.history.at(-1);
  if (!last) return state;
  return {
    queue: [card, ...last.queue.slice(1)],
    results: last.results,
    history: state.history.slice(0, -1),
  };
}

/**
 * Applies an edit of a word to every card of it, including those a step may
 * bring back.
 */
export function editCard(state: StudyState, itemId: string, fields: Partial<ReviewCard>): StudyState {
  const edit = (queue: ReviewCard[]) =>
    queue.map((card) => (card.itemId === itemId ? { ...card, ...fields } : card));
  return {
    ...state,
    queue: edit(state.queue),
    history: state.history.map((step) => ({ ...step, queue: edit(step.queue) })),
  };
}

/** Cards left, as the deck list counts them. */
export function countLeft(queue: ReviewCard[]) {
  const left = { new: 0, learning: 0, due: 0 };
  for (const card of queue) {
    if (card.status === "NEW") left.new++;
    else if (card.status === "REVIEW") left.due++;
    else left.learning++;
  }
  return left;
}
