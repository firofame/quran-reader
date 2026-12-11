import { describe, expect, it } from "vitest";
import { paragraphAt, paragraphSpan, screenStarts, videoCaption, videoSeconds, wordScreens } from "../../src/video/screens";

describe("ayah video", () => {
	it("splits words into balanced screens, in order", () => {
		const words = Array.from({ length: 21 }, (_, index) => index);
		const screens = wordScreens(words);
		expect(screens.map(screen => screen.length)).toEqual([7, 7, 7]);
		expect(screens.flat()).toEqual(words);
		expect(wordScreens([1])).toEqual([[1]]);
	});

	it("holds each paragraph in proportion to its length and ends on the last", () => {
		const paragraphs = ["a".repeat(300), "b".repeat(100)];
		expect(paragraphAt(paragraphs, 0)).toBe(paragraphs[0]);
		expect(paragraphAt(paragraphs, 0.74)).toBe(paragraphs[0]);
		expect(paragraphAt(paragraphs, 0.76)).toBe(paragraphs[1]);
		expect(paragraphAt(paragraphs, 1.2)).toBe(paragraphs[1]);
	});

	it("adds a pause after the recitation but never runs shorter than a Reel may", () => {
		expect(videoSeconds(10)).toBeCloseTo(10.6);
		expect(videoSeconds(1.5)).toBe(4);
	});

	it("writes a caption with the reference, the translation and the credits", () => {
		const caption = videoCaption({ chapter: 1, verse: 1, name: "Al-Fatihah", meaning: "The Opening", translation: "In the Name of Allah " });
		expect(caption).toBe("Al-Fatihah (The Opening) 1:1\n\nIn the Name of Allah\n\nRecitation: Mishary Alafasy · Translation: Hilali & Khan\n\n#Quran #Islam");
	});

	it("cuts a translation too long for Instagram at a word", () => {
		const caption = videoCaption({ chapter: 2, verse: 282, name: "Al-Baqarah", meaning: "The Cow", translation: "word ".repeat(1000) });
		expect(caption.length).toBeLessThanOrEqual(2200);
		expect(caption).toContain("word word…\n\nRecitation");
	});

	it("gives each paragraph's span of the recitation", () => {
		const paragraphs = ["a".repeat(300), "b".repeat(100)];
		expect(paragraphSpan(paragraphs, 0.5)).toEqual({ index: 0, start: 0, end: 0.75 });
		expect(paragraphSpan(paragraphs, 0.9)).toEqual({ index: 1, start: 0.75, end: 1 });
		expect(paragraphSpan(paragraphs, 1)).toEqual({ index: 1, start: 0.75, end: 1 });
	});

	it("starts each later screen as its first word is recited", () => {
		const screens = [[{ position: 1 }, { position: 2 }], [{ position: 3 }, { position: 4 }], [{ position: 5 }]];
		const timings = [1, 2, 3, 4].map(position => ({ position, start: position * 0.5 }));
		expect(screenStarts(screens, timings)).toEqual([0, 1.5, Infinity]);
	});
});
