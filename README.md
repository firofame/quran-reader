# The Quran — A Space for Reflection

A quiet, responsive Quran reader with the English Hilali & Khan
translation.

- Explore 114 chapters with search across chapter names, meanings, and chapter
  numbers.
- Read the Hilali & Khan (English) translation of all 6,236 ayahs.
- Complete Tanzil chapter and ayah metadata is baked in: verses, revelation
  order, revelation place, rukus, pages, manzils, hizb quarters, juzs, and
  sajdas.
- Resume the saved ayah and see overall and daily ruku progress. Reading
  progress, settings, and recent activity stay in this browser by default.
- Daily progress review, the five daily prayers with adjustable times, and
  optional browser reminders.
- Each ayah's Arabic words are shown right to left in the King Fahad Complex
  V2 Mushaf font (Quran.com's default Uthmani style), each with its English
  meaning beneath. During the Arabic recitation, the word being recited is
  highlighted and its meaning is enlarged so it can be read along.
- **Back** / **Continue** read the new ayah's translation aloud first, with
  the Arabic words hidden. When the reading ends, the translation gives way to
  the Arabic words and the Arabic recitation plays, so the Arabic is heard
  with its meaning already in mind. If the reading fails, both are shown.
- A **Tafsir** drawer under each ayah opens Ibn Kathir (Abridged) in English.
- One-ayah Arabic recitation is available from the play icon beside each ayah.
  Playback starts only after a direct click.
- Installable PWA with an offline cache for the reader and the translation.

---

## Getting Started

Install the dependencies and start the local Worker:

```sh
npm install
npm run dev
```

Wrangler serves the reader at `http://localhost:8787`. The Worker runs locally
without a Cloudflare account.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the Worker and the reader locally with hot reload. |
| `npm test` | Runs the Vitest suites for the Worker and the reader modules. |
| `npm run check` | Syntax-checks the reader modules and type-checks the Worker. |
| `npm run typecheck` | Type-checks `src/` and `test/` with the generated Worker types. |
| `npm run cf-typegen` | Regenerates `worker-configuration.d.ts` after a config change. |
| `npm run deploy` | Publishes the Worker and its assets. |


## Reader Features

- See the current ayah's page, ruku, manzil, hizb, and juz; sajda ayahs carry a
  subtle ۩ marker.
- The daily panel shows today's progress toward a fixed target of five rukus.
  A small gold ring tracks your position within the current ruku, filling at its
  last ayah and resetting when you enter another ruku.
- Read one ayah at a time, then use **Back** / **Continue** or the left/right arrow keys
  to move through the Quran. Navigation continues across chapter boundaries.
- Jump to an ayah, or use its verse number as a direct link, such as `#2:255`.
- Adjust text size and switch between light and dark themes in Settings. A small
  play/pause icon beside each ayah reference plays its Arabic recitation.
- Settings lists the five daily prayers, Fajr, Dhuhr, Asr, Maghrib, and Isha.
  Each prayer keeps its adhan and iqama times, which can be adjusted to match
  your location and season; the prayers themselves are fixed and cannot be
  added or removed. The reader can remind you 5 minutes before
  the iqama, and once 15 minutes after it to read one ruku.
- A gold dot on the tab icon shows that the latest prayer's ruku is waiting. It
  clears when you finish a ruku, and missed prayers do not pile up.
- The daily panel counts down to the next prayer moment, so the time left
  until the iqama is always in sight.
- Read in a centered column no wider than 680px, set in Georgia at 21px with
  1.7 line height, regular weight, and subtle letter spacing. The warm paper tone
  reduces glare; phones up to 430px use 20px text. Text-size controls still apply.
- Long translations (500 or more characters) are grouped at locale-aware
  sentence boundaries, aiming for about 300 characters per paragraph. Quoted
  passages and individual sentences can exceed that target rather than being
  split. All source wording, punctuation, and whitespace are preserved; these
  are display-only reading pauses, not editorial interpretations of meaning.
- A small progress bar beneath the current ayah count tracks the surah. A brief,
  motion-free fade signals a new ayah; reduced-motion preferences disable it.
- The exact selected ayah and preferences are saved in this browser's local
  storage. Nothing is sent to a server.
- If you have already read further on another device, **Mark earlier rukus as
  read** in Settings catches up the overall progress and the lifetime
  totals on this device. Daily activity is left unchanged,
  because the days are not known.
- Reopening the app returns to the exact saved ayah. An explicit ayah link
  opens that ayah.
- Press `/` to find a chapter, `Space` or `→` for the next ayah, `←` for the
  previous one, and `Escape` for the small reading menu.

Translations are loaded from the supplied local file and retained in memory
while the page is open. The Arabic words, their meanings and the tafsir are
fetched from Quran.com's public API for the ayah being read (the next ayah's
words are fetched ahead). Your reading data is never sent anywhere.
Translation wording is unchanged; paragraph breaks are added only for display.
Optional sentence-by-sentence reading is not implemented: complete ayahs remain
visible.

