import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createChapters, parseTranslation } from "../../src/lib/reader";
import {
	createDefaultReadingData,
	DEFAULT_PRAYER_TIMES,
	formatCountdown,
	getNextPrayerMoment,
	getNextPrayerReminder,
	getPrayerSchedule,
	getRukuIndex,
	getStreakStats,
	getRukuDue,
	normalizeReadingData,
	PRAYERS,
	READER_SCHEMA_VERSION,
	recordRukuCompletion,
	setPrayerTime,
} from "../../src/lib/reading-data";
import type { ReadingData } from "../../src/lib/reading-data";
import { QuranData } from "../../src/lib/quran-data";

const data = QuranData;
const chapters = createChapters(data.Sura);
const rukus = getRukuIndex(data, chapters);
const NOW = new Date(2026, 10, 12, 9).getTime();
/** Data as versions before 12 saved it, with every prayer time written out. */
const legacy = (prayerTimes: unknown) => normalizeReadingData({ version: 11, settings: { prayerTimes } }, NOW);
const timesOf = (reading: ReadingData) => Object.fromEntries(getPrayerSchedule(reading).map(({ id, adhan, iqama }) => [id, { adhan, iqama }]));

describe("Tanzil metadata", () => {
	it("uses the 556 ruku convention with 40 rukus in Al-Baqarah", () => {
		const counts = Array(114).fill(0);
		for (const ruku of rukus) counts[ruku.chapter - 1]++;
		const bundledCounts = data.Sura.slice(1, 115).map(row => row[3]);
		expect(rukus.length).toBe(556);
		expect(counts.reduce((total, count) => total + count, 0)).toBe(556);
		expect(counts).toEqual(bundledCounts);
		expect(counts[1]).toBe(40);
		expect(rukus[0].start).toEqual({ chapter: 1, verse: 1 });
		expect(rukus[0].end).toEqual({ chapter: 1, verse: 7 });
		expect(rukus[1].end).toEqual({ chapter: 2, verse: 7 });
		expect(rukus.at(-1)!.end).toEqual({ chapter: 114, verse: 6 });
	});
});

