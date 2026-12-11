import { describe, expect, it } from "vitest";
import { paragraphAt, wordScreens } from "../../src/video/screens";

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
});
