import { useEffect, useRef, useState } from "react";

import { capture, problemOf } from "@/call/capture";
import { type Device, useSettings } from "@/settings/settings";

/**
 * What `source` picks up while this is on the page: `live`, if the call already
 * uses it, and otherwise what is captured for this, anew when `chosen` changes,
 * and let go of afterwards.
 */
export function useTrack(source: "camera" | "mic", chosen: string, live: MediaStreamTrack | undefined) {
  const [own, setOwn] = useState<MediaStreamTrack>();
  const [problem, setProblem] = useState("");
  const inCall = live !== undefined;

  useEffect(() => {
    if (inCall) return;
    let gone = false;
    let track: MediaStreamTrack | undefined;
    setProblem("");
    capture(source).then(
      (stream) => {
        [track] = stream.getTracks();
        if (gone) track?.stop();
        else setOwn(track);
      },
      (error: unknown) => {
        if (!gone) setProblem(problemOf(source, error).description);
      },
    );
    return () => {
      gone = true;
      track?.stop();
      setOwn(undefined);
    };
  }, [source, chosen, inCall]);

  return { track: live ?? own, problem };
}

const KINDS = { camera: "videoinput", mic: "audioinput", speaker: "audiooutput" } as const;

/** Browsers name devices only once the page has used one: look again with each `track`. */
export function useDevices(which: Device, track: MediaStreamTrack | undefined) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    // Absent on a page without HTTPS.
    if (navigator.mediaDevices === undefined) return;
    let gone = false;
    const look = async () => {
      const all = await navigator.mediaDevices.enumerateDevices();
      // Chromium lists the system's choices a second time under these two.
      const named = all.filter(({ kind, deviceId, label }) => kind === KINDS[which] && deviceId !== "" && label !== "");
      if (!gone) setDevices(named.filter(({ deviceId }) => deviceId !== "default" && deviceId !== "communications"));
    };
    void look();
    navigator.mediaDevices.addEventListener("devicechange", look);
    return () => {
      gone = true;
      navigator.mediaDevices.removeEventListener("devicechange", look);
    };
  }, [which, track]);

  return devices;
}

/** Plays `track` to whoever sits here, on the speaker they chose. */
export function useMonitor(track: MediaStreamTrack | undefined) {
  const audio = useRef<HTMLAudioElement>(null);
  const { speaker } = useSettings();

  useEffect(() => {
    const element = audio.current;
    if (element === null) return;
    // An unplugged one is refused, and the sound stays where it was.
    if ("setSinkId" in element) element.setSinkId(speaker).catch(() => undefined);
    element.srcObject = track ? new MediaStream([track]) : null;
  }, [track, speaker]);

  return audio;
}

/** How loud `track` is, from 0 to 100. */
export function useLevel(track: MediaStreamTrack | undefined): number {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (track === undefined) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    const look = () => {
      analyser.getFloatTimeDomainData(samples);
      const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
      setLevel(Math.min(100, Math.round(Math.sqrt(power) * 400)));
      frame = requestAnimationFrame(look);
    };
    look();
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
      setLevel(0);
    };
  }, [track]);

  return level;
}
