// The set the user last saved a word into, remembered in this browser.
const KEY = "readingpro:last-deck";

// Storage can be unavailable (private mode, blocked): the default set is used then.
export function readLastDeck(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writeLastDeck(setId: string): void {
  try {
    localStorage.setItem(KEY, setId);
  } catch {
    // Not remembering the set is harmless.
  }
}
