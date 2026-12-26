import { toast } from "sonner";

import { denoise } from "@/call/denoise";
import { type Noise, settings } from "@/settings/settings";

/** What a person turns on and off. A screen may bring its sound along. */
export type Source = "camera" | "mic" | "screen";

/** Phones have no way to share the screen from a page. */
export const canShareScreen = navigator.mediaDevices !== undefined && "getDisplayMedia" in navigator.mediaDevices;

/** Rejects if the browser gives no device, or whoever is asked for a screen picks none. */
export function capture(source: Source): Promise<MediaStream> {
  if (source === "camera") return device("video", settings().camera);
  if (source === "mic") return microphone(settings().noise);
  // The system's sound holds the others' voices, who would hear themselves. Only
  // where the browser takes this page's out of it is it offered.
  const isTakenOut = "restrictOwnAudio" in navigator.mediaDevices.getSupportedConstraints();
  const options = {
    video: true,
    audio: { restrictOwnAudio: true },
    systemAudio: isTakenOut ? "include" : "exclude",
    windowAudio: "window",
  } as DisplayMediaStreamOptions;
  return navigator.mediaDevices.getDisplayMedia(options);
}

async function microphone(noise: Noise): Promise<MediaStream> {
  // The browser's own would only blur the speech that RNNoise looks for.
  const stream = await device("audio", settings().mic, { noiseSuppression: noise === "standard" });
  const [track] = stream.getTracks();
  if (noise !== "strong" || track === undefined) return stream;
  try {
    return new MediaStream([await denoise(track)]);
  } catch (error) {
    console.warn("RNNoise did not start", error);
    toast.warning("Strong noise suppression did not start", { description: "The standard one is used instead." });
    track.stop();
    return microphone("standard");
  }
}

/** The chosen one, or without it, as when it is unplugged, the browser's own choice. */
async function device(
  kind: "video" | "audio",
  chosen: string,
  wanted: MediaTrackConstraints = {},
): Promise<MediaStream> {
  if (chosen !== "") {
    try {
      // Only `exact` counts: Chromium passes over an id that is merely wished for.
      return await navigator.mediaDevices.getUserMedia({ [kind]: { ...wanted, deviceId: { exact: chosen } } });
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "OverconstrainedError") throw error;
    }
  }
  return navigator.mediaDevices.getUserMedia({ [kind]: wanted });
}

const DID_NOT_START: Record<Source, string> = {
  camera: "The camera did not start",
  mic: "The microphone did not start",
  screen: "The screen is not shared",
};

const PROBLEMS: Record<string, string> = {
  NotFoundError: "None was found on this device.",
  NotAllowedError: "The browser does not let this page use it.",
  NotReadableError: "Another program is using it.",
};

export function problemOf(source: Source, error: unknown): { title: string; description: string } {
  const name = error instanceof Error ? error.name : "";
  return { title: DID_NOT_START[source], description: PROBLEMS[name] ?? String(error) };
}
