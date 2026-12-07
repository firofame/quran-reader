import type { Chapter, Position } from "./reader";
import type { QuranMetadata } from "./quran-data";

export const READER_SCHEMA_VERSION = 12;
export const DAILY_TARGET = 5;

export type PrayerId = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export interface Prayer {
	id: PrayerId;
	name: string;
}

/** The five daily prayers, in the order they follow each other. */
export const PRAYERS: Prayer[] = [
	{ id: "fajr", name: "Fajr" },
	{ id: "dhuhr", name: "Dhuhr" },
	{ id: "asr", name: "Asr" },
	{ id: "maghrib", name: "Maghrib" },
	{ id: "isha", name: "Isha" },
];

export interface PrayerTimes {
	adhan: string;
	iqama: string;
}

/** A prayer with the adhan and iqama times in effect for it. */
export interface ScheduledPrayer extends Prayer, PrayerTimes {}

export interface PrayerMoment extends ScheduledPrayer {
	kind: "adhan" | "iqama" | "ruku";
	at: number;
	/** Minutes before the iqama for a reminder; 0 for every other moment. */
	minutesBefore: number;
}

/**
 * The adhan and iqama times of the prayers. Only the times changed in
 * Settings are saved, so a change here reaches every other time.
 */
export const DEFAULT_PRAYER_TIMES: Record<PrayerId, PrayerTimes> = {
	fajr: { adhan: "05:05", iqama: "05:50" },
	dhuhr: { adhan: "12:18", iqama: "13:15" },
	asr: { adhan: "15:39", iqama: "17:00" },
	maghrib: { adhan: "18:07", iqama: "18:10" },
	isha: { adhan: "19:27", iqama: "19:42" },
};

/** The times changed in Settings; every other time follows the defaults. */
export type PrayerOverrides = Partial<Record<PrayerId, Partial<PrayerTimes>>>;

/** One ruku finished: which one, and when. */
export interface RukuRead {
	rukuId: number;
	at: number;
}

export interface ReadingSettings {
	prayerTimes: PrayerOverrides;
	remindersEnabled: boolean;
	shortcutsSeen: boolean;
}

export interface ReadingData {
	version: number;
	/** Recent rukus, enough for today's count and the prayer that is due. */
	rukuReads: RukuRead[];
	settings: ReadingSettings;
}

export interface Ruku {
	id: number;
	chapter: number;
	start: Position;
	end: Position;
}

/** Ruku reads older than this are dropped: nothing looks further back. */
const KEEP_READS_MS = 7 * 24 * 60 * 60 * 1000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function createDefaultReadingData(): ReadingData {
	return {
		version: READER_SCHEMA_VERSION,
		rukuReads: [],
		settings: { prayerTimes: {}, remindersEnabled: false, shortcutsSeen: false },
	};
}

function isObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function validTime(value: unknown): value is string {
	return typeof value === "string" && TIME.test(value);
}

