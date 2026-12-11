import { Icon } from "./Icon";
import { AyahWordGrid } from "./AyahWordGrid";
import { TafsirPanel } from "./TafsirPanel";
import { VideoButton } from "./VideoButton";
import type { AyahWords } from "../lib/word-by-word";
import { useMemo } from "react";
import { TRANSLATION_LANGUAGE as language, splitTranslationGlosses, splitTranslationParagraphs } from "../lib/reader";
import { wordIndexes, wordPieces } from "../lib/words";
import type { WordPiece } from "../lib/words";
import { verseAudioLabel } from "../hooks/use-verse-audio";
import type { VerseAudioSource, VerseAudioStatus } from "../hooks/use-verse-audio";
import type { Theme, Verse } from "../lib/reader";

/**
 * While an ayah is read: "translation" shows only the translation as it is
 * read aloud, then "arabic" shows only the Arabic words as they are recited.
 */
export type ReadingStage = "translation" | "arabic";

interface VerseCardProps {
	verse: Verse;
	totalVerses: number;
	audioStatus: VerseAudioStatus | null;
	onToggleAudio: (verse: Verse, source: VerseAudioSource) => void;
	/** The word of this ayah being read aloud, or null. */
	spokenWord: number | null;
	/** The ayah's Arabic words, or null while they load or if they couldn't be loaded. */
	words: AyahWords | null;
	/** The position of the Arabic word being recited, or null. */
	recitedWord: number | null;
	/** Which part is shown while the ayah is read; null shows both. */
	stage: ReadingStage | null;
	theme: Theme;
	/** Shows the reader a message. */
	onNotify: (message: string) => void;
}

export function VerseCard({ verse, totalVerses, audioStatus, onToggleAudio, spokenWord, words, recitedWord, stage, theme, onNotify }: VerseCardProps) {
	const recitation = verseAudioLabel(audioStatus, verse, "recitation");
	const reading = verseAudioLabel(audioStatus, verse, "translation");
	const indexes = useMemo(() => wordIndexes(verse.text), [verse.text]);
	const paragraphs = useMemo(() => {
		const result: { gloss: boolean; pieces: WordPiece[] }[][] = [];
		let offset = 0;
		for (const paragraph of splitTranslationParagraphs(verse.text, language)) {
			const segments: { gloss: boolean; pieces: WordPiece[] }[] = [];
			for (const segment of splitTranslationGlosses(paragraph)) {
				segments.push({ gloss: segment.gloss, pieces: wordPieces(segment.text, offset, indexes) });
				offset += segment.text.length;
			}
			result.push(segments);
		}
		return result;
	}, [verse.text, indexes]);
	const renderPieces = (pieces: WordPiece[]) => pieces.map((piece, index) => (
		piece.word < 0
			? piece.text
			: <span key={index} className={piece.word === spokenWord ? "word speaking" : "word"}>{piece.text}</span>
	));
	return (
		<article className="verse" id={`verse-${verse.chapter}-${verse.verse}`} data-chapter={verse.chapter} data-verse={verse.verse}>
			<div className="verse-reference">
				<a
					className="verse-number"
					href={`#${verse.chapter}:${verse.verse}`}
					aria-label={`Link to ayah ${verse.verse} of ${totalVerses} in chapter ${verse.chapter}`}
				>
					Ayah: {verse.verse} / {totalVerses}
				</a>
				<div className="verse-audio-action">
					<button
						type="button"
						onClick={() => onToggleAudio(verse, "recitation")}
						aria-label={recitation.text}
						title={recitation.text}
						disabled={recitation.kind === "loading"}
					>
						<Icon name={recitation.kind === "pause" ? "pause" : "play"} />
					</button>
					<button
						type="button"
						onClick={() => onToggleAudio(verse, "translation")}
						aria-label={reading.text}
						title={reading.text}
						disabled={reading.kind === "loading"}
					>
						<Icon name={reading.kind === "pause" ? "pause" : "speaker"} />
					</button>
					{words && <VideoButton key={`${verse.chapter}:${verse.verse}:${theme}`} verse={verse} words={words} theme={theme} onNotify={onNotify} />}
				</div>
			</div>
			<div className="verse-body">
				{words && stage !== "translation" && <AyahWordGrid words={words} recitedWord={recitedWord} />}
				{words && stage === null && <div className="ayah-divider" aria-hidden="true">✦</div>}
				{stage !== "arabic" && paragraphs.map((segments, paragraphIndex) => (
					<p key={paragraphIndex} lang={language} dir="auto">
						{segments.map((segment, segmentIndex) => (
							segment.gloss
								? <span key={segmentIndex} className="verse-gloss">{renderPieces(segment.pieces)}</span>
								: <span key={segmentIndex}>{renderPieces(segment.pieces)}</span>
						))}
					</p>
				))}
				<TafsirPanel position={verse} />
			</div>
		</article>
	);
}
