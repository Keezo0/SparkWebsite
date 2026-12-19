/** Теги из поля «через запятую»: «Фэнтези, лес , ,лес» → ["фэнтези", "лес"] (FR-LOT-01, FR-PROF-02). */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(",")) {
    const tag = raw.trim().toLowerCase();
    if (tag) seen.add(tag);
  }
  return [...seen];
}
