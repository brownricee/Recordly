import { expect, type Page, test } from "@playwright/test";
import { installDesktopBridge, installDesktopBridgeOverrides } from "./bridge";

type MicSetup = { microphoneEnabled: boolean; microphoneFails?: boolean };

async function startRecording(page: Page, setup: MicSetup) {
	await installDesktopBridge(page);
	await installDesktopBridgeOverrides(
		page,
		({ microphoneEnabled, microphoneFails }: MicSetup) => {
			navigator.mediaDevices.enumerateDevices = async () =>
				[
					{ kind: "audioinput", deviceId: "usb-mic", label: "USB microphone" },
				] as MediaDeviceInfo[];
			navigator.mediaDevices.getUserMedia = async (constraints) => {
				document.documentElement.dataset.micConstraints = JSON.stringify(
					constraints?.audio,
				);
				if (microphoneFails) throw new DOMException("Denied", "NotAllowedError");
				const context = new AudioContext();
				const voice = context.createOscillator();
				const volume = context.createGain();
				volume.gain.value = 0;
				window.addEventListener("test:mic-volume", (event) => {
					volume.gain.value = (event as CustomEvent<number>).detail;
				});
				const output = context.createMediaStreamDestination();
				voice.connect(volume).connect(output);
				voice.start();
				return output.stream;
			};
			Object.assign(window.electronAPI, {
				getPlatform: async () => "win32",
				getSelectedSource: async () => ({ id: "screen:1:0", name: "Display" }),
				getCountdownDelay: async () => ({ success: true, delay: 0 }),
				getRecordingPreferences: async () => ({
					success: true,
					microphoneEnabled,
					microphoneDeviceId: "usb-mic",
					systemAudioEnabled: false,
					webcamEnabled: false,
				}),
				isNativeWindowsCaptureAvailable: async () => ({ available: true }),
				startNativeScreenRecording: async () => ({ success: true }),
				pauseNativeScreenRecording: async () => ({ success: true }),
				resumeNativeScreenRecording: async () => ({ success: true }),
			});
		},
		setup,
	);
	await page.goto("/?windowType=hud-overlay");
	await page.getByRole("button", { name: "Record", exact: true }).click();
	const controls = page.getByRole("group", { name: "Recording controls", exact: true });
	await expect(controls).toBeVisible();
	return controls;
}

const setVolume = (page: Page, volume: number) =>
	page.evaluate(
		(detail) => window.dispatchEvent(new CustomEvent("test:mic-volume", { detail })),
		volume,
	);
const EMPTY = "inset(100% 0px 0px)";

test("microphone icon follows the voice and rests when silent or paused", async ({ page }) => {
	const controls = await startRecording(page, { microphoneEnabled: true });
	await expect(controls.getByRole("img", { name: "Microphone: On" })).toBeVisible();
	const fill = controls.locator("[data-mic-fill]");
	await expect(fill).toHaveCSS("clip-path", EMPTY);

	await setVolume(page, 0.8);
	await expect(fill).not.toHaveCSS("clip-path", EMPTY);
	// Faint room noise, about -70 dBFS, must not look like speech.
	await setVolume(page, 0.0004);
	await expect(fill).toHaveCSS("clip-path", EMPTY);

	await setVolume(page, 0.8);
	await expect(fill).not.toHaveCSS("clip-path", EMPTY);
	await controls.getByRole("button", { name: "Pause", exact: true }).click();
	await expect(fill).toHaveCSS("clip-path", EMPTY);
	await controls.getByRole("button", { name: "Resume", exact: true }).click();
	await expect(fill).not.toHaveCSS("clip-path", EMPTY);

	// Gain control would change the system microphone volume under the live recording.
	const constraints = await page.locator("html").getAttribute("data-mic-constraints");
	expect(JSON.parse(constraints ?? "")).toMatchObject({
		deviceId: { exact: "usb-mic" },
		autoGainControl: false,
	});
});

test("microphone icon is off, and the microphone stays closed, when it is not recorded", async ({
	page,
}) => {
	const controls = await startRecording(page, { microphoneEnabled: false });
	await expect(controls.getByRole("img", { name: "Microphone: Off" })).toBeVisible();
	await expect(controls.locator("[data-mic-fill]")).toHaveCount(0);
	await expect(page.locator("html")).not.toHaveAttribute("data-mic-constraints");
});

test("microphone icon is off when the microphone cannot be opened", async ({ page }) => {
	const controls = await startRecording(page, { microphoneEnabled: true, microphoneFails: true });
	const off = controls.getByRole("img", { name: "Microphone: Off" });
	await expect(off).toBeVisible();
	await controls.getByRole("button", { name: "Pause", exact: true }).click();
	await expect(off).toBeVisible();
});
