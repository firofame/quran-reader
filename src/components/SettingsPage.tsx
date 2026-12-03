import { Icon } from "./Icon";
import { PRAYERS } from "../lib/reading-data";
import type { PrayerId, PrayerTimes, ScheduledPrayer } from "../lib/reading-data";

interface SettingsPageProps {
	schedule: readonly ScheduledPrayer[];
	remindersEnabled: boolean;
	onPrayerTimeChange: (prayerId: PrayerId, field: keyof PrayerTimes, time: string) => void;
	onRemindersChange: (enabled: boolean) => void;
	onBack: () => void;
}

export function SettingsPage({ schedule, remindersEnabled, onPrayerTimeChange, onRemindersChange, onBack }: SettingsPageProps) {
	return (
		<section id="settings-page" className="secondary-page">
			<button type="button" className="back-button" onClick={onBack}>
				<Icon name="left" />
				Back to reading
			</button>
			<header className="page-heading">
				<span className="eyebrow">MAKE IT YOURS</span>
				<h1>Settings</h1>
				<p>Choose a pace and a reading setup that feels sustainable.</p>
			</header>
			<section className="page-card">
				<div className="card-heading-row">
					<div>
						<h2>Daily prayers</h2>
						<p>The five daily prayers, with their adhan and iqama times. Times follow your device’s local time.</p>
					</div>
				</div>
				<div id="prayer-editor" className="prayer-editor">
					<div className="prayer-editor-head">
						<span>Prayer</span>
						<span>Adhan</span>
						<span>Iqama</span>
					</div>
					{PRAYERS.map(({ id }) => schedule.find(prayer => prayer.id === id)!).map(prayer => (
						<div key={prayer.id} className="prayer-editor-row" data-prayer-id={prayer.id}>
							<span className="prayer-editor-name">{prayer.name}</span>
							<input
								type="time"
								value={prayer.adhan}
								aria-label={`${prayer.name} adhan time`}
								onChange={event => onPrayerTimeChange(prayer.id, "adhan", event.target.value)}
							/>
							<input
								type="time"
								value={prayer.iqama}
								aria-label={`${prayer.name} iqama time`}
								onChange={event => onPrayerTimeChange(prayer.id, "iqama", event.target.value)}
							/>
						</div>
					))}
				</div>
				<label className="setting-check">
					<input
						id="reminders-setting"
						type="checkbox"
						checked={remindersEnabled}
						onChange={event => onRemindersChange(event.target.checked)}
					/>
					Browser reminders 5 minutes before the iqama, and for one ruku after the prayer
				</label>
				<p className="muted-copy">Browser reminders only fire while the browser is running.</p>
			</section>
		</section>
	);
}
