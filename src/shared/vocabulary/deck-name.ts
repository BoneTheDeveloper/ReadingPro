import { SET_NAME_MAX, SET_PATH_SEPARATOR } from "./set-schema";

/** Decks are one level, so "IELTS :: Unit 1" becomes the name "IELTS - Unit 1". */
export function flattenDeckPath(path: string): string {
  return path
    .split(SET_PATH_SEPARATOR)
    .map((part) => part.trim().replace(/^:+|:+$/g, "").trim())
    .filter(Boolean)
    .join(" - ")
    .slice(0, SET_NAME_MAX)
    .replace(/[\s:]+$/, "");
}
