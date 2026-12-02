import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { READER_MODEL_ID, READER_SPEAKING_RATE, spokenText, wordTimings } from "../../worker/pacing.ts";
import type { WordAlignment } from "../../worker/pacing.ts";
import { translationSpeechUrl } from "../../src/lib/audio";
import { wordIndexes } from "../../src/lib/words";

// Inworld's word timings for 2:2, saved as it sent them (audio left out).
const fixture = fileURLToPath(new URL("./fixtures/inworld-2-2.json", import.meta.url));
const AYAH_2_2 = "This is the Book (the Quran), whereof there is no doubt, a guidance to those who are Al-Muttaqun [the pious and righteous persons who fear Allah much (abstain from all kinds of sins and evil deeds which He has forbidden) and love Allah much (perform all kinds of good deeds which He has ordained)].";

describe("translation reading", () => {
	it("uses Inworld TTS-2, slowed within Inworld's advised range, and asks the Worker by ayah", () => {
		expect(READER_MODEL_ID).toBe("inworld-tts-2");
		expect(READER_SPEAKING_RATE).toBeGreaterThanOrEqual(0.8);
		expect(READER_SPEAKING_RATE).toBeLessThan(1);
		expect(translationSpeechUrl({ chapter: 2, verse: 255 })).toBe("/api/speech/2/255");
	});

	it("reads square-bracket glosses, which Inworld would otherwise take as instructions", () => {
		const spoken = spokenText(AYAH_2_2);
		expect(spoken).not.toMatch(/[[\]]/);
		expect(spoken).toContain("Al-Muttaqun (the pious");
		expect(spoken.length).toBe(AYAH_2_2.length);
		expect(spoken.split(/\s+/).length).toBe(AYAH_2_2.split(/\s+/).length);
	});

	it("turns Inworld's word timings into one time for every word on screen", async () => {
		const { timestampInfo } = JSON.parse(await readFile(fixture, "utf8")) as { timestampInfo: { wordAlignment: WordAlignment } };
		const alignment = timestampInfo.wordAlignment;
		// Inworld's pieces cover the text exactly, spaces and punctuation included.
		expect(alignment.words.join("")).toBe(spokenText(AYAH_2_2));
		const words = wordTimings(alignment);
		expect(words).toHaveLength(Math.max(...wordIndexes(AYAH_2_2)) + 1);
		for (const [index, [start, end]] of words.entries()) {
			expect(end, `word ${index}`).toBeGreaterThanOrEqual(start);
			if (index) expect(start, `word ${index}`).toBeGreaterThanOrEqual(words[index - 1][0]);
		}
		// The bracketed gloss is spoken, not skipped.
		const gloss = AYAH_2_2.split(/\s+/).indexOf("[the");
		expect(words[gloss][1]).toBeGreaterThan(words[gloss][0]);
	});

	it("keeps a space and a bracket that arrive together apart", () => {
		expect(wordTimings({
			words: ["Book", " (", "the", "), ", "it"],
			wordStartTimeSeconds: [0, 0.5, 0.6, 0.9, 1.1],
			wordEndTimeSeconds: [0.5, 0.6, 0.9, 1.1, 1.3],
		})).toEqual([[0, 0.5], [0.5, 1.1], [1.1, 1.3]]);
	});
});
