import { useEffect, useState } from "react";
import type { RefObject } from "react";
import { recitedWordAt } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";
import type { VerseAudioStatus } from "./use-verse-audio";

/**
 * Follows the Arabic recitation word by word, reading the audio's position
 * every frame while it plays. Returns the position of the word being recited,
 * or null.
 */
export function useRecitedWord(audioRef: RefObject<HTMLAudioElement | null>, status: VerseAudioStatus | null, words: AyahWords | null): number | null {
	const [recited, setRecited] = useState<number | null>(null);
	const matches = status?.source === "recitation"
		&& !!words
		&& words.timings.length > 0
		&& status.position.chapter === words.chapter
		&& status.position.verse === words.verse;
	const playing = matches && status?.state === "playing";
	const timings = matches ? words.timings : null;

	useEffect(() => {
		const audio = audioRef.current;
		if (!audio || !timings) return;
		let frame = 0;
		const update = () => setRecited(recitedWordAt(timings, audio.currentTime));
		update();
		if (!playing) return;
		const tick = () => {
			update();
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [audioRef, timings, playing]);

	return timings ? recited : null;
}
