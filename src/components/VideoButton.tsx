import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import type { Theme, Verse } from "../lib/reader";
import type { AyahWords } from "../lib/word-by-word";

interface VideoButtonProps {
	verse: Verse;
	words: AyahWords;
	theme: Theme;
	onError: (message: string) => void;
}

/** Offers the file to other apps where the browser can share files, or downloads it. */
async function saveVideo(file: File): Promise<void> {
	if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
		// Closing the share sheet rejects, which needs no message.
		await navigator.share({ files: [file] }).catch(() => {});
		return;
	}
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = file.name;
	link.click();
	window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Makes a video of the ayah, then saves or shares it. Leaving the ayah cancels it. */
export function VideoButton({ verse, words, theme, onError }: VideoButtonProps) {
	const [progress, setProgress] = useState<number | null>(null);
	const [file, setFile] = useState<File | null>(null);
	const rendering = useRef<AbortController | null>(null);
	useEffect(() => () => rendering.current?.abort(), []);

	const make = async () => {
		const controller = new AbortController();
		rendering.current = controller;
		setProgress(0);
		try {
			// Remotion is large, so it loads only when a video is made.
			const { renderAyahVideo } = await import("../video/render-ayah-video");
			const made = await renderAyahVideo({ verse, words, theme, signal: controller.signal, onProgress: setProgress });
			if (!controller.signal.aborted) setFile(made);
		} catch (error) {
			if (controller.signal.aborted) return;
			console.warn("Unable to make the video:", error);
			onError("The video could not be made. Check your connection, or try an up-to-date browser.");
		} finally {
			if (rendering.current === controller) {
				rendering.current = null;
				setProgress(null);
			}
		}
	};

	// Resets at once: the preparation before rendering cannot be interrupted, only ignored.
	const cancel = () => {
		rendering.current?.abort();
		rendering.current = null;
		setProgress(null);
	};

	if (progress !== null) {
		const percent = `${Math.round(progress * 100)}%`;
		return <button type="button" className="video-label" onClick={cancel} aria-label={`Making the video, ${percent}. Cancel`} title="Cancel the video">{percent}</button>;
	}
	// Sharing needs a fresh tap, so a finished video waits for one.
	if (file) return <button type="button" className="video-label" onClick={() => void saveVideo(file)}>Save video</button>;
	return <button type="button" onClick={() => void make()} aria-label="Make a video of this ayah" title="Make a video of this ayah"><Icon name="video" /></button>;
}
