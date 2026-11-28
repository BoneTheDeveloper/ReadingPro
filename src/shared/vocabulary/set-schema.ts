import { z } from "zod";
import { VocabularyItemSchema, VocabularyStatusCountsSchema } from "@/shared/vocabulary/schema";

/** Joins the names of a deck path ("IELTS::Unit 1"), so a name cannot contain it. */
export const SET_PATH_SEPARATOR = "::";
export const SET_NAME_MAX = 60;

/** Sets nest this deep at most, so every set path can be exported and imported. */
export const SET_MAX_DEPTH = 5;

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
 * A set is a name plus the words filed in it; a word is in exactly one set, and
 * sets nest like Anki decks. Every set looks the same whether it was built by
 * hand or generated; progress is counted from member statuses on read.
 */
export const VocabularySetSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  parentId: z.string().uuid().nullable(),
  /** The names from the top-level set down to this one, e.g. "IELTS::Unit 1". */
  path: z.string(),
  /** The set new words land in; it cannot be deleted. */
  isDefault: z.boolean(),
  /** New words of this set that may be introduced per day. */
  dailyNewLimit: z.number().int().nonnegative(),
  createdAt: z.coerce.date(),
  /** Most recent rating of any word in this set, from any review; null if never studied. */
  lastStudiedAt: z.coerce.date().nullable(),
  /** Whether that rating falls in the user's current local day. */
  studiedToday: z.boolean(),
  itemCount: z.number().int().nonnegative(),
  /** Status counts of this set's own words. */
  progress: VocabularyStatusCountsSchema,
  /** Own studied words whose review time has come. */
  dueCount: z.number().int().nonnegative(),
  /** The same counts summed over this set and every set below it. */
  totals: VocabularyStatusCountsSchema.extend({ due: z.number().int().nonnegative() }),
  items: z.array(VocabularyItemSchema),
});

export type VocabularySet = z.infer<typeof VocabularySetSchema>;

export const VocabularySetListResponseSchema = z.array(VocabularySetSchema);

export const VocabularySetCreateInputSchema = z.object({
  name: SetNameSchema,
  itemIds: ItemIdsSchema.default([]),
  parentId: z.string().uuid().optional(),
});

export type VocabularySetCreateInput = z.input<typeof VocabularySetCreateInputSchema>;

export const SET_DAILY_NEW_LIMIT_MAX = 999;

export const VocabularySetUpdateInputSchema = z
  .object({
    name: SetNameSchema,
    dailyNewLimit: z.number().int().min(0).max(SET_DAILY_NEW_LIMIT_MAX),
    /** Moves the set under this one; null moves it to the top level. */
    parentId: z.string().uuid().nullable(),
  })
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

export type VocabularySetUpdateInput = z.infer<typeof VocabularySetUpdateInputSchema>;

export const GENERATED_SET_MAX_SIZE = 50;

export const VocabularySetGenerateInputSchema = z.object({
  name: SetNameSchema,
  size: z.number().int().min(1).max(GENERATED_SET_MAX_SIZE),
});

export type VocabularySetGenerateInput = z.infer<typeof VocabularySetGenerateInputSchema>;

export const VocabularySetItemsInputSchema = z.object({
  itemIds: ItemIdsSchema.min(1),
});

export const VocabularySetDeleteResponseSchema = z.object({
  /** Words removed with the set and the sets below it. */
  deletedWords: z.number().int().nonnegative(),
});

export const VocabularySetIdParamSchema = z.object({ id: z.string().uuid() });

export const VocabularySetItemParamSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
});
