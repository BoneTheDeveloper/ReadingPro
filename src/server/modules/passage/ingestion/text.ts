export function titleFromContent(content: string): string {
  const opening = content.trim().slice(0, 50);
  const lastSpace = opening.lastIndexOf(" ");
  return (lastSpace > 20 ? opening.slice(0, lastSpace) : opening).trim();
}

/**
 * Splits the "TITLE: ..." line a model was asked to write above a passage from
 * the passage. Without that line everything is passage and the title is null.
 */
export function splitTitle(output: string): { title: string | null; content: string } {
  const text = output.trim();
  const match = /^[*#\s]*title\s*:\s*(.+?)[*\s]*(?:\n|$)/i.exec(text);
  if (!match) return { title: null, content: text };
  return { title: match[1]!.trim(), content: text.slice(match[0].length).trim() };
}
