import { z } from "zod";
import { VocabularyItemSchema, VocabularyStatusCountsSchema } from "@/shared/vocabulary/schema";
import { NoteTypeSchema } from "@/shared/vocabulary/note-type";

/** Separates deck paths in Anki files ("IELTS::Unit 1"), so a name cannot contain it. */
export const SET_PATH_SEPARATOR = "::";
export const SET_NAME_MAX = 60;

export const SetNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(SET_NAME_MAX)
  // A colon at either end would merge with the separator: "A:" + "::" + "x".
  .refine((name) => !name.includes(SET_PATH_SEPARATOR) && !name.startsWith(":") && !name.endsWith(":"), {
    message: 'A set name cannot contain "::" or start or end with ":"',
  });
const ItemIdsSchema = z.array(z.string().uuid()).max(200);

/**
 * A set is a name plus the words filed in it; a word is in exactly one set.
 * Every set looks the same whether it was built by hand or generated; progress
 * is counted from member statuses on read.
 */
export const VocabularySetSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** The set new words land in when none is picked. */
  isDefault: z.boolean(),
  /** The note type a word saved here gets when it names none. */
  defaultNoteType: NoteTypeSchema,
  createdAt: z.coerce.date(),
  /** Most recent rating of any word in this set, from any review; null if never studied. */
  lastStudiedAt: z.coerce.date().nullable(),
  /** Whether that rating falls in the user's current local day. */
  studiedToday: z.boolean(),
  itemCount: z.number().int().nonnegative(),
  /** Status counts of this set's cards. */
  progress: VocabularyStatusCountsSchema,
  /** Cards waiting today, within what is left of the daily limits. */
  today: z.object({
    new: z.number().int().nonnegative(),
    learning: z.number().int().nonnegative(),
    due: z.number().int().nonnegative(),
  }),
  items: z.array(VocabularyItemSchema),
});

export type VocabularySet = z.infer<typeof VocabularySetSchema>;

export const VocabularySetListResponseSchema = z.array(VocabularySetSchema);

export const VocabularySetCreateInputSchema = z.object({
  name: SetNameSchema,
  itemIds: ItemIdsSchema.default([]),
  defaultNoteType: NoteTypeSchema.optional(),
});

export type VocabularySetCreateInput = z.input<typeof VocabularySetCreateInputSchema>;

export const VocabularySetUpdateInputSchema = z
  .object({
    name: SetNameSchema.optional(),
    defaultNoteType: NoteTypeSchema.optional(),
    /** Also give the set's words the new default note type. */
    applyToWords: z.boolean().optional(),
  })
  .refine((input) => input.name !== undefined || input.defaultNoteType !== undefined, {
    message: "Nothing to update",
  });

export type VocabularySetUpdateInput = z.infer<typeof VocabularySetUpdateInputSchema>;

export const VocabularySetUpdateResponseSchema = z.object({
  set: VocabularySetSchema,
  /** Words left on their type: a cloze needs a sentence that holds the word. */
  wordsKept: z.number().int().nonnegative(),
});

export const VocabularySetItemsInputSchema = z.object({
  itemIds: ItemIdsSchema.min(1),
});

export const VocabularySetDeleteResponseSchema = z.object({
  /** Words removed with the set. */
  deletedWords: z.number().int().nonnegative(),
});

export const VocabularySetIdParamSchema = z.object({ id: z.string().uuid() });

export const VocabularySetItemParamSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
});