## Reading data and sources

- Structural metadata: Tanzil Quran Metadata 1.0, CC BY 3.0. The app uses the
  documented Tanzil convention of **556 rukus** (40 in Al-Baqarah), with 30
  juzs and 7 manzils. This is the 556-division convention, not the separate 558
  convention referenced in the improvement brief.
- Translation: English Hilali & Khan. The file and its attribution are
  supplied by the project and are not modified.
- Recitation: Mishary Rashid Alafasy, one file per ayah, streamed from
  Quran.com's CDN (`verses.quran.com`). These are the files Quran.com's word
  timings were measured on, so the word highlight follows the recitation.
  Playback ends after that ayah's recitation.
- Arabic words, word-by-word English meanings, and the word timings:
  [Quran.com](https://quran.com) API v4 (`api.quran.com/api/v4`). The words
  are drawn with the King Fahad Complex V2 page fonts, loaded per Mushaf page
  from Quran.com; Uthmani Unicode text in Amiri Quran (Google Fonts) stands in
  until a page's font has loaded.
- Tafsir: Ibn Kathir (Abridged), English, from the same API. Its HTML is
  reduced to plain headings and paragraphs before it is shown.

The app does not generate religious content.

The first service-worker visit needs a connection to cache the static app and
text. Once installed and cached, the translation can be read offline; the
Arabic words, tafsir and recitation need a connection.

## Architecture

The project is a single Cloudflare Worker. [`public/`](public) holds the reader
itself — plain HTML, CSS, and browser JavaScript modules with no build step —
and is served as Workers Static Assets. [`src/index.ts`](src/index.ts) answers
`/health` and the JSON fallback for unknown paths. The Worker holds no secrets
and makes no outbound requests.

The reader modules keep their responsibilities: `reader.js` contains pure Quran
data, parsing, and navigation logic; `reader-state.js` owns validated
state transitions; `preferences-store.js` isolates browser persistence; and
`translation-repository.js` loads, validates, and caches translation data.
`reading-data.js` validates the versioned local reading history and computes
progress, pace, and section membership. `word-by-word.ts` loads and validates
each ayah's words and recitation timings from Quran.com, and `tafsir.ts` turns
the tafsir's HTML into plain blocks. `app.js` connects those modules to the
browser UI and interaction behavior.
Paragraph grouping uses the browser's standard `Intl.Segmenter` API.

Tests run in two Vitest projects: `test/worker/` runs inside the Workers
runtime, and `test/node/` covers the reader modules and the deployment helpers
in Node.

## Validate

```sh
npm run check
npm test
```

Pull requests targeting `main` run these checks automatically through the
[validation workflow](.github/workflows/validate.yml).

## Publish

The Worker and its static assets are published together by
[the deploy workflow](.github/workflows/deploy.yml). Merging to `main` deploys
automatically: the workflow validates the revision, confirms the maintainer
authorization, checks that the existing Worker identity is preserved, deploys,
and then verifies the production identity and health.

Production reuses the existing `quran` Worker, so the reader stays on the same
hostname. The retired sync Durable Object and its stored data are deleted by the
`v2` migration the next time the Worker is deployed.

Pull requests are validated only, and the reader is never published from a fork.


## Sources

The supplied translation file includes its original source and attribution.
English: Hilali & Khan, by Muhammad Taqi-ud-Din al-Hilali and Muhammad Muhsin
Khan. Source:
[Tanzil translations](https://tanzil.net/trans/). The file remains unchanged;
the translator's rights and terms continue to apply.

Chapter metadata: copyright © 2008–2009 Tanzil.info, licensed under
[Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/).
