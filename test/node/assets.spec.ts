import { describe, expect, it } from "vitest";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const PUBLIC_DIR = new URL("../../public/", import.meta.url);
const SRC_DIR = new URL("../../src/", import.meta.url);
const ROOT = new URL("../..", import.meta.url);

/** The static files that ship with the built reader. */
const PUBLIC_FILES = ["favicon.svg", "favicon-due.svg", "icon-192.png", "icon-512.png", "en.hilali.txt"];

/** Every file of the browser app: all of src/ and the page itself. */
async function collectSources(): Promise<string> {
	const sources: string[] = [await readFile(fileURLToPath(new URL("index.html", ROOT).href), "utf8")];
	for (const entry of await readdir(fileURLToPath(SRC_DIR), { recursive: true })) {
		if (/\.(ts|tsx|css)$/.test(entry)) sources.push(await readFile(fileURLToPath(new URL(entry, SRC_DIR)), "utf8"));
	}
	return sources.join("\n");
}

describe("published assets", () => {
	it("ships every static file the reader needs", async () => {
		for (const file of PUBLIC_FILES) {
			const info = await stat(fileURLToPath(new URL(file, PUBLIC_DIR).href));
			expect(info.isFile(), file).toBe(true);
			expect(info.size, file).toBeGreaterThan(0);
		}
	});

	it("ships nothing that the Worker must not publish", async () => {
		const published = (await readdir(fileURLToPath(PUBLIC_DIR.href))).sort();
		expect(published).toEqual([...PUBLIC_FILES].sort());
	});

	it("references only published assets from the reader page", async () => {
		const html = await readFile(fileURLToPath(new URL("index.html", ROOT).href), "utf8");
		const referenced = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g), match => match[1]);
		for (const reference of referenced) {
			if (/^(https?:|#|data:|mailto:)/.test(reference)) continue;
			// The app entry is bundled by Vite.
			if (reference.startsWith("/src/")) continue;
			expect(PUBLIC_FILES, reference).toContain(reference.replace(/^\//, ""));
		}
	});
});

describe("secrets", () => {
	it("keeps the ElevenLabs key and API out of the browser code", async () => {
		const sources = await collectSources();
		expect(sources).not.toMatch(/elevenlabs\.io/);
		expect(sources).not.toMatch(/ELEVENLABS_API_KEY/);
	});
});

describe("installable app", () => {
	it("keeps the manifest and the icons in sync", async () => {
		const config = await readFile(fileURLToPath(new URL("vite.config.ts", ROOT).href), "utf8");
		expect(config).toMatch(/short_name: 'Quran Reader'/);
		expect(config).toMatch(/display: 'standalone'/);
		expect(config).toMatch(/start_url: '\.\/'/);
		expect(config).toMatch(/icon-192\.png/);
		expect(config).toMatch(/icon-512\.png/);
	});

	it("registers the generated service worker with automatic updates", async () => {
		const entry = await readFile(fileURLToPath(new URL("main.tsx", SRC_DIR).href), "utf8");
		expect(entry).toMatch(/registerSW/);
	});
});
