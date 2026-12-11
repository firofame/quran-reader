import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { renderMediaOnWeb } from "@remotion/web-renderer";
import { loadMushafFonts } from "../lib/mushaf-font";
import { TRANSLATION_LANGUAGE, splitTranslationParagraphs } from "../lib/reader";
import type { Theme, Verse } from "../lib/reader";
import { mushafPages, recitationUrl } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";
import { AyahVideo } from "./AyahVideo";
import { videoSeconds } from "./screens";

/** Instagram's Reels format: 9:16 at 1080p. */
const SIZE = { width: 1080, height: 1920 };
/** Instagram asks for 23–60 frames a second and re-encodes slower videos. */
const FPS = 30;

interface AyahVideoOptions {
	verse: Verse;
	words: AyahWords;
	theme: Theme;
	signal: AbortSignal;
	/** Called with how much is done, from 0 to 1. */
	onProgress: (progress: number) => void;
}

export interface AyahVideoFile {
	file: File;
	/** How long the video runs. */
	seconds: number;
}

/** Makes an MP4 of the ayah in this browser, in a form Instagram Reels takes. */
export async function renderAyahVideo({ verse, words, theme, signal, onProgress }: AyahVideoOptions): Promise<AyahVideoFile> {
	// Without their font the Mushaf glyphs are meaningless.
	const [recitationSeconds, fonts] = await Promise.all([getAudioDurationInSeconds(recitationUrl(verse)), loadMushafFonts(mushafPages(words))]);
	if (!fonts) throw new Error("The Mushaf font could not be loaded.");
	signal.throwIfAborted();
	const seconds = videoSeconds(recitationSeconds);
	const props = { words, paragraphs: splitTranslationParagraphs(verse.text, TRANSLATION_LANGUAGE), recitationSeconds, theme };
	const { getBlob } = await renderMediaOnWeb({
		composition: {
			id: "ayah",
			component: AyahVideo,
			...SIZE,
			defaultProps: props,
			fps: FPS,
			durationInFrames: Math.ceil(seconds * FPS),
		},
		inputProps: props,
		// H.264 and AAC, as Instagram asks. Instagram compresses every upload again,
		// so a high bitrate keeps the thin Arabic strokes and small text sharp.
		container: "mp4",
		videoBitrate: "high",
		keyframeIntervalInSeconds: 2,
		licenseKey: "free-license",
		signal,
		onProgress: ({ progress }) => onProgress(progress),
	});
	const file = new File([await getBlob()], `quran-${verse.chapter}-${verse.verse}.mp4`, { type: "video/mp4" });
	return { file, seconds };
}
