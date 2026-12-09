import { TRANSLATION_FILE, parseTranslation } from "./reader";
import type { Chapter, Verse } from "./reader";
import { cached } from "./util";

/** Loads the translation once, shared by every caller; a failed load is tried again on the next call. */
export function createTranslationLoader(chapters: readonly Chapter[], fetchFile: (file: string) => Promise<Response> = file => globalThis.fetch(file)) {
	const load = cached(async (file: string): Promise<Verse[][]> => {
		const response = await fetchFile(file);
		if (!response.ok) throw new Error(`Translation request failed (${response.status}).`);
		return parseTranslation(await response.text(), chapters);
	});
	return () => load(TRANSLATION_FILE);
}