describe("reading history", () => {
	it("counts consecutive days with a ruku and keeps the streak until a whole day is missed", () => {
		const day = (date: number, hour = 9) => new Date(2026, 10, date, hour);
		let reading = createDefaultReadingData();
		expect(getStreakStats(reading, day(10))).toEqual({ days: 0, readToday: false });

		reading = recordRukuCompletion(reading, rukus[0], day(10, 23));
		reading = recordRukuCompletion(reading, rukus[1], day(11, 0));
		reading = recordRukuCompletion(reading, rukus[2], day(11, 20));
		expect(getStreakStats(reading, day(11, 21))).toEqual({ days: 2, readToday: true });
		expect(getStreakStats(reading, day(12, 23))).toEqual({ days: 2, readToday: false });
		expect(getStreakStats(reading, day(13, 0))).toEqual({ days: 0, readToday: false });

		reading = recordRukuCompletion(reading, rukus[3], day(12));
		expect(getStreakStats(reading, day(12))).toEqual({ days: 3, readToday: true });
		reading = recordRukuCompletion(reading, rukus[4], day(15));
		expect(getStreakStats(reading, day(15))).toEqual({ days: 1, readToday: true });
		expect(getStreakStats(reading, day(14, 23))).toEqual({ days: 1, readToday: true });
	});

	it("keeps the streak past the week of saved reads, and rebuilds it for data saved without one", () => {
		let reading = createDefaultReadingData();
		for (let date = 1; date <= 20; date++) reading = recordRukuCompletion(reading, rukus[0], new Date(2026, 10, date, 8));
		const reloaded = normalizeReadingData(JSON.parse(JSON.stringify(reading)), new Date(2026, 10, 20, 9).getTime());
		expect(getStreakStats(reloaded, new Date(2026, 10, 20, 9)).days).toBe(20);

		const { streak: _, ...withoutStreak } = reading;
		const rebuilt = normalizeReadingData(JSON.parse(JSON.stringify(withoutStreak)), new Date(2026, 10, 20, 9).getTime());
		expect(rebuilt.streak).toEqual({ start: "2026-11-14", last: "2026-11-20" });
	});

	it("keeps only the last week of finished rukus", () => {
		let reading = createDefaultReadingData();
		reading = recordRukuCompletion(reading, rukus[0], new Date(2026, 10, 1));
		reading = recordRukuCompletion(reading, rukus[1], new Date(2026, 10, 7));
		reading = recordRukuCompletion(reading, rukus[2], new Date(2026, 10, 10));
		expect(reading.rukuReads.map(read => read.rukuId)).toEqual([2, 3]);
		const reloaded = normalizeReadingData(JSON.parse(JSON.stringify(reading)), new Date(2026, 10, 15).getTime());
		expect(reloaded.rukuReads.map(read => read.rukuId)).toEqual([3]);
	});

	it("migrates the recent ruku sessions of earlier versions and drops everything else", () => {
		const at = (day: number, hour: number) => new Date(2026, 10, day, hour).getTime();
		const migrated = normalizeReadingData(
			{
				version: 11,
				completedRukuIds: [1, 2],
				verseReadKeys: ["1:1"],
				totals: { rukuRead: 9, verseRead: 1, readingDays: 2 },
				activityByDay: { "2026-11-12": { active: true, rukuIds: [1], rukuCompletions: 1 } },
				sessions: [
					{ date: "2026-10-01", rukuId: 7, completedAt: at(1, 8) - 40 * 864e5 },
					{ date: "2026-11-12", rukuId: 1, mode: "deep", completedAt: at(12, 6) },
					{ date: "2026-11-12", rukuId: 2, completedAt: 0 },
					{ date: "2026-11-12", rukuId: "x", completedAt: at(12, 7) },
				],
				settings: { dailyTarget: 50, remindersEnabled: true, shortcutsSeen: true, anchors: [] },
			},
			NOW,
		);
		expect(migrated).toEqual({
			version: READER_SCHEMA_VERSION,
			rukuReads: [{ rukuId: 1, at: at(12, 6) }],
			streak: { start: "2026-11-12", last: "2026-11-12" },
			settings: { prayerTimes: {}, remindersEnabled: true, shortcutsSeen: true },
		});
		expect(getStreakStats(migrated, new Date(NOW))).toEqual({ days: 1, readToday: true });
		expect(normalizeReadingData(JSON.parse(JSON.stringify(migrated)), NOW)).toEqual(migrated);
		expect(normalizeReadingData(null)).toEqual(createDefaultReadingData());
	});
});

