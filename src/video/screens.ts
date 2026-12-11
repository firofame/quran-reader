/** The most Arabic words shown at once. */
const MAX_WORDS = 10;

/** Splits words into screens of nearly equal size, none above the most that fit. */
export function wordScreens<T>(words: readonly T[]): T[][] {
	const count = Math.ceil(words.length / MAX_WORDS);
	return Array.from({ length: count }, (_, index) =>
		words.slice(Math.round(index * words.length / count), Math.round((index + 1) * words.length / count)));
}

/** The paragraph to show at `progress` (0–1) through the recitation; each is held in proportion to its length. */
export function paragraphAt(paragraphs: readonly string[], progress: number): string {
	let remaining = progress * paragraphs.reduce((total, paragraph) => total + paragraph.length, 0);
	for (const paragraph of paragraphs) {
		if (remaining < paragraph.length) return paragraph;
		remaining -= paragraph.length;
	}
	return paragraphs[paragraphs.length - 1];
}
