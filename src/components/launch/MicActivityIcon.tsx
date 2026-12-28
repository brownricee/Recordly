import { MicrophoneIcon, MicrophoneSlashIcon } from "@/components/ui/icons";
import { useScopedT } from "@/contexts/I18nContext";
import { useAudioLevelMeter } from "@/hooks/useAudioLevelMeter";

// A quiet room reads about 9 on the 0-100 meter and brushes 20. Speech reads well above that.
const SILENCE_LEVEL = 22;
const LOUD_LEVEL = 50;
// The capsule starts this far up the glyph, so any sound must fill past the stand.
const CAPSULE_BASE_PERCENT = 33;

function getFillPercent(level: number) {
	if (level <= SILENCE_LEVEL) return 0;
	const loudness = Math.min(1, (level - SILENCE_LEVEL) / (LOUD_LEVEL - SILENCE_LEVEL));
	return Math.round(CAPSULE_BASE_PERCENT + loudness * (100 - CAPSULE_BASE_PERCENT));
}

export function MicActivityIcon({
	enabled,
	paused,
	deviceId,
}: {
	enabled: boolean;
	paused: boolean;
	deviceId?: string;
}) {
	const t = useScopedT("launch");
	const { level, status } = useAudioLevelMeter({
		enabled,
		deviceId,
		unprocessed: true,
	});
	const active = enabled && status !== "unavailable";

	return (
		<span
			role="img"
			aria-label={t("recording.settingValue", "{{setting}}: {{value}}", {
				setting: t("recording.microphone"),
				value: t(active ? "recording.on" : "recording.off"),
			})}
			className="relative grid size-9 shrink-0 place-items-center text-muted-foreground"
		>
			{active ? (
				<>
					<MicrophoneIcon className="col-start-1 row-start-1 size-5" />
					<MicrophoneIcon
						weight="fill"
						data-mic-fill
						className="col-start-1 row-start-1 size-5 text-accent"
						style={{
							clipPath: `inset(${100 - (paused ? 0 : getFillPercent(level))}% 0 0 0)`,
						}}
					/>
				</>
			) : (
				<MicrophoneSlashIcon className="size-5" />
			)}
		</span>
	);
}
