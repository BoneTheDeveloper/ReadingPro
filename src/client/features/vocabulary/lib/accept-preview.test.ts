import { describe, expect, it } from "vitest";
import { acceptPreview } from "./accept-preview";

const item = { term: "gate", translation: "cổng", partofSpeech: "NOUN" as const };

describe("acceptPreview", () => {
  it("sends back only the sentences the model wrote", () => {
    const accepted = acceptPreview({
      parentName: "Travel",
      groups: [
        {
          name: "Airport",
          items: [
            { ...item, id: "a", contextSentence: "Go to the gate.", contextTranslation: "Đến cổng.", generated: true },
            { ...item, id: "b", contextSentence: "From my reading.", contextTranslation: null, generated: false },
          ],
        },
      ],
    });

    expect(accepted.groups[0].items).toEqual([
      { id: "a", partofSpeech: "NOUN", contextSentence: "Go to the gate.", contextTranslation: "Đến cổng." },
      { id: "b", partofSpeech: "NOUN" },
    ]);
  });
});
