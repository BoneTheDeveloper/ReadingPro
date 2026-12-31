// YouTube blocks caption requests from data-center addresses such as Vercel's,
// so the captions come from Supadata. YouTube's own Data API is free and serves
// video details to any server, but gives captions only to the video's owner.
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { log } from "@/server/lib/logger";
import { MAX_VIDEO_MINUTES } from "@/shared/plan/plans";
import { extractVideoId } from "@/shared/passage/youtube-url";

const DETAILS_TIMEOUT_MS = 10_000;
const TRANSCRIPT_TIMEOUT_MS = 30_000;

const fetchFailed = () => new AppError("youtube.fetch_failed", "Could not reach the video or its captions");

/** The key, or `youtube.fetch_failed` when it is not set: the user cannot fix either. */
function requireKey(name: "YOUTUBE_API_KEY" | "SUPADATA_API_KEY"): string {
  const key = process.env[name];
  if (!key) {
    log.error(`${name} is not set, so YouTube imports fail`);
    throw fetchFailed();
  }
  return key;
}

/** Reads the whole body inside the timeout; null when the service did not answer. */
async function request(service: string, url: URL, key: string, header: string, timeoutMs: number) {
  try {
    const response = await fetch(url, { headers: { [header]: key }, signal: AbortSignal.timeout(timeoutMs) });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    log.warn({ err: error, service }, "YouTube import request failed");
    return null;
  }
}

function parseBody<T>(service: string, schema: z.ZodType<T>, body: string): T {
  try {
    return schema.parse(JSON.parse(body));
  } catch (error) {
    log.error({ err: error, service }, "unexpected response to a YouTube import request");
    throw fetchFailed();
  }
}

/** Seconds in an ISO 8601 duration as YouTube writes it: `PT14M4S`, `P1DT2H`. */
export function parseDurationSeconds(duration: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  if (!match) return null;
  const [days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return ((days! * 24 + hours!) * 60 + minutes!) * 60 + seconds!;
}

const videoListSchema = z.object({
  items: z.array(z.object({ contentDetails: z.object({ duration: z.string().optional() }) })),
});

/**
 * The id of a video that may be imported, checked for free before any quota or
 * credit is spent. A live or upcoming stream has no duration yet. Seconds past
 * the last minute are allowed, so a video YouTube shows as 25:40 still fits.
 */
export async function requireImportableVideo(youtubeUrl: string): Promise<string> {
  const videoId = extractVideoId(youtubeUrl);
  if (!videoId) throw new AppError("youtube.url_invalid", "YouTube URL is invalid");

  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.search = new URLSearchParams({ part: "contentDetails", id: videoId }).toString();
  const response = await request("youtube-data", url, requireKey("YOUTUBE_API_KEY"), "x-goog-api-key", DETAILS_TIMEOUT_MS);
  if (response?.status !== 200) {
    if (response) log.error({ status: response.status, body: response.body.slice(0, 500) }, "YouTube Data API refused the request");
    throw fetchFailed();
  }

  const [video] = parseBody("youtube-data", videoListSchema, response.body).items;
  const seconds = parseDurationSeconds(video?.contentDetails.duration ?? "");
  if (!seconds) throw new AppError("youtube.video_unavailable", "Video does not exist, is private or is live", { videoId });
  if (seconds >= (MAX_VIDEO_MINUTES + 1) * 60) {
    throw new AppError("youtube.too_long", "Video is too long", { seconds, maxMinutes: MAX_VIDEO_MINUTES });
  }
  return videoId;
}

const transcriptSchema = z.object({ content: z.array(z.object({ text: z.string() })) });

/**
 * The video's captions, manual or automatic: English when it has them,
 * otherwise its first language. `native` never pays for a generated transcript.
 */
export async function fetchTranscript(videoId: string): Promise<string> {
  const key = requireKey("SUPADATA_API_KEY");
  const url = new URL("https://api.supadata.ai/v1/transcript");
  url.search = new URLSearchParams({
    url: `https://www.youtube.com/watch?v=${videoId}`,
    mode: "native",
    lang: "en",
  }).toString();
  const attempt = () => request("supadata", url, key, "x-api-key", TRANSCRIPT_TIMEOUT_MS);

  // Only failures on their side are worth repeating; Supadata does not charge for those.
  let response = await attempt();
  if (!response || response.status >= 500) response = await attempt();

  // Supadata answers 206 when the video has no captions.
  if (response?.status === 206) throw new AppError("youtube.no_transcript", "Video has no transcript", { videoId });
  if (response?.status !== 200) {
    if (response) log.error({ status: response.status, body: response.body.slice(0, 500) }, "Supadata returned no transcript");
    throw fetchFailed();
  }

  const text = parseBody("supadata", transcriptSchema, response.body).content.map((part) => part.text).join(" ");
  if (!text.trim()) throw new AppError("youtube.no_transcript", "Video has no transcript", { videoId });
  return text;
}
