/**
 * Loads the King Fahad Complex V2 Mushaf fonts, the default Uthmani style on
 * Quran.com. Each of the 604 Mushaf pages has its own font, which draws that
 * page's words as single glyphs.
 */

const FONT_HOSTS = ["https://quran.com", "https://verses.quran.foundation"];

const loaded = new Map<number, Promise<boolean>>();
const ready = new Set<number>();

export function mushafFontFamily(page: number): string {
	return `quran-v2-p${page}`;
}

export function mushafFontUrls(page: number): string[] {
	return FONT_HOSTS.map(host => `${host}/fonts/quran/hafs/v2/woff2/p${page}.woff2`);
}

/** Resolves true once the page's font is ready, or false if no host could serve it. */
export function loadMushafFont(page: number): Promise<boolean> {
	const cached = loaded.get(page);
	if (cached) return cached;
	const request = (async () => {
		if (typeof FontFace === "undefined" || typeof document === "undefined") return false;
		for (const url of mushafFontUrls(page)) {
			try {
				const face = await new FontFace(mushafFontFamily(page), `url(${url}) format("woff2")`, { display: "block" }).load();
				document.fonts.add(face);
				ready.add(page);
				return true;
			} catch {
				// Try the next host.
			}
		}
		return false;
	})();
	loaded.set(page, request);
	// A page that failed is tried again on the next visit.
	void request.then(ok => { if (!ok) loaded.delete(page); });
	return request;
}

/** Whether every one of these pages' fonts has already loaded. */
export function mushafFontsReady(pages: readonly number[]): boolean {
	return pages.every(page => ready.has(page));
}

export async function loadMushafFonts(pages: readonly number[]): Promise<boolean> {
	const results = await Promise.all(pages.map(loadMushafFont));
	return results.every(Boolean);
}
