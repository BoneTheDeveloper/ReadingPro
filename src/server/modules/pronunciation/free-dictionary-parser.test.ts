import { describe, expect, it } from "vitest";
import { parseFreeDictionary } from "./free-dictionary-parser";

describe("parseFreeDictionary", () => {
  it("tells the UK and US IPA apart by their audio file names", () => {
    const body = [
      {
        phonetics: [
          { audio: "https://api.dictionaryapi.dev/media/pronunciations/en/schedule-au.mp3" },
          { text: "/ˈskɛ.dʒu.əl/", audio: "" },
          { text: "/ˈʃɛd.juːl/", audio: "https://api.dictionaryapi.dev/media/pronunciations/en/schedule-uk.mp3" },
          { text: "/ˈskɛ.dʒu.əl/", audio: "https://api.dictionaryapi.dev/media/pronunciations/en/schedule-us.mp3" },
        ],
      },
    ];
    expect(parseFreeDictionary(body)).toEqual({ ukIpa: "ˈʃɛd.juːl", usIpa: "ˈskɛ.dʒu.əl" });
  });

  it("gives an accent without its own IPA the entry's first IPA", () => {
    const body = [
      {
        phonetics: [
          { text: "/həˈləʊ/" },
          { text: "/həˈloʊ/", audio: "https://api.dictionaryapi.dev/media/pronunciations/en/hello-us.mp3" },
        ],
      },
    ];
    expect(parseFreeDictionary(body)).toEqual({ ukIpa: "həˈləʊ", usIpa: "həˈloʊ" });
  });

  it("finds nothing in a not-found answer or junk", () => {
    const empty = { ukIpa: null, usIpa: null };
    expect(parseFreeDictionary({ title: "No Definitions Found" })).toEqual(empty);
    expect(parseFreeDictionary([{ phonetics: [null, 3, { audio: "https://evil.example/a-uk.mp3" }] }])).toEqual(empty);
  });
});
