/**
 * A comment as Reddit's rich text: each line of the player's text a paragraph of its own, then
 * the photo of their truck. This is the document Devvit's RichTextBuilder makes, written out so
 * it can be tested without the Reddit runtime.
 */
export function commentRichtext(text: string, mediaUrl: string): { document: object[] } {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    document: [
      ...lines.map((t) => ({ e: 'par', c: [{ e: 'text', t }] })),
      { e: 'img', mediaUrl, c: 'The truck at the start and at the depot.' },
    ],
  };
}
