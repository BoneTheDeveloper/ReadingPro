import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { start } from "workflow/api";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { PLAN_QUOTAS } from "@/shared/plan/plans";
import { parseDurationSeconds } from "./ingestion/youtube-transcript";
import { listPassagesForUser, submitPassageForUser } from "./passage-service";
import { failStep, preprocessStep, type PassageProcessingInput } from "./workflow/steps";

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

/** Runs the steps the workflow runs up to the AI rewrite, on the input it was started with. */
async function loadCaptions() {
  const [, args] = vi.mocked(start).mock.calls.at(-1) as unknown as [unknown, [PassageProcessingInput]];
  try {
    return await preprocessStep(args[0]);
  } catch (error) {
    await failStep(args[0]);
    throw error;
  }
}

describe("importing a YouTube video", () => {
  it("saves the passage without waiting for the captions, and counts one import", async () => {
    const userId = await newUser();
    mockServices("PT14M4S");

    expect(await importVideo(userId)).toMatchObject({ status: "PENDING", sourceType: "YOUTUBE" });

    expect(captionRequests()).toBe(0);
    expect(await used(userId)).toBe(1);
  });

  it.each([
    ["PT26M", "youtube.too_long"],
    ["PT3H7M", "youtube.too_long"],
    ["P0D", "youtube.video_unavailable"],
    [null, "youtube.video_unavailable"],
  ])("refuses a video of length %s before anything is saved", async (duration, reason) => {
    const userId = await newUser();
    mockServices(duration);
    await expect(importVideo(userId)).rejects.toMatchObject({ reason });
    expect(await listPassagesForUser(userId)).toEqual([]);
    expect(await used(userId)).toBe(0);
  });

  it("starts nothing for a user with no imports left", async () => {
    const userId = await newUser();
    mockServices("PT5M");
    for (let i = 0; i < PLAN_QUOTAS.FREE.passage_import; i++) await importVideo(userId);
    vi.mocked(start).mockClear();

    await expect(importVideo(userId)).rejects.toMatchObject({ reason: "plan.quota_exceeded" });
    expect(start).not.toHaveBeenCalled();
  });
});

describe("fetching a video's captions in the workflow", () => {
  it("accepts captions longer than the Free text limit", async () => {
    const userId = await newUser();
    mockServices("PT25M59S", () => captions(5_000));
    await importVideo(userId);

    expect((await loadCaptions()).normalized).toContain("word word");
    expect(captionRequests()).toBe(1);
    expect(await used(userId)).toBe(1);
  });

  it("tries again once after a failure on the caption service's side", async () => {
    const userId = await newUser();
    mockServices("PT5M", () => json({}, 502), () => captions(80));
    await importVideo(userId);

    await expect(loadCaptions()).resolves.toBeDefined();
    expect(await used(userId)).toBe(1);
  });

  it.each([
    ["the video has no captions", "youtube.no_transcript", 1, () => json({ error: "transcript-unavailable" }, 206)],
    ["the captions are too short", "passage.too_short", 1, () => captions(10)],
    ["the service keeps failing", "youtube.fetch_failed", 2, () => json({}, 502)],
    ["the credits are used up", "youtube.fetch_failed", 1, () => json({}, 429)],
  ])("fails the passage with its reason and gives the import back when %s", async (_case, reason, requests, answer) => {
    const userId = await newUser();
    mockServices("PT5M", answer, answer);
    await importVideo(userId);

    // Fatal, so the workflow does not repeat a paid request.
    await expect(loadCaptions()).rejects.toSatisfy((error) => FatalError.is(error));

    expect(captionRequests()).toBe(requests);
    expect(await listPassagesForUser(userId)).toMatchObject([{ status: "FAILED", failureReason: reason }]);
    expect(await used(userId)).toBe(0);
  });
});

it("reads YouTube's durations", () => {
  expect(parseDurationSeconds("PT14M4S")).toBe(844);
  expect(parseDurationSeconds("PT3H7M")).toBe(11_220);
  expect(parseDurationSeconds("P1DT2H")).toBe(93_600);
  expect(parseDurationSeconds("")).toBeNull();
});
