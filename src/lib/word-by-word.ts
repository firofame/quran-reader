import { wordAt } from "./words";
import type { Position } from "./reader";

/** Quran.com's public content API. */
export const QURAN_API_BASE = "https://api.quran.com/api/v4";

/**
 * Mishary Rashid Alafasy on Quran.com. The word timings are made for this
 * recitation, so the reader plays the same files.
 */
export const WORD_TIMING_RECITATION_ID = 7;

/** One Arabic word of an ayah, with its English meaning. */
export interface QuranWord {
	/** The word's 1-based position in the ayah, as the recitation timings count it. */
	position: number;
	/** The word in Uthmani Unicode, read by screen readers and shown until the Mushaf font loads. */
	arabic: string;
	/** The word's glyph in its King Fahad Complex V2 page font, as Quran.com sets it. */
	glyph: string;
	/** The Mushaf page whose font draws `glyph`, or null when the API gave none. */
	page: number | null;
	meaning: string;
}

/** When one word is recited, in seconds into the ayah's recitation. */
export interface WordTiming {
	position: number;
	start: number;
	end: number;
}

export interface AyahWords {
	chapter: number;
	verse: number;
	words: QuranWord[];
	/** Sorted by start time. Empty when the recitation has no timings. */
	timings: WordTiming[];
}

/** The API request for an ayah's words and its recitation timings. */
export function ayahWordsUrl(position: Position): string {
	const params = new URLSearchParams({
		words: "true",
		word_fields: "text_uthmani,code_v2,v2_page",
		word_translation_language: "en",
		audio: String(WORD_TIMING_RECITATION_ID),
	});
	return `${QURAN_API_BASE}/verses/by_key/${position.chapter}:${position.verse}?${params}`;
}

/** The recitation file the word timings were measured on. */
export function recitationFileUrl(position: Position): string {
	const pad = (value: number) => String(value).padStart(3, "0");
	return `https://verses.quran.com/Alafasy/mp3/${pad(position.chapter)}${pad(position.verse)}.mp3`;
}

function text(value: unknown): string {
	return typeof value === "string" ? value.trim() : "";
}

function nested(value: unknown): string {
	return value && typeof value === "object" ? text((value as { text?: unknown }).text) : "";
}

/**
 * Reads the API's segments. Per-ayah audio sends `[index, position, startMs,
 * endMs]`; chapter audio sends `[position, startMs, endMs]`. Broken entries
 * are skipped rather than failing the whole ayah.
 */
export function parseSegments(segments: unknown): WordTiming[] {
	if (!Array.isArray(segments)) return [];
	const timings: WordTiming[] = [];
	for (const segment of segments) {
		if (!Array.isArray(segment) || segment.length < 3) continue;
		const [position, start, end] = segment.length >= 4 ? segment.slice(1, 4) : segment;
		if (![position, start, end].every(Number.isFinite) || position < 1 || end < start) continue;
		timings.push({ position, start: start / 1000, end: end / 1000 });
	}
	return timings.sort((a, b) => a.start - b.start);
}

/** Validates the API response for one ayah. */
export function parseAyahWords(body: unknown, position: Position): AyahWords {
	const verse = body && typeof body === "object" ? (body as { verse?: unknown }).verse : null;
	if (!verse || typeof verse !== "object") throw new Error("The word-by-word response has no ayah.");
	const { verse_key: key, words, audio } = verse as { verse_key?: unknown; words?: unknown; audio?: unknown };
	if (key !== `${position.chapter}:${position.verse}`) throw new Error("The word-by-word response is for another ayah.");
	if (!Array.isArray(words)) throw new Error("The word-by-word response has no words.");
	const parsed: QuranWord[] = [];
	for (const word of words) {
		if (!word || typeof word !== "object") continue;
		const { char_type_name: type, position: wordPosition, text_uthmani: arabic, code_v2: glyph, v2_page: page, translation } = word as Record<string, unknown>;
		// The API ends each ayah with its number as an "end" glyph; the reader shows its own.
		if (type !== "word" || typeof wordPosition !== "number") continue;
		parsed.push({
			position: wordPosition,
			arabic: text(arabic),
			glyph: text(glyph),
			page: typeof page === "number" && Number.isInteger(page) && page >= 1 && page <= 604 ? page : null,
			meaning: nested(translation),
		});
	}
	if (parsed.length === 0) throw new Error("The word-by-word response has no words.");
	const segments = audio && typeof audio === "object" ? (audio as { segments?: unknown }).segments : null;
	return { chapter: position.chapter, verse: position.verse, words: parsed, timings: parseSegments(segments) };
}

/** The Mushaf pages whose fonts an ayah's words need. */
export function mushafPages(words: AyahWords): number[] {
	const pages = new Set<number>();
	for (const word of words.words) {
		if (word.page !== null && word.glyph) pages.add(word.page);
	}
	return [...pages].sort((a, b) => a - b);
}

/**
 * The word being recited at `seconds`: the last word that has started, so the
 * highlight holds through the pauses between words.
 */
export function recitedWordAt(timings: readonly WordTiming[], seconds: number): number | null {
	const index = wordAt(timings.map(timing => [timing.start, timing.end] as const), seconds);
	return index === null ? null : timings[index].position;
}

export type WordsFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Loads and keeps each ayah's words for as long as the page is open. */
export function createWordRepository(fetchWords: WordsFetch = (url, init) => globalThis.fetch(url, init)) {
	const cache = new Map<string, Promise<AyahWords>>();

	function load(position: Position): Promise<AyahWords> {
		const key = `${position.chapter}:${position.verse}`;
		const cached = cache.get(key);
		if (cached) return cached;
		const request = (async () => {
			const response = await fetchWords(ayahWordsUrl(position));
			if (!response.ok) throw new Error(`Word-by-word request failed (${response.status}).`);
			return parseAyahWords(await response.json(), position);
		})();
		cache.set(key, request);
		// A failed request is forgotten, so the next visit tries again.
		request.catch(() => cache.delete(key));
		return request;
	}

	return { load };
}
