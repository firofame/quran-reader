import type { Position } from "./reader";

/** The Worker route that reads an ayah's English translation aloud. */
export function translationSpeechUrl(position: Position): string {
	return `/api/speech/${position.chapter}/${position.verse}`;
}

/** The Worker route that says when each word of the translation reading is spoken. */
export function translationWordsUrl(position: Position): string {
	return `${translationSpeechUrl(position)}/words`;
}

const TRANSLATION_FAILED = "The translation could not be read aloud. Check your connection and try again.";

/**
 * Why a translation reading failed, in words for the reader. Asks the Worker
 * whether reading aloud is set up, since the audio element cannot say why a
 * reading failed.
 */
export async function translationErrorMessage(fetchStatus: typeof fetch = fetch): Promise<string> {
	try {
		const response = await fetchStatus("/api/speech/status");
		if (!response.ok) return TRANSLATION_FAILED;
		const status = await response.json() as { configured?: boolean };
		return status.configured === false ? "Reading aloud is not set up on this site yet." : TRANSLATION_FAILED;
	} catch {
		return TRANSLATION_FAILED;
	}
}
