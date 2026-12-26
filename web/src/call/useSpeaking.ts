import { useEffect, useRef, useState } from "react";

/// Loud enough to be somebody talking rather than a room being quiet. Measured as the
/// root mean square of the samples, so one click does not count as speech.
const SPEAKING = 0.02;

/// How long a border stays lit after the sound stops. Speech has gaps in it, and a
/// frame that flickers between every word is worse than none.
const LINGER_MS = 500;

/// Who is talking. A room of muted rectangles gives no clue who just spoke, and a name
/// is not enough: the eye goes to a change, not to a label.
export function useSpeaking(sources: { key: string; track?: MediaStreamTrack }[]) {
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const frame = useRef(0);

  // The identity of the set of tracks, so a re-render with the same tracks does not
  // tear down and rebuild every analyser.
  const named = sources
    .filter((source) => source.track)
    .map((source) => `${source.key}:${source.track?.id}`)
    .join(",");

  useEffect(() => {
    const listening = sources.filter((source) => source.track);
    if (listening.length === 0) {
      setSpeaking(new Set());
      return;
    }

    const at = new AudioContext();
    const watching = listening.map((source) => {
      const stream = new MediaStream([source.track as MediaStreamTrack]);
      const reading = at.createAnalyser();
      reading.fftSize = 512;
      at.createMediaStreamSource(stream).connect(reading);
      return { key: source.key, reading, samples: new Float32Array(reading.fftSize) };
    });

    const lastHeard = new Map<string, number>();
    const look = () => {
      const now = performance.now();
      for (const one of watching) {
        one.reading.getFloatTimeDomainData(one.samples);
        let total = 0;
        for (const sample of one.samples) total += sample * sample;
        if (Math.sqrt(total / one.samples.length) > SPEAKING) lastHeard.set(one.key, now);
      }
      const loud = new Set(
        [...lastHeard].filter(([, when]) => now - when < LINGER_MS).map(([key]) => key),
      );
      setSpeaking((was) =>
        was.size === loud.size && [...loud].every((key) => was.has(key)) ? was : loud,
      );
      frame.current = requestAnimationFrame(look);
    };
    look();

    return () => {
      cancelAnimationFrame(frame.current);
      void at.close().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [named]);

  return speaking;
}
