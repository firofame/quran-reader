import { useEffect, useState } from "react";
import { loadMushafFonts, mushafFontFamily, mushafFontsReady } from "../lib/mushaf-font";
import { mushafPages } from "../lib/word-by-word";
import type { AyahWords } from "../lib/word-by-word";

interface AyahWordGridProps {
	words: AyahWords;
	/** The position of the word being recited, or null. */
	recitedWord: number | null;
}

/** Whether the Mushaf fonts for these words are ready. */
function useMushafFonts(words: AyahWords): boolean {
	const key = `${words.chapter}:${words.verse}`;
	const [ready, setReady] = useState<string | null>(null);
	useEffect(() => {
		let cancelled = false;
		void loadMushafFonts(mushafPages(words)).then(ok => {
			if (!cancelled && ok) setReady(key);
		});
		return () => { cancelled = true; };
		// The words are read through `key`, which changes whenever they do.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key]);
	return ready === key || mushafFontsReady(mushafPages(words));
}

/** The ayah's Arabic words, right to left, each with its English meaning beneath. */
export function AyahWordGrid({ words, recitedWord }: AyahWordGridProps) {
	const mushaf = useMushafFonts(words);
	return (
		<ol className="ayah-words" dir="rtl" aria-label="Word by word">
			{words.words.map(word => {
				const glyph = mushaf && word.glyph && word.page !== null;
				return (
					<li key={word.position} className={word.position === recitedWord ? "ayah-word reciting" : recitedWord !== null && word.position > recitedWord ? "ayah-word waiting" : "ayah-word"}>
						{glyph
							? <>
								<span className="ayah-word-arabic mushaf" style={{ fontFamily: `"${mushafFontFamily(word.page!)}"` }} aria-hidden="true">{word.glyph}</span>
								<span className="sr-only" lang="ar">{word.arabic}</span>
							</>
							: <span className="ayah-word-arabic" lang="ar">{word.arabic}</span>}
						{word.meaning && <span className="ayah-word-meaning" lang="en" dir="ltr">{word.meaning}</span>}
					</li>
				);
			})}
		</ol>
	);
}
