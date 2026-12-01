import { useEffect, useState } from "react";
import { TAFSIR_NAME, coveredAyahs, createTafsirRepository } from "../lib/tafsir";
import type { Tafsir } from "../lib/tafsir";
import type { Position } from "../lib/reader";

const tafsirRepository = createTafsirRepository();

type TafsirState =
	| { status: "loading" }
	| { status: "ready"; tafsir: Tafsir }
	| { status: "error" };

/** The commentary on one ayah, loaded the first time it is opened. */
export function TafsirPanel({ position }: { position: Position }) {
	const [open, setOpen] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [loaded, setLoaded] = useState<{ key: string; state: TafsirState } | null>(null);
	const key = `${position.chapter}:${position.verse}`;

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		tafsirRepository.load(position).then(
			tafsir => { if (!cancelled) setLoaded({ key, state: { status: "ready", tafsir } }); },
			error => {
				console.warn("Unable to load the tafsir:", error);
				if (!cancelled) setLoaded({ key, state: { status: "error" } });
			},
		);
		return () => { cancelled = true; };
		// The position is read through `key`, which changes whenever it does.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, key, attempt]);

	const state: TafsirState = loaded?.key === key ? loaded.state : { status: "loading" };
	const covered = state.status === "ready" ? coveredAyahs(state.tafsir.verses) : null;

	return (
		<details className="tafsir" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
			<summary>Tafsir · {TAFSIR_NAME}</summary>
			{open && (
				<div className="tafsir-body" aria-live="polite">
					{state.status === "loading" && <p className="tafsir-note">Opening the commentary…</p>}
					{state.status === "error" && (
						<p className="tafsir-note">
							The commentary couldn’t be opened. <button type="button" className="text-button" onClick={() => { setLoaded(null); setAttempt(value => value + 1); }}>Try again</button>
						</p>
					)}
					{state.status === "ready" && (
						<>
							{covered && <p className="tafsir-note">This commentary covers ayahs {covered}.</p>}
							{state.tafsir.blocks.length === 0 && <p className="tafsir-note">There is no commentary for this ayah.</p>}
							{state.tafsir.blocks.map((block, index) => (
								block.type === "heading"
									? <h4 key={index} dir="auto">{block.text}</h4>
									: <p key={index} dir="auto">{block.text}</p>
							))}
						</>
					)}
				</div>
			)}
		</details>
	);
}
