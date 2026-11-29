import { generateObject } from "ai";
import { withTransaction } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { log } from "@/server/lib/logger";
import { flattenDeckPath } from "@/shared/vocabulary/deck-name";
import { consumeQuota, getUserTier } from "@/server/modules/subscription";
import { lockUser } from "@/server/modules/user-settings";
import type {
  GeneratedDeckConfirmInput,
  GeneratedDeckPreview,
  VocabularySet,
  VocabularySetGenerateInput,
} from "@/shared/vocabulary/set-schema";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { applyGeneratedDetails } from "../items/vocabulary-item-repository";
import {
  countOwnedItems,
  findOrCreateSet,
  findSetForUser,
  listDueItemIdsInSet,
  listItemsInSets,
  listNewItemIdsInSet,
  moveItemsToSet,
} from "../sets/vocabulary-set-repository";
import { listVocabularySetsForUser } from "../sets/vocabulary-set-service";
import { buildDeckPrompt, deckOutputSchema, normalizeGroups, type SelectedWord } from "./deck-generator-prompts";

const MODEL = "openai/gpt-4o-mini";
const MIN_WORDS = 2;

async function requirePro(userId: string): Promise<void> {
  if ((await getUserTier(userId)) !== "PRO") {
    throw new AppError("plan.pro_required", "Generated sets require the Pro tier");
  }
}

/** Due words first, then new words, from the set's own words, up to `size`. */
async function selectWords(userId: string, setId: string, size: number): Promise<SelectedWord[]> {
  const due = await listDueItemIdsInSet(userId, setId, new Date(), size);
  const fresh = due.length < size ? await listNewItemIdsInSet(userId, setId, size - due.length) : [];
  const byId = new Map((await listItemsInSets(userId, [setId])).map((item) => [item.id, item]));
  return [...due, ...fresh].flatMap((id) => byId.get(id) ?? []);
}

/**
 * Proposes themed subsets and missing examples; saves nothing. One
 * `set_generate` unit is spent before the model is called, and kept if it fails.
 */
export async function previewGeneratedDeckForUser(
  userId: string,
  input: VocabularySetGenerateInput,
): Promise<GeneratedDeckPreview> {
  // Before anything else, so Free is told it is a Pro feature whatever it asked for.
  await requirePro(userId);
  if (input.sourceSetId && !(await findSetForUser(userId, input.sourceSetId))) {
    throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: input.sourceSetId });
  }
  const sourceId = input.sourceSetId ?? (await ensureDefaultSetForUser(userId));

  const words = await selectWords(userId, sourceId, input.size);
  if (words.length < MIN_WORDS) {
    throw new AppError("vocabulary_set.too_few_words", "Not enough due or new words to generate from", {
      found: words.length,
    });
  }
  await consumeQuota(userId, "set_generate");

  const { instructions, prompt } = buildDeckPrompt(words, input.parentName);
  let output;
  try {
    ({ object: output } = await generateObject({
      model: MODEL,
      schema: deckOutputSchema,
      abortSignal: AbortSignal.timeout(30_000 + 1_500 * input.size),
      instructions,
      prompt,
    }));
  } catch (error) {
    log.warn({ err: error }, "deck generation failed");
    throw new AppError("ai.generation_failed", "The model call failed or timed out");
  }

  return { parentName: input.parentName, groups: normalizeGroups(output, words) };
}

/**
 * Saves a previewed deck: finds or makes the set "Parent - Group" for each
 * group, moves the words and fills what was empty, all or nothing. Returns the
 * sets the words went into.
 */
export async function confirmGeneratedDeckForUser(
  userId: string,
  input: GeneratedDeckConfirmInput,
): Promise<VocabularySet[]> {
  await requirePro(userId);
  const itemIds = input.groups.flatMap((group) => group.items.map((item) => item.id));

  const setIds = await withTransaction(async (tx) => {
    // User row lock: sets cannot be deleted while words are filed.
    await lockUser(userId, tx);
    if ((await countOwnedItems(userId, itemIds, tx)) !== itemIds.length) {
      throw new AppError("vocabulary.not_found", "VocabularyItem not found", { itemIds });
    }

    const filled = new Set<string>();
    for (const group of input.groups) {
      const name = flattenDeckPath(`${input.parentName}::${group.name}`);
      const set = await findOrCreateSet(userId, name, tx);
      await moveItemsToSet(userId, group.items.map((item) => item.id), set.id, tx);
      for (const item of group.items) await applyGeneratedDetails(userId, item, tx);
      filled.add(set.id);
    }
    return filled;
  });

  return (await listVocabularySetsForUser(userId)).filter((set) => setIds.has(set.id));
}
