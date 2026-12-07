import { describe, expect, it } from "vitest";
import type { ReviewCard } from "@/shared/vocabulary/review-schema";
import { advance, countLeft, editCard, startStudy, takeBack } from "./study-history";

const card = (id: string, fields: Partial<ReviewCard> = {}) =>
  ({ id, itemId: id, term: id, status: "NEW", scheduledDays: 0, ...fields }) as ReviewCard;

const ids = (queue: ReviewCard[]) => queue.map((c) => c.id);

describe("study history", () => {
  it("brings a card on a learning step back at the end, and takes the step back", () => {
    const start = startStudy([card("a"), card("b")]);

    const rated = advance(start, { undoId: "u1", rating: "AGAIN", card: card("a", { status: "LEARNING" }) });
    expect(ids(rated.queue)).toEqual(["b", "a"]);
    expect(countLeft(rated.queue)).toEqual({ new: 1, learning: 1, due: 0 });

    const undone = takeBack(rated, card("a"));
    expect(ids(undone.queue)).toEqual(["a", "b"]);
    expect(undone.results).toEqual([]);
    expect(undone.history).toEqual([]);
  });

  it("drops a card that was only moved out of the session", () => {
    const next = advance(startStudy([card("a")]), { undoId: "u1" });

    expect(next.queue).toEqual([]);
    expect(next.results).toEqual([]);
  });

  it("keeps an edit when an earlier step is taken back", () => {
    const rated = advance(startStudy([card("a"), card("b")]), { undoId: "u1" });
    const edited = editCard(rated, "b", { term: "new b" });

    expect(takeBack(edited, card("a")).queue[1].term).toBe("new b");
  });
});
