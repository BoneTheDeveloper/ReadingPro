// Helpers over the set list the API returns: depth-first, parents before children.
import { SET_PATH_SEPARATOR, type VocabularySet } from "@/shared/vocabulary/set-schema";

type TreeSet = Pick<VocabularySet, "id" | "parentId" | "path">;

export function deckDepth(set: Pick<VocabularySet, "path">): number {
  return set.path.split(SET_PATH_SEPARATOR).length - 1;
}

/** Every set below `set`, not counting itself. */
export function descendantsOf<T extends TreeSet>(sets: T[], set: TreeSet): T[] {
  const prefix = `${set.path}${SET_PATH_SEPARATOR}`;
  return sets.filter((other) => other.path.startsWith(prefix));
}

/** The sets still shown when those in `collapsed` hide everything below them. */
export function visibleDecks<T extends TreeSet>(sets: T[], collapsed: ReadonlySet<string>): T[] {
  const hidden = new Set<string>();
  return sets.filter((set) => {
    const parent = set.parentId;
    if (!parent || (!collapsed.has(parent) && !hidden.has(parent))) return true;
    hidden.add(set.id);
    return false;
  });
}
