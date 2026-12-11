import { Audio } from "@remotion/media";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { mushafFontFamily } from "../lib/mushaf-font";
import { chapters } from "../lib/quran";
import { splitTranslationGlosses } from "../lib/reader";
import type { Theme } from "../lib/reader";
import { recitationUrl } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";
import { wordAt } from "../lib/words";
import { paragraphAt, wordScreens } from "./screens";

/** The reader's palettes, from index.css. */
const palettes = {
	light: { paper: "#f8f6ef", ink: "#1e2e26", text: "#3a4240", muted: "#8a8e84", line: "#e2e1d8", green: "#2e6e4e", greenSoft: "#e6efe8", gold: "#b59a5e" },
	dark: { paper: "#1a201c", ink: "#e8efe2", text: "#c8d0c4", muted: "#7e8a78", line: "#2a332a", green: "#6bba8a", greenSoft: "#1e2d22", gold: "#d4b870" },
};
const serif = 'Georgia, "Times New Roman", serif';
const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, system-ui, sans-serif';

export type AyahVideoProps = {
	words: AyahWords;
	/** The translation, in the paragraphs the reader shows. */
	paragraphs: string[];
	recitationSeconds: number;
	theme: Theme;
};

/**
 * A vertical video of one ayah's recitation, each word lit as it is recited,
 * over the translation. Remotion's browser renderer draws only some CSS:
 * https://www.remotion.dev/docs/client-side-rendering/limitations
 */
export function AyahVideo({ words: ayah, paragraphs, recitationSeconds, theme }: AyahVideoProps) {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const time = frame / fps;
	const palette = palettes[theme];
	const chapter = chapters[ayah.chapter - 1];

	const timing = wordAt(ayah.timings.map(({ start, end }) => [start, end] as const), time);
	const recited = timing === null ? null : ayah.timings[timing].position;
	const screens = wordScreens(ayah.words);
	const screen = screens.find(words => words.some(word => word.position === recited)) ?? screens[0];
	const paragraph = paragraphAt(paragraphs, time / recitationSeconds);

	return (
		<AbsoluteFill style={{ background: palette.paper }}>
			<Audio src={recitationUrl(ayah)} />
			{/*
			  * No fade: the first frame is the Reel's cover, and the end loops straight back to it.
			  * The padding keeps the text clear of what Reels draws over a video: the caption and
			  * username at the bottom, the buttons at the right (matched at the left to stay centred),
			  * and the title at the top. The heading also stays inside the 3:4 crop of the profile grid.
			  */}
			<AbsoluteFill style={{ padding: "260px 120px 440px", fontFamily: sans, textAlign: "center", color: palette.muted }}>
				<div style={{ fontFamily: serif, fontSize: 52, lineHeight: 1.3, color: palette.ink }}>{chapter.name}</div>
				<div style={{ fontSize: 30 }}>{chapter.meaning} · <span style={{ color: palette.gold }}>{ayah.chapter}:{ayah.verse}</span></div>
				<div dir="rtl" style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: "16px 12px", justifyContent: "center", alignContent: "center" }}>
					{screen.map(word => {
						// The highlight rests in the pause after the recitation.
						const reciting = word.position === recited && time < recitationSeconds;
						const mushaf = word.glyph && word.page !== null;
						return (
							<div key={word.position} style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 180, padding: "4px 16px 20px", borderRadius: 24, backgroundColor: reciting ? palette.greenSoft : "transparent" }}>
								<span style={{ fontFamily: mushaf ? mushafFontFamily(word.page!) : "Amiri Quran, serif", fontSize: screen.length <= 6 ? 100 : 76, lineHeight: 1.85, color: reciting ? palette.green : palette.ink }}>
									{mushaf ? word.glyph : word.arabic}
								</span>
								<span dir="ltr" style={{ fontSize: 31, lineHeight: 1.25, maxWidth: 260, color: reciting ? palette.ink : palette.text }}>{word.meaning}</span>
							</div>
						);
					})}
				</div>
				{/* Sized so that even the longest paragraph leaves room for the words. */}
				<p style={{ margin: 0, padding: "40px 0 32px", borderTop: `2px solid ${palette.line}`, fontFamily: serif, fontSize: Math.max(22, Math.min(44, Math.sqrt(360_000 / paragraph.length))), lineHeight: 1.5, color: palette.ink }}>
					{splitTranslationGlosses(paragraph).map((segment, index) =>
						<span key={index} style={{ color: segment.gloss ? palette.muted : palette.ink }}>{segment.text}</span>)}
				</p>
				<div style={{ fontSize: 22 }}>Recitation: Mishary Alafasy · Translation: Hilali &amp; Khan</div>
			</AbsoluteFill>
		</AbsoluteFill>
	);
}
