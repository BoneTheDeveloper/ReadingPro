// Real speakers' recordings on Wikimedia Commons, which names them by accent:
// "File:En-uk-sun.ogg", "File:En-us-ice cream.ogg".

export type CommonsAudio = { ukAudioUrl: string | null; usAudioUrl: string | null };

/** Only Commons' own file host: the page's media-src allows that host alone. */
const AUDIO_HOST = "https://upload.wikimedia.org/";
const ACCENT_TITLE = /^File:En-(uk|us)-/i;

/** The Commons API titles to ask for (`prop=imageinfo`), one per accent. */
export const commonsTitles = (term: string) => [`File:En-uk-${term}.ogg`, `File:En-us-${term}.ogg`];

/** The file URL of each accent's recording, from a `formatversion=2` answer. */
export function parseCommonsAudio(body: unknown): CommonsAudio {
  const pages: unknown[] = (body as { query?: { pages?: unknown } })?.query?.pages as unknown[];
  const found: CommonsAudio = { ukAudioUrl: null, usAudioUrl: null };
  for (const page of Array.isArray(pages) ? pages : []) {
    const { title, imageinfo } = (page ?? {}) as { title?: unknown; imageinfo?: { url?: unknown }[] };
    const accent = typeof title === "string" ? title.match(ACCENT_TITLE)?.[1]?.toLowerCase() : undefined;
    const raw = Array.isArray(imageinfo) ? imageinfo[0]?.url : undefined;
    if (!accent || typeof raw !== "string" || !raw.startsWith(AUDIO_HOST)) continue;
    const url = new URL(raw);
    url.search = ""; // Commons appends tracking parameters.
    found[accent === "uk" ? "ukAudioUrl" : "usAudioUrl"] = url.toString();
  }
  return found;
}
