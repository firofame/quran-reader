import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { renderMediaOnWeb } from "@remotion/web-renderer";
import { loadMushafFonts } from "../lib/mushaf-font";
import { TRANSLATION_LANGUAGE, splitTranslationParagraphs } from "../lib/reader";
import type { Theme, Verse } from "../lib/reader";
import { mushafPages, recitationUrl } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";
import { AyahVideo } from "./AyahVideo";

const SIZE = { width: 1080, height: 1920 };
/** Only the lit word changes, so a low rate looks the same and renders in half the time. */
const FPS = 15;
/** A pause after the recitation, in seconds. */
const PAUSE = 0.6;

interface AyahVideoOptions {
	verse: Verse;
	words: AyahWords;
	theme: Theme;
	signal: AbortSignal;
	/** Called with how much is done, from 0 to 1. */
	onProgress: (progress: number) => void;
}

/** Makes an MP4 of the ayah in this browser. */
export async function renderAyahVideo({ verse, words, theme, signal, onProgress }: AyahVideoOptions): Promise<File> {
	// Without their font the Mushaf glyphs are meaningless.
	const [recitationSeconds, fonts] = await Promise.all([getAudioDurationInSeconds(recitationUrl(verse)), loadMushafFonts(mushafPages(words))]);
	if (!fonts) throw new Error("The Mushaf font could not be loaded.");
	signal.throwIfAborted();
	const props = { words, paragraphs: splitTranslationParagraphs(verse.text, TRANSLATION_LANGUAGE), recitationSeconds, theme };
	const { getBlob } = await renderMediaOnWeb({
		composition: {
			id: "ayah",
			component: AyahVideo,
			...SIZE,
			defaultProps: props,
			fps: FPS,
			durationInFrames: Math.ceil((recitationSeconds + PAUSE) * FPS),
		},
		inputProps: props,
		container: "mp4",
		licenseKey: "free-license",
		signal,
		onProgress: ({ progress }) => onProgress(progress),
	});
	return new File([await getBlob()], `quran-${verse.chapter}-${verse.verse}.mp4`, { type: "video/mp4" });
}
