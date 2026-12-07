import { z } from "zod";

export const ACCENTS = ["uk", "us"] as const;

export type Accent = (typeof ACCENTS)[number];

const VoiceSchema = z.object({
  /** IPA without slashes; null when the source has none for this accent. */
  ipa: z.string().nullable(),
  /** A recording of a real speaker; null means browser speech only. */
  audioUrl: z.string().url().nullable(),
});

export type Voice = z.infer<typeof VoiceSchema>;

export const PronunciationSchema = z.object({
  term: z.string(),
  uk: VoiceSchema,
  us: VoiceSchema,
});

export type Pronunciation = z.infer<typeof PronunciationSchema>;

export const PronunciationQuerySchema = z.object({
  term: z.string().trim().min(1).max(80).transform((value) => value.replace(/\s+/g, " ").toLowerCase()),
});
