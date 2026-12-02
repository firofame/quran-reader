import { describe, expect, it } from "vitest";
import { wordAt, wordIndexes, wordPieces } from "../../src/lib/words";

describe("following the translation reading", () => {
	it("numbers the words between spaces", () => {
		expect(Array.from(wordIndexes("In  the Name"))).toEqual([0, 0, -1, -1, 1, 1, 1, -1, 2, 2, 2, 2]);
	});

	it("keeps one number for a word cut in two by a gloss", () => {
		const text = "Mim.[These letters]";
		const indexes = wordIndexes(text);
		expect(wordPieces("Mim.", 0, indexes)).toEqual([{ text: "Mim.", word: 0 }]);
		expect(wordPieces("[These letters]", 4, indexes)).toEqual([
			{ text: "[These", word: 0 },
			{ text: " ", word: -1 },
			{ text: "letters]", word: 1 },
		]);
	});

	it("finds the word being spoken and holds it through pauses", () => {
		const words: [number, number][] = [[0, 0.2], [0.3, 0.5], [0.9, 1.2]];
		expect(wordAt(words, -0.1)).toBeNull();
		expect(wordAt(words, 0.1)).toBe(0);
		expect(wordAt(words, 0.7)).toBe(1);
		expect(wordAt(words, 5)).toBe(2);
	});
});
