import type { StreakStats } from "../lib/reading-data";

export interface PrayerCountdown {
	name: string;
	kind: string;
	remaining: string;
}

interface DailyPanelProps {
	streak: StreakStats;
	countdown: PrayerCountdown | null;
	rukuProgress: { value: number; max: number } | null;
}

export function DailyPanel({ streak, countdown, rukuProgress }: DailyPanelProps) {
	return (
		<section id="daily-panel" className="daily-panel" aria-label="Reading progress">
			<div className="daily-panel-main">
				<div className="daily-panel-copy">
					<span id="streak-progress" className="streak-progress">
						{streak.days === 0 ? "Read one ruku to start a streak" : `${streak.days}-day streak`}
					</span>
					{streak.days > 0 && (
						<span id="streak-status" className={streak.readToday ? "streak-status streak-status-done" : "streak-status"}>
							{streak.readToday ? "Read today" : "One ruku today keeps it going"}
						</span>
					)}
				</div>
				{countdown && (
					<div id="prayer-countdown" className="prayer-countdown">
						<span className="prayer-countdown-name">{countdown.name}</span>
						<span className="prayer-countdown-detail">{countdown.kind} in</span>
						<span className="prayer-countdown-time">{countdown.remaining}</span>
					</div>
				)}
			</div>
			<progress
				id="ruku-progress"
				className="ruku-progress"
				max={rukuProgress?.max ?? 7}
				value={rukuProgress?.value ?? 1}
				aria-label="Ruku reading progress"
				hidden={!rukuProgress}
			/>
		</section>
	);
}
