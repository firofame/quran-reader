import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { mushafFontFamily } from "../lib/mushaf-font";
import { chapters } from "../lib/quran";
import { splitTranslationGlosses } from "../lib/reader";
import type { Theme } from "../lib/reader";
import { recitationUrl } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";
import { wordAt } from "../lib/words";
import { paragraphSpan, screenStarts, wordScreens } from "./screens";

/** Dawn for the light theme, night for the dark. */
const palettes = {
	light: {
		sky: "linear-gradient(180deg, #f8f1e4 0%, #f3e5d0 55%, #e9d4ba 100%)",
		glow: "rgba(255, 236, 205, 0.9)",
		vignette: "rgba(120, 84, 48, 0.16)",
		ink: "#2c241c",
		muted: "#8b7b68",
		accent: "#a46c1c",
		accentGlow: "rgba(214, 160, 70, 0.45)",
		rosette: "#a46c1c",
		rosetteOpacity: 0.11,
	},
	dark: {
		sky: "linear-gradient(180deg, #0d171c 0%, #11232a 50%, #182621 100%)",
		glow: "rgba(226, 192, 122, 0.18)",
		vignette: "rgba(0, 0, 0, 0.45)",
		ink: "#f1ebdd",
		muted: "#8f9b94",
		accent: "#e8c57e",
		accentGlow: "rgba(232, 197, 126, 0.55)",
		rosette: "#e8c57e",
		rosetteOpacity: 0.08,
	},
};
const serif = 'Georgia, "Times New Roman", serif';
const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, system-ui, sans-serif';
/** How long a screen or paragraph takes to fade out, and the next to fade in, in seconds. */
const FADE = 0.2;
/** How long a word takes to light, in seconds. */
const LIGHT = 0.15;