function validRukuId(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function validTimestamp(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/**
 * The default times shipped before version 12, which saved every time. A
 * time still equal to one of these was never changed by hand. Only used to
 * migrate data saved before version 12.
 */
const SHIPPED_PRAYER_TIMES: Record<PrayerId, PrayerTimes>[] = [
	DEFAULT_PRAYER_TIMES,
	{
		fajr: { adhan: "04:58", iqama: "05:43" },
		dhuhr: { adhan: "12:11", iqama: "13:15" },
		asr: { adhan: "15:32", iqama: "17:00" },
		maghrib: { adhan: "18:03", iqama: "18:06" },
		isha: { adhan: "19:23", iqama: "20:30" },
	},
	{
		fajr: { adhan: "05:00", iqama: "05:45" },
		dhuhr: { adhan: "12:12", iqama: "12:27" },
		asr: { adhan: "15:34", iqama: "17:00" },
		maghrib: { adhan: "18:03", iqama: "18:06" },
		isha: { adhan: "19:23", iqama: "19:38" },
	},
	{
		fajr: { adhan: "05:02", iqama: "05:47" },
		dhuhr: { adhan: "12:13", iqama: "13:15" },
		asr: { adhan: "15:35", iqama: "17:00" },
		maghrib: { adhan: "18:04", iqama: "18:07" },
		isha: { adhan: "19:24", iqama: "19:39" },
	},
	{
		fajr: { adhan: "05:02", iqama: "05:47" },
		dhuhr: { adhan: "12:14", iqama: "13:15" },
		asr: { adhan: "15:36", iqama: "17:00" },
		maghrib: { adhan: "18:05", iqama: "18:08" },
		isha: { adhan: "19:25", iqama: "19:40" },
	},
	{
		fajr: { adhan: "05:04", iqama: "05:49" },
		dhuhr: { adhan: "12:17", iqama: "13:15" },
		asr: { adhan: "15:37", iqama: "17:00" },
		maghrib: { adhan: "18:06", iqama: "18:09" },
		isha: { adhan: "19:26", iqama: "19:41" },
	},
];

function cleanOverrides(value: unknown, legacy: boolean): PrayerOverrides {
	const overrides: PrayerOverrides = {};
	if (!isObject(value)) return overrides;
	for (const { id } of PRAYERS) {
		const saved = value[id];
		if (!isObject(saved)) continue;
		for (const field of ["adhan", "iqama"] as const) {
			const time = saved[field];
			if (!validTime(time)) continue;
			if (legacy && SHIPPED_PRAYER_TIMES.some(times => times[id][field] === time)) continue;
			overrides[id] = { ...overrides[id], [field]: time };
		}
	}
	return overrides;
}

/** Validates saved reading data, and migrates what versions before 12 saved. */
export function normalizeReadingData(raw: unknown, now = Date.now()): ReadingData {
	if (!isObject(raw)) return createDefaultReadingData();
	const legacy = raw.version !== READER_SCHEMA_VERSION;
	const settings = isObject(raw.settings) ? raw.settings : {};
	const saved = legacy ? raw.sessions : raw.rukuReads;
	const rukuReads = (Array.isArray(saved) ? saved : []).flatMap(read => {
		if (!isObject(read)) return [];
		const at = legacy ? read.completedAt : read.at;
		return validRukuId(read.rukuId) && validTimestamp(at) && at > now - KEEP_READS_MS
			? [{ rukuId: read.rukuId, at }]
			: [];
	});
	return {
		version: READER_SCHEMA_VERSION,
		rukuReads,
		settings: {
			prayerTimes: cleanOverrides(settings.prayerTimes, legacy),
			remindersEnabled: Boolean(settings.remindersEnabled),
			shortcutsSeen: Boolean(settings.shortcutsSeen),
		},
	};
}

/** Saves a time changed in Settings; a time set back to its default follows the defaults again. */
export function setPrayerTime(overrides: PrayerOverrides, id: PrayerId, field: keyof PrayerTimes, time: string): PrayerOverrides {
	const prayer = { ...overrides[id], [field]: time };
	if (time === DEFAULT_PRAYER_TIMES[id][field]) delete prayer[field];
	const next = { ...overrides, [id]: prayer };
	if (Object.keys(prayer).length === 0) delete next[id];
	return next;
}

/** The five prayers in the order they occur in the day, with the times in effect. */
export function getPrayerSchedule(readingData: ReadingData): ScheduledPrayer[] {
	return PRAYERS
		.map(prayer => ({ ...prayer, ...DEFAULT_PRAYER_TIMES[prayer.id], ...readingData.settings.prayerTimes[prayer.id] }))
		.sort((left, right) => left.adhan.localeCompare(right.adhan));
}

/** `time` ("HH:MM") on the day of `date` moved by `days`, plus `minutes`. */
function timeOn(date: Date, time: string, days = 0, minutes = 0): number {
	const [hour, minute] = time.split(":").map(Number);
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, hour, minute + minutes).getTime();
}

/** The next time after `date` that the clock shows `time` plus `minutes`. */
function nextOccurrence(date: Date, time: string, minutes = 0): number {
	// Starting a day back covers an offset that crosses midnight.
	for (let days = -1; ; days++) {
		const at = timeOn(date, time, days, minutes);
		if (at > date.getTime()) return at;
	}
}

function earliest(moments: PrayerMoment[]): PrayerMoment | null {
	return moments.sort((left, right) => left.at - right.at)[0] ?? null;
}

/** The next adhan or iqama. */
export function getNextPrayerMoment(prayers: readonly ScheduledPrayer[], date = new Date()): PrayerMoment | null {
	return earliest(prayers.flatMap(prayer => (["adhan", "iqama"] as const).map(kind => (
		{ ...prayer, kind, at: nextOccurrence(date, prayer[kind]), minutesBefore: 0 }
	))));
}

/** How many minutes before each iqama the masjid reminder fires. */
export const IQAMA_REMINDER_MINUTES = 5;

/** How many minutes after each iqama the prayer's ruku becomes due. */
export const RUKU_DUE_MINUTES = 15;

/**
 * The next reminder: before an iqama, to allow time for wudu and reaching the
 * masjid, or after the prayer for its ruku.
 */
export function getNextPrayerReminder(prayers: readonly ScheduledPrayer[], date = new Date()): PrayerMoment | null {
	return earliest(prayers.flatMap(prayer => [
		{ ...prayer, kind: "iqama" as const, at: nextOccurrence(date, prayer.iqama, -IQAMA_REMINDER_MINUTES), minutesBefore: IQAMA_REMINDER_MINUTES },
		{ ...prayer, kind: "ruku" as const, at: nextOccurrence(date, prayer.iqama, RUKU_DUE_MINUTES), minutesBefore: 0 },
	]));
}

/**
 * The prayer whose ruku is waiting to be read, if any. Only the latest prayer
 * counts, so missed ones never pile up. A ruku finished at any time since that
 * prayer's adhan settles it, including one read while waiting for the iqama.
 */
export function getRukuDue(readingData: ReadingData, date = new Date()): ScheduledPrayer | null {
	let latest: { prayer: ScheduledPrayer; adhanAt: number; dueAt: number } | null = null;
	for (const prayer of getPrayerSchedule(readingData)) {
		// An iqama earlier on the clock than its adhan falls after midnight.
		const adhanDays = prayer.adhan > prayer.iqama ? -1 : 0;
		// Yesterday's Isha stays due until the Fajr ruku takes its place.
		for (const days of [0, -1]) {
			const dueAt = timeOn(date, prayer.iqama, days, RUKU_DUE_MINUTES);
			if (dueAt > date.getTime() || (latest && dueAt <= latest.dueAt)) continue;
			latest = { prayer, adhanAt: timeOn(date, prayer.adhan, days + adhanDays), dueAt };
		}
	}
	if (!latest) return null;
	const { prayer, adhanAt } = latest;
	return readingData.rukuReads.some(read => read.at >= adhanAt) ? null : prayer;
}

/** Formats a remaining duration as a countdown, such as "38:12" or "2:15:00". */
export function formatCountdown(milliseconds: number): string {
	const total = Math.max(0, Math.floor(milliseconds / 1000));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	const pad = (value: number) => String(value).padStart(2, "0");
	return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export interface TodayStats {
	target: number;
	completed: number;
	bonus: number;
	reached: boolean;
}

/** The different rukus finished since local midnight. */
export function getTodayStats(readingData: ReadingData, date = new Date()): TodayStats {
	const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
	const nextMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
	const today = new Set(readingData.rukuReads.filter(read => read.at >= midnight && read.at < nextMidnight).map(read => read.rukuId));
	const completed = today.size;
	return { target: DAILY_TARGET, completed, bonus: Math.max(0, completed - DAILY_TARGET), reached: completed >= DAILY_TARGET };
}

export function recordRukuCompletion(readingData: ReadingData, ruku: Ruku, date = new Date()): ReadingData {
	const now = date.getTime();
	return {
		...readingData,
		rukuReads: [...readingData.rukuReads.filter(read => read.at > now - KEEP_READS_MS), { rukuId: ruku.id, at: now }],
	};
}

export function getRukuIndex(data: QuranMetadata, chapters: readonly Chapter[]): Ruku[] {
	const starts = data.Ruku.slice(1);
	const lastChapter = chapters.at(-1)!;
	return starts.map(([chapter, verse], index) => {
		const next = starts[index + 1];
		const end = !next
			? { chapter: lastChapter.id, verse: lastChapter.verses }
			: next[1] > 1
				? { chapter: next[0], verse: next[1] - 1 }
				: { chapter: next[0] - 1, verse: chapters[next[0] - 2].verses };
		return { id: index + 1, chapter, start: { chapter, verse }, end };
	});
}

export function findRuku(position: Position, rukus: readonly Ruku[]): Ruku | null {
	let found: Ruku | null = null;
	for (const ruku of rukus) {
		if (ruku.start.chapter < position.chapter || (ruku.start.chapter === position.chapter && ruku.start.verse <= position.verse)) found = ruku;
		else break;
	}
	return found;
}

export function isRukuEnd(position: Position, ruku: Ruku | null): boolean {
	return Boolean(ruku && position.chapter === ruku.end.chapter && position.verse === ruku.end.verse);
}

/** How far into its ruku an ayah is: 1 at the ruku's first ayah, `max` at its last. */
export function getRukuProgress(position: Position, ruku: Ruku, chapters: readonly Chapter[]): { value: number; max: number } {
	const index = ({ chapter, verse }: Position) => chapters[chapter - 1].start + verse;
	return { value: index(position) - index(ruku.start) + 1, max: index(ruku.end) - index(ruku.start) + 1 };
}
