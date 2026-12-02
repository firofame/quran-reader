import { getRukuIndex } from "./reading-data";
import type { Ruku } from "./reading-data";
import { createChapters } from "./reader";
import type { Chapter } from "./reader";
import { QuranData } from "./quran-data";

export const chapters: Chapter[] = createChapters(QuranData.Sura);
export const rukus: Ruku[] = getRukuIndex(QuranData, chapters);
