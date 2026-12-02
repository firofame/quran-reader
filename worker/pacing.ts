/** What reads the translation, and how. Kept free of Worker types so it can be tested in Node. */

/** Inworld TTS-2, the highest-quality Inworld model. */
export const READER_MODEL_ID = "inworld-tts-2";
/** The built-in voice that reads the translation: Winston, a warm, mature British storyteller. */
export const READER_VOICE_ID = "Winston";
/** Slower than normal, so each phrase has time to be taken in. Inworld advises at least 0.8. */
export const READER_SPEAKING_RATE = 0.8;

/**
 * Turns the translation into the text the voice reads.
 *
 * Inworld TTS-2 takes anything in square brackets as an instruction on how to
 * speak, and leaves it unspoken. Hilali & Khan puts many of its glosses in
 * square brackets, so they are read as parentheses instead. The text keeps its
 * length and its words, so word N of the reading is word N on screen.
 */
export function spokenText(text: string): string {
	return text.replace(/\[/g, "(").replace(/\]/g, ")");
}

/** When each piece of the text is spoken, as Inworld returns it with `timestampType: "WORD"`. */
export interface WordAlignment {
	words: string[];
	wordStartTimeSeconds: number[];
	wordEndTimeSeconds: number[];
}

/**
 * When each word is spoken, as [start, end] seconds from the start of the reading.
 *
 * Inworld's pieces cover the whole text, spaces and punctuation included, and
 * may hold a space and a bracket together. A word is a run of characters
 * between spaces, which is how the reader splits the ayah too.
 */
export function wordTimings(alignment: WordAlignment): [number, number][] {
	const words: [number, number][] = [];
	let inWord = false;
	alignment.words.forEach((piece, index) => {
		const start = alignment.wordStartTimeSeconds[index] ?? 0;
		const end = alignment.wordEndTimeSeconds[index] ?? start;
		for (const character of piece) {
			if (/\s/.test(character)) {
				inWord = false;
				continue;
			}
			if (!inWord) words.push([start, end]);
			else words[words.length - 1][1] = end;
			inWord = true;
		}
	});
	return words.map(([start, end]) => [Math.round(start * 1000) / 1000, Math.round(end * 1000) / 1000]);
}
