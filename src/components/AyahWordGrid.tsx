import type { AyahWords } from "../lib/word-by-word";

interface AyahWordGridProps {
	words: AyahWords;
	/** The position of the word being recited, or null. */
	recitedWord: number | null;
}

/** The ayah's Arabic words, right to left, each with its transliteration and meaning beneath. */
export function AyahWordGrid({ words, recitedWord }: AyahWordGridProps) {
	return (
		<ol className="ayah-words" dir="rtl" aria-label="Word by word">
			{words.words.map(word => (
				<li key={word.position} className={word.position === recitedWord ? "ayah-word reciting" : "ayah-word"}>
					<span className="ayah-word-arabic" lang="ar">{word.arabic}</span>
					{word.transliteration && <span className="ayah-word-transliteration" lang="ar-Latn" dir="ltr">{word.transliteration}</span>}
					{word.meaning && <span className="ayah-word-meaning" lang="en" dir="ltr">{word.meaning}</span>}
				</li>
			))}
		</ol>
	);
}
