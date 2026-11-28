import { z } from "zod";
import { PartOfSpeech } from "@/shared/enums";
import { ContextSentenceSchema, TermSchema, TranslationSchema } from "@/shared/vocabulary/schema";
import { SET_PATH_SEPARATOR, SetNameSchema } from "@/shared/vocabulary/set-schema";

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
const MAX_DECK_DEPTH = 5;

/** "IELTS :: Unit 1" → "IELTS::Unit 1"; every segment is a valid set name. */
const DeckPathSchema = z
  .string()
  .transform((path) => path.split(SET_PATH_SEPARATOR))
  .pipe(z.array(SetNameSchema).max(MAX_DECK_DEPTH))
  .transform((names) => names.join(SET_PATH_SEPARATOR));

export const VocabularyImportRowSchema = z.object({
  term: TermSchema,
  translation: TranslationSchema,
  partofSpeech: z.nativeEnum(PartOfSpeech),
  contextSentence: ContextSentenceSchema.optional(),
  deckPath: DeckPathSchema.optional(),
});

export type VocabularyImportRow = z.output<typeof VocabularyImportRowSchema>;

export const VocabularyImportInputSchema = z.object({
  rows: z.array(VocabularyImportRowSchema).min(1).max(IMPORT_MAX_ROWS),
  /** The set for rows that name none; the default set when absent. */
  defaultSetId: z.string().uuid().optional(),
  duplicates: z.enum(["skip", "allow"]),
});

export type VocabularyImportInput = z.output<typeof VocabularyImportInputSchema>;

export const VocabularyImportResultSchema = z.object({
  created: z.number().int().nonnegative(),
  skippedDuplicates: z.number().int().nonnegative(),
  /** Paths of the sets the import made. */
  decksCreated: z.array(z.string()),
});

export type VocabularyImportResult = z.infer<typeof VocabularyImportResultSchema>;
