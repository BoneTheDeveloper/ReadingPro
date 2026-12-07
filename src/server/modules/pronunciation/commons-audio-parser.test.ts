import { describe, expect, it } from "vitest";
import { commonsTitles, parseCommonsAudio } from "./commons-audio-parser";

describe("parseCommonsAudio", () => {
  it("takes each accent's file URL without tracking parameters", () => {
    const body = {
      query: {
        pages: [
          { title: "File:En-uk-look.ogg", missing: true },
          {
            title: "File:En-us-ice cream.ogg",
            imageinfo: [{ url: "https://upload.wikimedia.org/wikipedia/commons/2/28/En-us-ice_cream.ogg?utm_source=x" }],
          },
        ],
      },
    };
    expect(parseCommonsAudio(body)).toEqual({
      ukAudioUrl: null,
      usAudioUrl: "https://upload.wikimedia.org/wikipedia/commons/2/28/En-us-ice_cream.ogg",
    });
  });

  it("ignores other hosts, other files and junk", () => {
    const body = {
      query: {
        pages: [
          { title: "File:En-uk-sun.ogg", imageinfo: [{ url: "https://evil.example/En-uk-sun.ogg" }] },
          { title: "File:De-sun.ogg", imageinfo: [{ url: "https://upload.wikimedia.org/De-sun.ogg" }] },
          null,
        ],
      },
    };
    const empty = { ukAudioUrl: null, usAudioUrl: null };
    expect(parseCommonsAudio(body)).toEqual(empty);
    expect(parseCommonsAudio({ error: "bad" })).toEqual(empty);
  });

  it("asks for one file per accent", () => {
    expect(commonsTitles("ice cream")).toEqual(["File:En-uk-ice cream.ogg", "File:En-us-ice cream.ogg"]);
  });
});
