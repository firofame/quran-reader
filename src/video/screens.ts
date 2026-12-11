/** The most Arabic words shown at once. */
const MAX_WORDS = 8;
/** A pause after the recitation, in seconds. */
const PAUSE = 0.6;
/** Instagram will not post a Reel shorter than 3 seconds; a little more leaves room for a trim. */
const MIN_SECONDS = 4;
/** The longest Reel Instagram posts, in seconds. */
export const REEL_MAX_SECONDS = 180;
/** Instagram's caption limit, in characters. */
const CAPTION_MAX = 2200;

/** Splits words into screens of nearly equal size, none above the most that fit. */
export function wordScreens<T>(words: readonly T[]): T[][] {
	const count = Math.ceil(words.length / MAX_WORDS);
	return Array.from({ length: count }, (_, index) =>
		words.slice(Math.round(index * words.length / count), Math.round((index + 1) * words.length / count)));
}

export interface ParagraphSpan {
	index: number;
	/** Where the paragraph starts and ends, as fractions (0–1) of the recitation. */
	start: number;
	end: number;
}

/** The paragraph to show at `progress` (0–1) through the recitation; each is held in proportion to its length. */
export function paragraphSpan(paragraphs: readonly string[], progress: number): ParagraphSpan {
	const total = paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
	let start = 0;
	for (const [index, paragraph] of paragraphs.entries()) {
		const end = start + paragraph.length / total;
		if (progress < end || index === paragraphs.length - 1) return { index, start, end };
		start = end;
	}
	return { index: 0, start: 0, end: 1 };
}

/** The paragraph to show at `progress` (0–1) through the recitation. */
export function paragraphAt(paragraphs: readonly string[], progress: number): string {
	return paragraphs[paragraphSpan(paragraphs, progress).index];
}

/** When each screen begins: the first starts at once, each later one as its first word is recited. */
export function screenStarts(screens: readonly (readonly { position: number }[])[], timings: readonly { position: number; start: number }[]): number[] {
	return screens.map((words, index) => {
		if (index === 0) return 0;
		const starts = timings.filter(timing => words.some(word => word.position === timing.position)).map(timing => timing.start);
		return starts.length ? Math.min(...starts) : Infinity;
	});
}

/** How long the video runs: the recitation, a pause, and never shorter than a Reel may be. */
export function videoSeconds(recitationSeconds: number): number {
	return Math.max(MIN_SECONDS, recitationSeconds + PAUSE);
}

interface CaptionOptions {
	chapter: number;
	verse: number;
	name: string;
	meaning: string;
	translation: string;
}

/** A caption to paste under the video; a translation too long for Instagram is cut at a word and marked. */
export function videoCaption({ chapter, verse, name, meaning, translation }: CaptionOptions): string {
	const heading = `${name} (${meaning}) ${chapter}:${verse}`;
	const footer = "Recitation: Mishary Alafasy · Translation: Hilali & Khan\n\n#Quran #Islam";
	const room = CAPTION_MAX - heading.length - footer.length - 4;
	let text = translation.trim();
	if (text.length > room) {
		const cut = text.slice(0, room - 1);
		text = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 0)).trimEnd() || cut}…`;
	}
	return `${heading}\n\n${text}\n\n${footer}`;
}
