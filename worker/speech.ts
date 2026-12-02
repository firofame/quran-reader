/**
 * Reads an ayah's English translation aloud with Inworld TTS-2.
 *
 * The reader asks for `GET /api/speech/<chapter>/<verse>` (the MP3) and
 * `GET /api/speech/<chapter>/<verse>/words` (when each word is spoken, so the
 * reader can highlight it). The Worker looks the text up in its own copy of
 * the translation, so it only ever reads the Quran and never text a caller
 * made up. The key stays in the INWORLD_API_KEY binding: the browser only ever
 * receives the MP3.
 */

import { QuranData } from "../src/lib/quran-data.ts";
import { READER_MODEL_ID, READER_SPEAKING_RATE, READER_VOICE_ID, spokenText, wordTimings } from "./pacing.ts";
import type { WordAlignment } from "./pacing.ts";

/** Bump this when the voice, model or pacing changes, so old cached audio is not served. */
const SPEECH_VERSION = "4";
const TRANSLATION_FILE = "/en.hilali.txt";
const SYNTHESIZE_URL = "https://api.inworld.ai/tts/v1/voice";
/** Give up on a reading that takes longer than this. */
const SPEECH_TIMEOUT_MS = 60_000;

let translation: Promise<Map<string, string>> | null = null;

/** Loads the translation from the Worker's static assets once per isolate. */
function loadTranslation(env: Env, origin: string): Promise<Map<string, string>> {
	translation ??= (async () => {
		const response = await env.ASSETS.fetch(new URL(TRANSLATION_FILE, origin));
		if (!response.ok) throw new Error(`Translation asset failed (${response.status}).`);
		const verses = new Map<string, string>();
		for (const line of (await response.text()).split("\n")) {
			const [chapter, verse, ...rest] = line.split("|");
			if (chapter && verse && rest.length) verses.set(`${chapter}:${verse}`, rest.join("|"));
		}
		return verses;
	})().catch(error => {
		translation = null;
		throw error;
	});
	return translation;
}

interface Reading {
	audio: Uint8Array<ArrayBuffer>;
	words: [number, number][];
}

/** Readings being made right now, so the audio and its timings are paid for once. */
const pendingReadings = new Map<string, Promise<Reading>>();

/** Reads the text with Inworld TTS-2 in one request, with when each word is spoken. */
export async function synthesize(text: string, apiKey: string): Promise<Reading> {
	const response = await fetch(SYNTHESIZE_URL, {
		method: "POST",
		headers: { authorization: `Basic ${apiKey}`, "content-type": "application/json" },
		body: JSON.stringify({
			text,
			voiceId: READER_VOICE_ID,
			modelId: READER_MODEL_ID,
			audioConfig: { audioEncoding: "MP3", speakingRate: READER_SPEAKING_RATE },
			deliveryMode: "STABLE",
			timestampType: "WORD",
		}),
		signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`Inworld refused the reading (${response.status}): ${(await response.text()).slice(0, 300)}`);
	const body = await response.json() as { audioContent?: string; timestampInfo?: { wordAlignment?: WordAlignment } };
	if (!body.audioContent) throw new Error("Inworld returned no audio.");
	const audio = Uint8Array.from(atob(body.audioContent), character => character.charCodeAt(0));
	const alignment = body.timestampInfo?.wordAlignment;
	return { audio, words: alignment ? wordTimings(alignment) : [] };
}

const CACHE_CONTROL = "public, max-age=31536000, immutable";

function audioResponse(audio: BodyInit): Response {
	return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": CACHE_CONTROL } });
}

function wordsResponse(words: [number, number][]): Response {
	return Response.json({ words }, { headers: { "cache-control": CACHE_CONTROL } });
}

/**
 * Answers `GET /api/speech/<chapter>/<verse>` with the reading as MP3, and
 * `GET /api/speech/<chapter>/<verse>/words` with when each word is spoken.
 */
export async function handleSpeech(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	if (request.method !== "GET") {
		return Response.json({ error: "Use GET to ask for a reading." }, { status: 405 });
	}
	const url = new URL(request.url);
	const match = /^\/api\/speech\/(\d{1,3})\/(\d{1,3})(\/words)?$/.exec(url.pathname);
	if (!match) return Response.json({ error: "Not found" }, { status: 404 });
	const chapter = Number(match[1]);
	const verse = Number(match[2]);
	const wantsWords = Boolean(match[3]);
	// Index 0 of the Tanzil table is empty, so chapters are one-based.
	const verseCount = chapter >= 1 && chapter <= 114 ? QuranData.Sura[chapter]?.[1] ?? 0 : 0;
	if (verse < 1 || verse > verseCount) return Response.json({ error: "Not found" }, { status: 404 });

	// Each ayah is only paid for once: the audio and its timings are kept in the edge cache.
	const base = `${url.origin}/api/speech/v${SPEECH_VERSION}/${chapter}/${verse}`;
	const audioKey = new Request(`${base}.mp3`);
	const wordsKey = new Request(`${base}.json`);
	const cache = caches.default;
	const cached = await cache.match(wantsWords ? wordsKey : audioKey);
	if (cached) return cached;

	const key = `${chapter}:${verse}`;
	let text: string | undefined;
	try {
		text = (await loadTranslation(env, url.origin)).get(key);
	} catch (error) {
		console.error("Unable to load the translation for reading aloud:", error);
	}
	if (!text) return Response.json({ error: "The translation could not be read aloud." }, { status: 503 });
	if (!env.INWORLD_API_KEY) {
		return Response.json({ error: "Reading aloud is not configured." }, { status: 503 });
	}

	let pending = pendingReadings.get(key);
	if (!pending) {
		pending = synthesize(spokenText(text), env.INWORLD_API_KEY);
		pendingReadings.set(key, pending);
		const reading = pending;
		ctx.waitUntil(reading.then(
			({ audio, words }) => Promise.all([
				cache.put(audioKey, audioResponse(audio)),
				cache.put(wordsKey, wordsResponse(words)),
			]),
			() => undefined,
		).finally(() => pendingReadings.delete(key)));
	}
	let reading: Reading;
	try {
		reading = await pending;
	} catch (error) {
		console.error("Unable to read the translation aloud:", error);
		return Response.json({ error: "The translation could not be read aloud." }, { status: 502 });
	}
	return wantsWords ? wordsResponse(reading.words) : audioResponse(reading.audio.slice());
}

/**
 * Answers `GET /api/speech/status`: whether reading aloud is set up. The
 * reader asks only after a reading failed, so it can say why instead of
 * blaming the connection.
 */
export function handleSpeechStatus(env: Env): Response {
	return Response.json({ configured: Boolean(env.INWORLD_API_KEY) }, { headers: { "cache-control": "no-store" } });
}
