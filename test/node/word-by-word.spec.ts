import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
	ayahWordsUrl,
	createWordRepository,
	mushafPages,
	parseAyahWords,
	parseSegments,
	recitationFileUrl,
	recitedWordAt,
} from "../../src/lib/word-by-word";
import { coveredAyahs, extractTafsirBlocks, parseTafsir, stripMarkup } from "../../src/lib/tafsir";
import { recitationUrl } from "../../src/lib/audio";
import { mushafFontUrls } from "../../src/lib/mushaf-font";

// A real Quran.com response for 1:2, saved as it was sent.
const fixture = fileURLToPath(new URL("./fixtures/words-1-2.json", import.meta.url));
const readFixture = async () => JSON.parse(await readFile(fixture, "utf8")) as unknown;

describe("word by word", () => {
	it("reads an ayah's words and leaves out the ayah-number glyph", async () => {
		const words = parseAyahWords(await readFixture(), { chapter: 1, verse: 2 });
		expect(words.words.map(word => word.position)).toEqual([1, 2, 3, 4]);
		expect(words.words[0]).toMatchObject({ position: 1, arabic: "ٱلْحَمْدُ", page: 1, meaning: "All praises and thanks" });
		expect(words.words[0].glyph).toBe("\uFC46");
		expect(words.words[0]).not.toHaveProperty("transliteration");
		expect(mushafPages(words)).toEqual([1]);
		expect(words.timings).toEqual([
			{ position: 1, start: 0.08, end: 0.96 },
			{ position: 2, start: 0.97, end: 1.8 },
			{ position: 3, start: 1.81, end: 2.46 },
			{ position: 4, start: 2.47, end: 5.14 },
		]);
	});

	it("refuses a response for another ayah", async () => {
		const body = await readFixture();
		expect(() => parseAyahWords(body, { chapter: 1, verse: 3 })).toThrow(/another ayah/);
	});

	it("reads both segment shapes and skips broken ones", () => {
		expect(parseSegments([[0, 2, 100, 400], [1, 50], [3, 500, 900], [2, 3, 900, 800], "x"])).toEqual([
			{ position: 2, start: 0.1, end: 0.4 },
			{ position: 3, start: 0.5, end: 0.9 },
		]);
		expect(parseSegments(undefined)).toEqual([]);
	});

	it("finds the word being recited and holds it through pauses", () => {
		const timings = parseSegments([[0, 1, 100, 500], [1, 2, 600, 900]]);
		expect(recitedWordAt(timings, 0.05)).toBeNull();
		expect(recitedWordAt(timings, 0.2)).toBe(1);
		expect(recitedWordAt(timings, 0.55)).toBe(1);
		expect(recitedWordAt(timings, 3)).toBe(2);
	});

	it("plays the recitation the timings were measured on", () => {
		expect(recitationFileUrl({ chapter: 2, verse: 255 })).toBe("https://verses.quran.com/Alafasy/mp3/002255.mp3");
		expect(recitationUrl({ chapter: 114, verse: 6 })).toBe("https://verses.quran.com/Alafasy/mp3/114006.mp3");
		expect(ayahWordsUrl({ chapter: 1, verse: 2 })).toContain("/verses/by_key/1:2?");
		expect(ayahWordsUrl({ chapter: 1, verse: 2 })).toContain("audio=7");
	});

	it("asks for the Mushaf glyphs and loads each page's font from Quran.com", () => {
		expect(ayahWordsUrl({ chapter: 1, verse: 2 })).toContain("word_fields=text_uthmani%2Ccode_v2%2Cv2_page");
		expect(mushafFontUrls(42)[0]).toBe("https://quran.com/fonts/quran/hafs/v2/woff2/p42.woff2");
	});

	it("leaves out a page number outside the Mushaf", () => {
		const body = { verse: { verse_key: "1:1", words: [{ char_type_name: "word", position: 1, text_uthmani: "x", code_v2: "\uFB51", v2_page: 999 }] } };
		const words = parseAyahWords(body, { chapter: 1, verse: 1 });
		expect(words.words[0].page).toBeNull();
		expect(mushafPages(words)).toEqual([]);
	});

	it("asks once per ayah and tries again after a failure", async () => {
		const body = await readFixture();
		let calls = 0;
		let fail = true;
		const repository = createWordRepository(async () => {
			calls++;
			if (fail) return new Response("", { status: 503 });
			return Response.json(body);
		});
		await expect(repository.load({ chapter: 1, verse: 2 })).rejects.toThrow(/503/);
		fail = false;
		const first = await repository.load({ chapter: 1, verse: 2 });
		const second = await repository.load({ chapter: 1, verse: 2 });
		expect(second).toBe(first);
		expect(calls).toBe(2);
	});
});

describe("tafsir", () => {
	it("keeps headings and paragraphs as plain text", () => {
		const html = "<h2>The Virtue</h2><p>Allah said<sup foot_note=\"1\">1</sup>, &quot;<b>Be</b>&quot; &amp; it is.</p><p> </p><script>x</script>";
		expect(extractTafsirBlocks(html)).toEqual([
			{ type: "heading", text: "The Virtue" },
			{ type: "paragraph", text: "Allah said, \"Be\" & it is." },
		]);
	});

	it("falls back to the whole text when there are no blocks", () => {
		expect(extractTafsirBlocks("Plain <i>words</i>&#39;s")).toEqual([{ type: "paragraph", text: "Plain words's" }]);
		expect(extractTafsirBlocks("  ")).toEqual([]);
		expect(stripMarkup("a&unknown;b")).toBe("a&unknown;b");
	});

	it("says which ayahs a shared commentary covers", () => {
		const tafsir = parseTafsir({ tafsir: { verses: { "2:8": { id: 8 }, "2:9": { id: 9 } }, text: "<p>Text</p>" } });
		expect(tafsir).toEqual({ verses: ["2:8", "2:9"], blocks: [{ type: "paragraph", text: "Text" }] });
		expect(coveredAyahs(tafsir.verses)).toBe("2:8–9");
		expect(coveredAyahs(["2:255"])).toBeNull();
	});
});
