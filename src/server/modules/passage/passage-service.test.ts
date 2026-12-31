import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { PLAN_QUOTAS } from "@/shared/plan/plans";
import { parseDurationSeconds } from "./ingestion/youtube-transcript";
import { submitPassageForUser } from "./passage-service";

vi.mock("workflow/api", () => ({ start: vi.fn(async () => ({})) }));

const userIds: string[] = [];
const fetchMock = vi.fn<(url: URL) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("YOUTUBE_API_KEY", "test-youtube-key");
  vi.stubEnv("SUPADATA_API_KEY", "test-supadata-key");
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
  vi.mocked(start).mockClear();
  await deleteTestUsers(userIds);
});

async function newUser() {
  const userId = await createTestUser();
  userIds.push(userId);
  return userId;
}

async function used(userId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT COALESCE(SUM("count"), 0)::int AS "count" FROM "UsageCounter"
     WHERE "userId" = $1 AND "feature" = 'passage_import'`,
    [userId],
  );
  return rows[0]!.count;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const captions = (words: number) => json({ content: [{ text: "word ".repeat(words) }], lang: "en" });

/** Answers the video check with `duration` (null: no such video) and each caption request with the next of `transcripts`. */
function mockServices(duration: string | null, ...transcripts: (() => Response)[]) {
  fetchMock.mockImplementation(async (url) => {
    if (url.hostname === "www.googleapis.com") return json({ items: duration ? [{ contentDetails: { duration } }] : [] });
    const next = transcripts.shift();
    if (!next) throw new Error("unexpected caption request");
    return next();
  });
}

const captionRequests = () => fetchMock.mock.calls.filter(([url]) => url.hostname === "api.supadata.ai").length;

const importVideo = (userId: string) =>
  submitPassageForUser(userId, {
    sourceType: "YOUTUBE",
    title: "YouTube Video",
    youtubeUrl: "https://www.youtube.com/watch?v=arj7oStGLkU",
  });

describe("importing a YouTube video", () => {
  it("fetches the captions once, hands them to the workflow and counts one import", async () => {
    const userId = await newUser();
    mockServices("PT14M4S", () => captions(80));

    expect(await importVideo(userId)).toMatchObject({ status: "PENDING", sourceType: "YOUTUBE" });

    expect(captionRequests()).toBe(1);
    const [, args] = vi.mocked(start).mock.calls[0] as unknown as [unknown, [{ source: string }]];
    expect(args[0].source).toContain("word word");
    expect(await used(userId)).toBe(1);
  });

  it("accepts a video longer than the Free text limit", async () => {
    const userId = await newUser();
    mockServices("PT25M59S", () => captions(5_000));
    await expect(importVideo(userId)).resolves.toMatchObject({ status: "PENDING" });
  });

  it.each([
    ["PT26M", "youtube.too_long"],
    ["PT3H7M", "youtube.too_long"],
    ["P0D", "youtube.video_unavailable"],
    [null, "youtube.video_unavailable"],
  ])("refuses a video of length %s before any caption request", async (duration, reason) => {
    const userId = await newUser();
    mockServices(duration);
    await expect(importVideo(userId)).rejects.toMatchObject({ reason });
    expect(captionRequests()).toBe(0);
    expect(await used(userId)).toBe(0);
  });

  it("gives the import back when the video has no captions", async () => {
    const userId = await newUser();
    mockServices("PT5M", () => json({ error: "transcript-unavailable" }, 206));
    await expect(importVideo(userId)).rejects.toMatchObject({ reason: "youtube.no_transcript" });
    expect(captionRequests()).toBe(1);
    expect(await used(userId)).toBe(0);
  });

  it("gives the import back when the captions are too short", async () => {
    const userId = await newUser();
    mockServices("PT5M", () => captions(10));
    await expect(importVideo(userId)).rejects.toMatchObject({ reason: "passage.too_short" });
    expect(await used(userId)).toBe(0);
  });

  it("tries again once after a failure on the caption service's side", async () => {
    const userId = await newUser();
    mockServices("PT5M", () => json({}, 502), () => captions(80));
    await expect(importVideo(userId)).resolves.toMatchObject({ status: "PENDING" });
    expect(await used(userId)).toBe(1);
  });

  it.each([
    ["the service keeps failing", 502, 2],
    ["the credits are used up", 429, 1],
  ])("reports a failed fetch, not missing captions, when %s", async (_case, status, requests) => {
    const userId = await newUser();
    mockServices("PT5M", () => json({}, status), () => json({}, status));
    await expect(importVideo(userId)).rejects.toMatchObject({ reason: "youtube.fetch_failed", status: 502 });
    expect(captionRequests()).toBe(requests);
    expect(await used(userId)).toBe(0);
  });

  it("makes no caption request for a user with no imports left", async () => {
    const userId = await newUser();
    mockServices("PT5M", ...Array.from({ length: PLAN_QUOTAS.FREE.passage_import }, () => () => captions(80)));
    for (let i = 0; i < PLAN_QUOTAS.FREE.passage_import; i++) await importVideo(userId);
    fetchMock.mockClear();

    await expect(importVideo(userId)).rejects.toMatchObject({ reason: "plan.quota_exceeded" });
    expect(captionRequests()).toBe(0);
  });
});

it("reads YouTube's durations", () => {
  expect(parseDurationSeconds("PT14M4S")).toBe(844);
  expect(parseDurationSeconds("PT3H7M")).toBe(11_220);
  expect(parseDurationSeconds("P1DT2H")).toBe(93_600);
  expect(parseDurationSeconds("")).toBeNull();
});
