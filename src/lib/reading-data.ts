import type { Chapter, Position } from "./reader";
import type { QuranMetadata } from "./quran-data";

export const READER_SCHEMA_VERSION = 12;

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
	/** Recent rukus, enough for the prayer that is due. */
	rukuReads: RukuRead[];
	/** The current run of days with at least one ruku, or null before the first. */
	streak: ReadingStreak | null;
	settings: ReadingSettings;
}

/** A run of consecutive local days, each a `YYYY-MM-DD` key. */
export interface ReadingStreak {
	start: string;
	last: string;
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
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The local calendar day of a date, as `YYYY-MM-DD`. */
export function dayKey(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole days from one day key to another; rounding absorbs daylight saving. */
function daysBetween(from: string, to: string): number {
	const [fy, fm, fd] = from.split("-").map(Number);
	const [ty, tm, td] = to.split("-").map(Number);
	return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / 864e5);
}

/** Extends the streak with a read on `day`, or starts a new one after a gap. */
function extendStreak(streak: ReadingStreak | null, day: string): ReadingStreak {
	if (!streak) return { start: day, last: day };
	const gap = daysBetween(streak.last, day);
	if (gap <= 0) return streak;
	return gap === 1 ? { start: streak.start, last: day } : { start: day, last: day };
}

function cleanStreak(value: unknown, reads: readonly RukuRead[]): ReadingStreak | null {
	if (isObject(value) && typeof value.start === "string" && typeof value.last === "string"
		&& DAY_KEY.test(value.start) && DAY_KEY.test(value.last) && daysBetween(value.start, value.last) >= 0) {
		return { start: value.start, last: value.last };
	}
	// Saved before streaks existed: rebuild what the recent reads show.
	return [...reads].sort((a, b) => a.at - b.at).reduce<ReadingStreak | null>((streak, read) => extendStreak(streak, dayKey(new Date(read.at))), null);
}
export function createDefaultReadingData(): ReadingData {
	return {
		version: READER_SCHEMA_VERSION,
		rukuReads: [],
		streak: null,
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
		streak: cleanStreak(raw.streak, rukuReads),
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

export interface StreakStats {
	/** Consecutive days with at least one ruku, counting today once read. */
	days: number;
	readToday: boolean;
}

/** The streak still counts until a whole day passes without a ruku. */
export function getStreakStats(readingData: ReadingData, date = new Date()): StreakStats {
	const { streak } = readingData;
	if (!streak) return { days: 0, readToday: false };
	// A clock moved back (travel west, a corrected time) counts as the same day.
	const sinceLast = Math.max(0, daysBetween(streak.last, dayKey(date)));
	if (sinceLast > 1) return { days: 0, readToday: false };
	return { days: daysBetween(streak.start, streak.last) + 1, readToday: sinceLast === 0 };
}

export function recordRukuCompletion(readingData: ReadingData, ruku: Ruku, date = new Date()): ReadingData {
	const now = date.getTime();
	return {
		...readingData,
		rukuReads: [...readingData.rukuReads.filter(read => read.at > now - KEEP_READS_MS), { rukuId: ruku.id, at: now }],
		streak: extendStreak(readingData.streak, dayKey(date)),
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
