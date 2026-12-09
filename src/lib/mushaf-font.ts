/**
 * Loads the King Fahad Complex V2 Mushaf fonts, the default Uthmani style on
 * Quran.com. Each of the 604 Mushaf pages has its own font, which draws that
 * page's words as single glyphs.
 */

import { cached } from "./util";

const FONT_HOSTS = ["https://quran.com", "https://verses.quran.foundation"];

const ready = new Set<number>();

export function mushafFontFamily(page: number): string {
	return `quran-v2-p${page}`;
}

export function mushafFontUrls(page: number): string[] {
	return FONT_HOSTS.map(host => `${host}/fonts/quran/hafs/v2/woff2/p${page}.woff2`);
}

/** Loads the page's font from the first host that can serve it; a page that failed is tried again on the next call. */
const loadMushafFont = cached(async (page: number): Promise<void> => {
	if (typeof FontFace === "undefined" || typeof document === "undefined") throw new Error("Fonts cannot be loaded here.");
	for (const url of mushafFontUrls(page)) {
		try {
			document.fonts.add(await new FontFace(mushafFontFamily(page), `url(${url}) format("woff2")`, { display: "block" }).load());
			ready.add(page);
			return;
		} catch {
			// Try the next host.
		}
	}
	throw new Error(`No host could serve the font for page ${page}.`);
});

/** Whether every one of these pages' fonts has already loaded. */
export function mushafFontsReady(pages: readonly number[]): boolean {
	return pages.every(page => ready.has(page));
}

/** Resolves true once every page's font is ready, or false if any could not be served. */
export function loadMushafFonts(pages: readonly number[]): Promise<boolean> {
	return Promise.all(pages.map(page => loadMushafFont(page))).then(() => true, () => false);
}
