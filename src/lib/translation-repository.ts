import { TRANSLATION_FILE, parseTranslation } from "./reader";
import type { Chapter, Verse } from "./reader";

/**
 * Loads the translation once, shared by every caller. A failed load is
 * forgotten, so the next call tries again.
 */
export function createTranslationLoader(chapters: readonly Chapter[], fetchFile: (file: string) => Promise<Response> = file => globalThis.fetch(file)) {
	let request: Promise<Verse[][]> | null = null;
	return function loadTranslation(): Promise<Verse[][]> {
		if (request) return request;
		const current = (async () => {
			const response = await fetchFile(TRANSLATION_FILE);
			if (!response.ok) throw new Error(`Translation request failed (${response.status}).`);
			return parseTranslation(await response.text(), chapters);
		})();
		request = current;
		current.catch(() => { if (request === current) request = null; });
		return current;
	};
}
