import { QURAN_API_BASE } from "./word-by-word";
import type { Position } from "./reader";

/** Ibn Kathir (Abridged), in English, on Quran.com. */
export const TAFSIR_ID = 169;
export const TAFSIR_NAME = "Ibn Kathir (Abridged)";

export interface TafsirBlock {
	type: "heading" | "paragraph";
	text: string;
}

export interface Tafsir {
	/** The ayahs this commentary covers, such as ["2:8", "2:9"]. */
	verses: string[];
	blocks: TafsirBlock[];
}

export function tafsirUrl(position: Position): string {
	return `${QURAN_API_BASE}/tafsirs/${TAFSIR_ID}/by_ayah/${position.chapter}:${position.verse}`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

function decodeEntities(value: string): string {
	return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
		if (name[0] === "#") {
			const code = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
			return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
		}
		return ENTITIES[name.toLowerCase()] ?? entity;
	});
}

/** Removes footnote markers and any other tags, leaving plain text. */
export function stripMarkup(raw: string): string {
	return decodeEntities(
		raw
			.replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, "")
			.replace(/<[^>]+>/g, ""),
	)
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Turns the API's HTML into headings and paragraphs of plain text, so no
 * outside HTML reaches the page.
 */
export function extractTafsirBlocks(html: string): TafsirBlock[] {
	if (!html.trim()) return [];
	const blocks: TafsirBlock[] = [];
	const pattern = /<(h[1-6]|p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
	for (const match of html.matchAll(pattern)) {
		const content = stripMarkup(match[2]);
		if (content) blocks.push({ type: match[1][0].toLowerCase() === "h" ? "heading" : "paragraph", text: content });
	}
	if (blocks.length === 0) {
		const fallback = stripMarkup(html);
		if (fallback) blocks.push({ type: "paragraph", text: fallback });
	}
	return blocks;
}

export function parseTafsir(body: unknown): Tafsir {
	const tafsir = body && typeof body === "object" ? (body as { tafsir?: unknown }).tafsir : null;
	if (!tafsir || typeof tafsir !== "object") throw new Error("The tafsir response is empty.");
	const { text, verses } = tafsir as { text?: unknown; verses?: unknown };
	const keys = verses && typeof verses === "object" ? Object.keys(verses) : [];
	return {
		verses: keys.filter(key => /^\d+:\d+$/.test(key)),
		blocks: typeof text === "string" ? extractTafsirBlocks(text) : [],
	};
}

/** "2:8–9" for a commentary on several ayahs of one chapter. */
export function coveredAyahs(verses: readonly string[]): string | null {
	if (verses.length < 2) return null;
	const first = verses[0];
	const last = verses[verses.length - 1];
	const [firstChapter] = first.split(":");
	const [lastChapter, lastVerse] = last.split(":");
	return firstChapter === lastChapter ? `${first}–${lastVerse}` : `${first}–${last}`;
}

export function createTafsirRepository(fetchTafsir: (url: string) => Promise<Response> = url => globalThis.fetch(url)) {
	const cache = new Map<string, Promise<Tafsir>>();
	return {
		load(position: Position): Promise<Tafsir> {
			const key = `${position.chapter}:${position.verse}`;
			const cached = cache.get(key);
			if (cached) return cached;
			const request = (async () => {
				const response = await fetchTafsir(tafsirUrl(position));
				if (!response.ok) throw new Error(`Tafsir request failed (${response.status}).`);
				return parseTafsir(await response.json());
			})();
			cache.set(key, request);
			request.catch(() => cache.delete(key));
			return request;
		},
	};
}
