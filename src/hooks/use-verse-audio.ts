import { useCallback, useEffect, useRef, useState } from "react";
import { translationErrorMessage, translationSpeechUrl } from "../lib/audio";
import { recitationUrl } from "../lib/word-by-word";
import type { Position } from "../lib/reader";

export type VerseAudioState = "loading" | "playing" | "paused";
/** The Arabic recitation, or the English translation read aloud. */
export type VerseAudioSource = "recitation" | "translation";

export interface VerseAudioStatus {
	position: Position;
	source: VerseAudioSource;
	state: VerseAudioState;
}

function sameAudio(status: VerseAudioStatus | null, position: Position, source: VerseAudioSource): status is VerseAudioStatus {
	return !!status && status.source === source && status.position.chapter === position.chapter && status.position.verse === position.verse;
}

type RecitationLabel = "play" | "pause" | "loading";

/**
 * How loud each source plays. The recitation is mastered about 9 dB louder
 * than the translation reading (about -17 against -26 LUFS). Matching that
 * exactly (0.35) made the recitation sound quieter than the reading, so it is
 * turned down by about 4.4 dB instead, chosen by ear: 10^(-4.4/20) is about 0.6.
 */
export const SOURCE_GAIN: Record<VerseAudioSource, number> = { recitation: 0.6, translation: 1 };

/**
 * Plays one ayah: the recitation from the Quran.com CDN, or the English
 * translation read aloud by the Worker. Both share one audio element, so they
 * never talk over each other. Playback starts only after the direct user
 * action that called `play` or `toggle`.
 */
/**
 * Called when a playback ends by itself: it played to the end, or it failed.
 * Returns the source to play next for the same ayah once it played to the end, if any.
 */
export type VerseAudioFinished = (position: Position, source: VerseAudioSource, ended: boolean) => VerseAudioSource | null;

export function useVerseAudio(onError: (message: string) => void, onFinished?: VerseAudioFinished) {
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const onFinishedRef = useRef(onFinished);
	useEffect(() => {
		onFinishedRef.current = onFinished;
	});
	const requestRef = useRef(0);
	const statusRef = useRef<VerseAudioStatus | null>(null);
	const [status, setStatus] = useState<VerseAudioStatus | null>(null);
	const gainRef = useRef<GainNode | null>(null);

	/**
	 * Sets how loud the next playback is. The audio runs through Web Audio,
	 * because iOS ignores an audio element's volume. It is set up on the first
	 * play, which is always a direct user action, so the browser lets it run.
	 */
	const setLoudness = useCallback((audio: HTMLAudioElement, source: VerseAudioSource) => {
		if (!gainRef.current && typeof AudioContext !== "undefined") {
			const context = new AudioContext();
			const gain = context.createGain();
			context.createMediaElementSource(audio).connect(gain).connect(context.destination);
			gainRef.current = gain;
		}
		const gain = gainRef.current;
		if (!gain) {
			audio.volume = SOURCE_GAIN[source];
			return;
		}
		gain.gain.value = SOURCE_GAIN[source];
		if (gain.context.state === "suspended") void (gain.context as AudioContext).resume();
	}, []);

	const applyStatus = useCallback((next: VerseAudioStatus | null) => {
		statusRef.current = next;
		setStatus(next);
	}, []);

	/** Ends a reading by itself: it played to the end, or it failed. Stopping is not reported. */
	const finish = useCallback((request: number, ended: boolean): VerseAudioSource | null => {
		if (request !== requestRef.current) return null;
		const finished = statusRef.current;
		applyStatus(null);
		return finished ? onFinishedRef.current?.(finished.position, finished.source, ended) ?? null : null;
	}, [applyStatus]);

	const stop = useCallback(() => {
		requestRef.current++;
		const audio = audioRef.current;
		if (!audio) return;
		audio.pause();
		audio.removeAttribute("src");
		audio.load();
		applyStatus(null);
	}, [applyStatus]);

	/** Starts or resumes playback of what is loaded in the audio element. */
	const start = useCallback((audio: HTMLAudioElement, request: number, position: Position, source: VerseAudioSource) => {
		applyStatus({ position, source, state: "loading" });
		setLoudness(audio, source);
		audio.play().then(() => {
			const active = statusRef.current;
			if (request === requestRef.current && sameAudio(active, position, source)) {
				applyStatus({ ...active, state: "playing" });
			}
		}).catch(error => {
			if (request !== requestRef.current) return;
			console.warn(`Unable to play the selected ${source}:`, error);
			finish(request, false);
			reportError(source, onError);
		});
	}, [applyStatus, finish, onError, setLoudness]);

	const play = useCallback(function play(position: Position, source: VerseAudioSource) {
		const audio = audioRef.current;
		if (!audio) return;
		stop();
		const request = ++requestRef.current;
		audio.src = source === "translation" ? translationSpeechUrl(position) : recitationUrl(position);
		audio.currentTime = 0;
		audio.onended = () => {
			const next = finish(request, true);
			if (next) play(position, next);
		};
		audio.onerror = () => finish(request, false);
		start(audio, request, position, source);
	}, [finish, start, stop]);

	const toggle = useCallback((position: Position, source: VerseAudioSource = "recitation") => {
		const audio = audioRef.current;
		if (!audio) return;
		const current = statusRef.current;
		if (!sameAudio(current, position, source)) {
			play(position, source);
		} else if (current.state !== "paused") {
			audio.pause();
			applyStatus({ ...current, state: "paused" });
		} else {
			start(audio, requestRef.current, position, source);
		}
	}, [applyStatus, play, start]);

	return { audioRef, status, play, toggle, stop };
}

function reportError(source: VerseAudioSource, onError: (message: string) => void): void {
	if (source === "translation") {
		void translationErrorMessage().then(onError);
		return;
	}
	onError("The recitation could not be opened. Check your connection and try again.");
}

/** The button state for one ayah's recitation or translation reading. */
export function verseAudioLabel(status: VerseAudioStatus | null, position: Position, source: VerseAudioSource): { kind: RecitationLabel; text: string } {
	const verse = `${position.chapter}:${position.verse}`;
	const what = source === "translation" ? "translation reading" : "recitation";
	if (sameAudio(status, position, source)) {
		if (status.state === "loading") return { kind: "loading", text: `Loading ${what} for verse ${verse}` };
		if (status.state === "playing") return { kind: "pause", text: `Pause ${what} for verse ${verse}` };
	}
	return { kind: "play", text: `Play ${what} for verse ${verse}` };
}
