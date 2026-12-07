import { z } from "zod";
import { PartOfSpeech } from "@/shared/enums";
import { ContextSentenceSchema, TermSchema, TranslationSchema } from "@/shared/vocabulary/schema";
import { flattenDeckPath } from "@/shared/vocabulary/deck-name";
import { NoteTypeSchema } from "@/shared/vocabulary/note-type";
import { SetNameSchema } from "@/shared/vocabulary/set-schema";

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** "IELTS::Unit 1" → "IELTS - Unit 1". */
const DeckNameSchema = z.string().transform(flattenDeckPath).pipe(SetNameSchema);

export const VocabularyImportRowSchema = z.object({
  term: TermSchema,
  translation: TranslationSchema,
  partofSpeech: z.nativeEnum(PartOfSpeech),
  contextSentence: ContextSentenceSchema.optional(),
  deckName: DeckNameSchema.optional(),
  /** The deck's default when absent. */
  noteType: NoteTypeSchema.optional(),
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
  /** Names of the sets the import made. */
  decksCreated: z.array(z.string()),
});

export type VocabularyImportResult = z.infer<typeof VocabularyImportResultSchema>;