/** An eight-pointed star in rings, as an SVG image: the faint ornament behind the words. */
function rosette(color: string): string {
	const square = (size: number, angle: number) => `<rect x="${-size}" y="${-size}" width="${size * 2}" height="${size * 2}" transform="rotate(${angle})"/>`;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200"><g fill="none" stroke="${color}" stroke-width="0.5">`
		+ `<circle r="98"/><circle r="95"/>${square(66, 0)}${square(66, 45)}<circle r="66"/>${square(46, 22.5)}${square(46, 67.5)}<circle r="46"/><circle r="24"/>`
		+ "</g></svg>";
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export type AyahVideoProps = {
	words: AyahWords;
	/** The translation, in the paragraphs the reader shows. */
	paragraphs: string[];
	recitationSeconds: number;
	theme: Theme;
};

/**
 * A vertical video of one ayah's recitation: the Arabic as a line that lights
 * word by word, the lit word's meaning beneath it, and the translation below,
 * over a slowly moving sky. Remotion's browser renderer draws only some CSS:
 * https://www.remotion.dev/docs/client-side-rendering/limitations
 */
export function AyahVideo({ words: ayah, paragraphs, recitationSeconds, theme }: AyahVideoProps) {
	const frame = useCurrentFrame();
	const { fps, durationInFrames } = useVideoConfig();
	const time = frame / fps;
	const progress = frame / durationInFrames;
	const palette = palettes[theme];
	const chapter = chapters[ayah.chapter - 1];
	const finished = time >= recitationSeconds;
	// Until the first word is recited every word shows in full; the first frame always does, as it is the cover.
	const begun = frame > 0 && ayah.timings.length > 0 && time >= ayah.timings[0].start;

	const timingIndex = wordAt(ayah.timings.map(({ start, end }) => [start, end] as const), time);
	const timing = timingIndex === null || finished ? null : ayah.timings[timingIndex];
	const recited = timing?.position ?? null;
	const startOf = new Map(ayah.timings.map(({ position, start }) => [position, start]));

	// A screen holds until just before the next one's first word is recited. The change
	// finishes as that word begins, so it is never dim while it is heard.
	const screens = wordScreens(ayah.words);
	const starts = screenStarts(screens, ayah.timings);
	const screenIndex = starts.reduce((current, start, index) => (start - FADE <= time ? index : current), 0);
	const screen = screens[screenIndex];
	const next = starts[screenIndex + 1] ?? Infinity;
	const screenOpacity = Math.min(
		screenIndex === 0 ? 1 : interpolate(time, [starts[screenIndex] - FADE, starts[screenIndex]], [0, 1], clamp),
		Number.isFinite(next) ? interpolate(time, [next - 2 * FADE, next - FADE], [1, 0], clamp) : 1,
	);

	// Paragraphs change the same way, finishing as each one's share of the recitation begins.
	const span = paragraphSpan(paragraphs, Math.min((time + FADE) / recitationSeconds, 1));
	const [paragraphStart, paragraphEnd] = [span.start * recitationSeconds, span.end * recitationSeconds];
	const paragraph = paragraphs[span.index];
	const paragraphOpacity = Math.min(
		span.index === 0 ? 1 : interpolate(time, [paragraphStart - FADE, paragraphStart], [0, 1], clamp),
		span.index === paragraphs.length - 1 ? 1 : interpolate(time, [paragraphEnd - 2 * FADE, paragraphEnd - FADE], [1, 0], clamp),
	);

	// A meaning shows only under its own screen, so none lingers beneath the next.
	const meaningWord = timing ? screen.find(word => word.position === timing.position) : undefined;
	const meaning = meaningWord?.meaning ?? "";
	const meaningOpacity = timing && meaningWord ? interpolate(time, [timing.start, timing.start + LIGHT], [0, 1], clamp) : 0;
	const arabicSize = screen.length <= 3 ? 118 : screen.length <= 6 ? 96 : 82;

	// The sky drifts and the words draw slowly closer, so even a still moment breathes.
	const drift = Math.sin((time / 14) * 2 * Math.PI);
	return (
		<AbsoluteFill style={{ backgroundImage: palette.sky }}>
			<Audio src={recitationUrl(ayah)} />
			<AbsoluteFill style={{ backgroundImage: `radial-gradient(circle at ${50 + 8 * drift}% ${40 + 4 * drift}%, ${palette.glow} 0%, transparent 55%)` }} />
			<AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
				<Img src={rosette(palette.rosette)} style={{ width: 1000, height: 1000, marginTop: -160, opacity: palette.rosetteOpacity, transform: `rotate(${time * 1.5}deg)` }} />
			</AbsoluteFill>
			<AbsoluteFill style={{ backgroundImage: `radial-gradient(ellipse at 50% 45%, transparent 55%, ${palette.vignette} 100%)` }} />

			{/*
			  * No fade at the start: the first frame is the Reel's cover, and the end loops straight back to it.
			  * The padding keeps the text clear of what Reels draws over a video: the caption and username at
			  * the bottom, the buttons at the right (matched at the left to stay centred), and the title at the
			  * top. The heading also stays inside the 3:4 crop of the profile grid.
			  */}
			<AbsoluteFill style={{ padding: "260px 120px 440px", fontFamily: sans, textAlign: "center", color: palette.muted, transform: `scale(${1 + 0.02 * progress})` }}>
				<div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 28 }}>
					<div style={{ width: 90, height: 1, backgroundImage: `linear-gradient(90deg, transparent, ${palette.accent})` }} />
					<div style={{ fontFamily: serif, fontSize: 46, letterSpacing: 2, color: palette.ink }}>{chapter.name}</div>
					<div style={{ width: 90, height: 1, backgroundImage: `linear-gradient(90deg, ${palette.accent}, transparent)` }} />
				</div>
				<div style={{ marginTop: 10, fontSize: 26, letterSpacing: 3, textTransform: "uppercase" }}>
					{chapter.meaning} · <span style={{ color: palette.accent }}>{ayah.chapter}:{ayah.verse}</span>
				</div>

				<div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", opacity: screenOpacity }}>
					<div dir="rtl" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", columnGap: 30 }}>
						{screen.map(word => {
							const start = startOf.get(word.position);
							// Recited words stay lit; the one being recited glows; the rest wait, dimmed.
							// A word the timings leave out is never known to be recited, so it stays lit.
							const lit = !begun || finished || start === undefined || start <= time;
							const reciting = word.position === recited;
							const light = reciting && start !== undefined ? interpolate(time, [start, start + LIGHT], [0, 1], clamp) : 0;
							const mushaf = word.glyph && word.page !== null;
							return (
								<span key={word.position} style={{
									fontFamily: mushaf ? mushafFontFamily(word.page!) : "Amiri Quran, serif",
									fontSize: arabicSize,
									lineHeight: 1.9,
									color: reciting ? palette.accent : palette.ink,
									opacity: lit ? 1 : 0.38,
									textShadow: light > 0 ? `0 0 ${Math.round(28 * light)}px ${palette.accentGlow}` : "none",
								}}>
									{mushaf ? word.glyph : word.arabic}
								</span>
							);
						})}
					</div>
					<div style={{ height: 60, marginTop: 6, fontFamily: serif, fontStyle: "italic", fontSize: 38, color: palette.accent, opacity: meaningOpacity }}>{meaning}</div>
				</div>

				<div style={{ fontSize: 22, color: palette.accent, opacity: 0.7, marginBottom: 26 }}>✦</div>
				{/* Sized so that even the longest paragraph leaves room for the words. */}
				<p style={{ margin: "0 0 36px", fontFamily: serif, fontSize: Math.max(24, Math.min(44, Math.sqrt(360_000 / paragraph.length))), lineHeight: 1.55, color: palette.ink, opacity: paragraphOpacity }}>
					{splitTranslationGlosses(paragraph).map((segment, index) =>
						<span key={index} style={{ color: segment.gloss ? palette.muted : palette.ink }}>{segment.text}</span>)}
				</p>
				<div style={{ fontSize: 20, letterSpacing: 1.5 }}>Recitation: Mishary Alafasy · Translation: Hilali &amp; Khan</div>
			</AbsoluteFill>
		</AbsoluteFill>
	);
}