describe("prayer times", () => {
	it("lists the five daily prayers with their adhan and iqama times", () => {
		expect(PRAYERS.map(prayer => prayer.name)).toEqual(["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]);
		expect(DEFAULT_PRAYER_TIMES).toEqual({
			fajr: { adhan: "05:05", iqama: "05:50" },
			dhuhr: { adhan: "12:18", iqama: "13:15" },
			asr: { adhan: "15:39", iqama: "17:00" },
			maghrib: { adhan: "18:07", iqama: "18:10" },
			isha: { adhan: "19:27", iqama: "19:42" },
		});
		expect(timesOf(createDefaultReadingData())).toEqual(DEFAULT_PRAYER_TIMES);
	});

	it("saves only the times changed by hand, so the others follow the defaults", () => {
		let overrides = setPrayerTime({}, "fajr", "adhan", "04:45");
		overrides = setPrayerTime(overrides, "isha", "iqama", "19:38");
		expect(overrides).toEqual({ fajr: { adhan: "04:45" }, isha: { iqama: "19:38" } });
		const reading = { ...createDefaultReadingData(), settings: { ...createDefaultReadingData().settings, prayerTimes: overrides } };
		expect(timesOf(reading).fajr).toEqual({ adhan: "04:45", iqama: DEFAULT_PRAYER_TIMES.fajr.iqama });
		// A time that matches an older default is still kept once it is saved.
		expect(normalizeReadingData(JSON.parse(JSON.stringify(reading)), NOW).settings.prayerTimes).toEqual(overrides);
		// Setting a time back to its default follows the defaults again.
		expect(setPrayerTime(overrides, "fajr", "adhan", DEFAULT_PRAYER_TIMES.fajr.adhan)).toEqual({ isha: { iqama: "19:38" } });
	});

	it("drops saved times that are not valid times of day", () => {
		const reading = normalizeReadingData({ version: READER_SCHEMA_VERSION, settings: { prayerTimes: { dhuhr: { adhan: "13:05", iqama: "not-a-time" }, asr: "16:00", nope: { adhan: "01:00" } } } });
		expect(reading.settings.prayerTimes).toEqual({ dhuhr: { adhan: "13:05" } });
	});

	it("keeps custom times saved by earlier versions and lets their old defaults follow the current ones", () => {
		const migrated = legacy({
			fajr: { adhan: "04:58", iqama: "05:43" },
			dhuhr: { adhan: "12:11", iqama: "12:45" },
			asr: { adhan: "16:10", iqama: "17:00" },
			maghrib: { adhan: "18:03", iqama: "18:06" },
			isha: { adhan: "19:23", iqama: "20:30" },
		});
		expect(migrated.settings.prayerTimes).toEqual({ dhuhr: { iqama: "12:45" }, asr: { adhan: "16:10" } });
	});

	it("moves every set of defaults shipped before version 12 to the current defaults", () => {
		for (const times of [
			{ fajr: { adhan: "05:00", iqama: "05:45" }, dhuhr: { adhan: "12:12", iqama: "12:27" }, asr: { adhan: "15:34", iqama: "17:00" }, maghrib: { adhan: "18:03", iqama: "18:06" }, isha: { adhan: "19:23", iqama: "19:38" } },
			{ fajr: { adhan: "05:02", iqama: "05:47" }, dhuhr: { adhan: "12:13", iqama: "13:15" }, asr: { adhan: "15:35", iqama: "17:00" }, maghrib: { adhan: "18:04", iqama: "18:07" }, isha: { adhan: "19:24", iqama: "19:39" } },
			{ fajr: { adhan: "05:02", iqama: "05:47" }, dhuhr: { adhan: "12:14", iqama: "13:15" }, asr: { adhan: "15:36", iqama: "17:00" }, maghrib: { adhan: "18:05", iqama: "18:08" }, isha: { adhan: "19:25", iqama: "19:40" } },
		]) {
			expect(timesOf(legacy(times))).toEqual(DEFAULT_PRAYER_TIMES);
		}
	});

	it("keeps a time saved before version 12 that matches only a later default", () => {
		const migrated = legacy({ fajr: { adhan: "05:04", iqama: "05:47" }, isha: { adhan: DEFAULT_PRAYER_TIMES.isha.adhan, iqama: "19:40" } });
		expect(migrated.settings.prayerTimes).toEqual({ fajr: { adhan: "05:04" }, isha: { adhan: DEFAULT_PRAYER_TIMES.isha.adhan } });
	});

	it("orders the prayers by their adhan times for the day", () => {
		const reading = createDefaultReadingData();
		const schedule = getPrayerSchedule(reading);
		expect(schedule.map(prayer => prayer.id)).toEqual(["fajr", "dhuhr", "asr", "maghrib", "isha"]);
		expect(schedule[0]).toEqual({ id: "fajr", name: "Fajr", adhan: "05:05", iqama: "05:50" });

		const moved = {
			...reading,
			settings: { ...reading.settings, prayerTimes: { fajr: { adhan: "21:00", iqama: "21:05" } } },
		};
		expect(getPrayerSchedule(moved).map(prayer => prayer.id)).toEqual(["dhuhr", "asr", "maghrib", "isha", "fajr"]);
	});

	it("counts down to the next adhan or iqama", () => {
		const prayers = getPrayerSchedule(createDefaultReadingData());
		const beforeFajr = new Date(2026, 10, 12, 4, 0);
		const next = getNextPrayerMoment(prayers, beforeFajr);
		expect(next?.kind).toBe("adhan");
		expect(next?.name).toBe("Fajr");
		expect(new Date(next!.at).getHours()).toBe(5);
		expect(new Date(next!.at).getMinutes()).toBe(5);

		// Between the adhan and the iqama the countdown waits for the iqama.
		const between = getNextPrayerMoment(prayers, new Date(2026, 10, 12, 5, 5));
		expect(between?.kind).toBe("iqama");
		expect(between?.name).toBe("Fajr");
		expect(new Date(between!.at).getHours()).toBe(5);
		expect(new Date(between!.at).getMinutes()).toBe(50);

		// A moment that has passed waits for the next day.
		const passed = getNextPrayerMoment(prayers, new Date(2026, 10, 12, 23, 0));
		expect(passed?.kind).toBe("adhan");
		expect(new Date(passed!.at).getDate()).toBe(13);
	});

	it("reminds once before the iqama and once after the prayer", () => {
		const prayers = getPrayerSchedule(createDefaultReadingData());
		const masjid = getNextPrayerReminder(prayers, new Date(2026, 10, 12, 4, 0));
		expect(masjid).toMatchObject({ id: "fajr", kind: "iqama", minutesBefore: 5, at: new Date(2026, 10, 12, 5, 45).getTime() });
		const ruku = getNextPrayerReminder(prayers, new Date(masjid!.at));
		expect(ruku).toMatchObject({ id: "fajr", kind: "ruku", at: new Date(2026, 10, 12, 6, 5).getTime() });
		expect(getNextPrayerReminder(prayers, new Date(ruku!.at))).toMatchObject({ id: "dhuhr", kind: "iqama" });
	});

	it("keeps an after-prayer reminder that crosses midnight", () => {
		const prayers = [{ id: "isha" as const, name: "Isha", adhan: "23:30", iqama: "23:50" }];
		const next = getNextPrayerReminder(prayers, new Date(2026, 10, 13, 0, 1));
		expect(next).toMatchObject({ kind: "ruku", at: new Date(2026, 10, 13, 0, 5).getTime() });
	});

	it("marks only the latest prayer's ruku as due", () => {
		const reading = createDefaultReadingData();
		expect(getRukuDue(reading, new Date(2026, 10, 12, 13, 29))?.id).toBe("fajr");
		expect(getRukuDue(reading, new Date(2026, 10, 12, 13, 30))?.id).toBe("dhuhr");
		// Isha stays due past midnight, until Fajr takes its place.
		expect(getRukuDue(reading, new Date(2026, 10, 13, 6, 4))?.id).toBe("isha");
		expect(getRukuDue(reading, new Date(2026, 10, 13, 6, 5))?.id).toBe("fajr");
	});

	it("settles a due ruku with one finished since the prayer's adhan", () => {
		const now = new Date(2026, 10, 12, 14, 0);
		const finishedAt = (hour: number, minute: number) => ({
			...createDefaultReadingData(),
			rukuReads: [{ rukuId: 1, at: new Date(2026, 10, 12, hour, minute).getTime() }],
		});
		expect(getRukuDue(finishedAt(12, 12), now)?.id).toBe("dhuhr");
		expect(getRukuDue(finishedAt(12, 20), now)).toBeNull();
		expect(getRukuDue(finishedAt(12, 50), now)).toBeNull();
		expect(getRukuDue(finishedAt(12, 50), new Date(2026, 10, 12, 17, 15))?.id).toBe("asr");
	});

	it("handles an iqama after midnight", () => {
		const base = createDefaultReadingData();
		const reading = {
			...base,
			settings: { ...base.settings, prayerTimes: { isha: { adhan: "23:40", iqama: "00:10" } } },
			rukuReads: [{ rukuId: 1, at: new Date(2026, 10, 12, 23, 45).getTime() }],
		};
		expect(getRukuDue(reading, new Date(2026, 10, 13, 0, 30))).toBeNull();
		expect(getRukuDue({ ...reading, rukuReads: [] }, new Date(2026, 10, 13, 0, 30))?.id).toBe("isha");
	});

	it("formats a countdown as minutes, seconds, and hours", () => {
		expect(formatCountdown(38 * 60 * 1000 + 12 * 1000)).toBe("38:12");
		expect(formatCountdown(3 * 60 * 1000 + 5 * 1000)).toBe("03:05");
		expect(formatCountdown(2 * 60 * 60 * 1000 + 15 * 60 * 1000)).toBe("2:15:00");
		expect(formatCountdown(-1000)).toBe("00:00");
	});
});

describe("bundled English text", () => {
	it("parses as 6,236 unchanged verse rows", async () => {
		const source = await readFile(fileURLToPath(new URL("../../public/en.hilali.txt", import.meta.url).href), "utf8");
		const parsed = parseTranslation(source, chapters);
		expect(parsed.flat().length).toBe(6236);
		expect(parsed[0][0].text).toMatch(/^In the Name of Allah/);
	});
});
