// The app's sounds, made from numbers so there is no file to load.

import { settings } from "@/settings/settings";

export type Sound =
  | "knock"
  | "enter"
  | "leave"
  | "message"
  | "mic-on"
  | "mic-off"
  | "screen"
  | "lost"
  | "back"
  | "end";

interface Out {
  context: AudioContext;
  to: AudioNode;
}

interface Material {
  volume: number;
  /** How much of it the room gives back. */
  room: number;
  strike: (out: Out, at: number, pitch: number, loud: number) => void;
}

const WOOD: Material = {
  volume: 0.45,
  room: 0.024,
  strike: (out, at, pitch, loud) => {
    const low = pitch * 0.75;
    tone(out, at, low * 1.08, loud * 0.6, 0.112, { glide: { to: low, within: 0.02 } });
    // The overtones of a plain bar, which swallows them at once.
    tone(out, at, low * 2.76, loud * 0.5, 0.048);
    tone(out, at, low * 5.4, loud * 0.25, 0.024);
    tap(out, at, 650, loud * 1.4, 0.045);
  },
};

const DROP: Material = {
  volume: 0.55,
  room: 0.25,
  strike: (out, at, pitch, loud) => {
    tone(out, at, pitch * 0.75, loud * 0.7, 0.16, { glide: { to: pitch * 1.5, within: 0.08 } });
    tone(out, at + 0.012, pitch * 1.5, loud * 0.18, 0.1, { glide: { to: pitch * 3, within: 0.05 } });
    tap(out, at, 1200, loud * 1.2, 0.02);
  },
};

const GLASS: Material = {
  volume: 0.36,
  room: 0.2,
  strike: (out, at, pitch, loud) => {
    tone(out, at, pitch * 2, loud * 0.4, 0.27);
    tone(out, at, pitch * 2.01, loud * 0.25, 0.21);
    tone(out, at, pitch * 5.52, loud * 0.1, 0.105);
    tone(out, at, pitch * 10.8, loud * 0.03, 0.036);
    tap(out, at, 5000, loud * 0.7, 0.015);
  },
};

const TUBE: Material = {
  volume: 0.5,
  room: 0.12,
  strike: (out, at, pitch, loud) => {
    tone(out, at, pitch, loud * 0.6, 0.35);
    tone(out, at, pitch * 3.93, loud * 0.16, 0.09);
    tone(out, at, pitch * 9.2, loud * 0.05, 0.03);
    tap(out, at, 1800, loud * 0.5, 0.015);
  },
};

/** `bend` is where each note slides to, as a multiple of where it starts. */
const felt = (bend: number): Material => ({
  volume: 0.4,
  room: 0.3,
  strike: (out, at, pitch, loud) => {
    const cover = out.context.createBiquadFilter();
    cover.type = "lowpass";
    cover.frequency.setValueAtTime(pitch * 5, at);
    cover.frequency.exponentialRampToValueAtTime(pitch * 1.2, at + 0.4);
    cover.connect(out.to);
    const covered = { ...out, to: cover };
    const string = (pitch: number, loud: number, length: number, shape: OscillatorType) =>
      tone(covered, at, pitch, loud, length, { shape, rise: 0.012, glide: { to: pitch * bend, within: 0.35 } });
    string(pitch * 0.998, loud * 0.35, 0.6, "triangle");
    string(pitch * 1.002, loud * 0.35, 0.6, "triangle");
    string(pitch / 2, loud * 0.2, 0.4, "sine");
    tap(out, at, 500, loud * 0.25, 0.03);
  },
});

/** A MIDI note, when it starts in seconds, and how loud. */
type Note = [note: number, at: number, loud: number];

/** One motif, D A B: it opens upwards for an arrival and closes downwards for a goodbye. */
const SOUNDS: Record<Sound, [Material, Note[]]> = {
  knock: [WOOD, [[57, 0, 1], [57, 0.13, 0.7], [64, 0.34, 0.9]]],
  enter: [DROP, [[62, 0, 0.7], [69, 0.09, 0.85], [71, 0.2, 1]]],
  leave: [DROP, [[71, 0, 0.8], [69, 0.1, 0.65], [62, 0.22, 0.6]]],
  message: [GLASS, [[79, 0, 0.45], [86, 0.055, 0.75]]],
  "mic-on": [TUBE, [[69, 0, 0.45], [74, 0.06, 0.6]]],
  "mic-off": [TUBE, [[74, 0, 0.5], [69, 0.06, 0.4]]],
  screen: [TUBE, [[62, 0, 0.6], [69, 0.06, 0.7], [71, 0.12, 0.8], [78, 0.18, 0.9]]],
  lost: [felt(0.8), [[62, 0, 0.7], [57, 0.15, 0.75], [50, 0.32, 1]]],
  back: [felt(1.06), [[50, 0, 0.8], [57, 0.12, 0.8], [62, 0.24, 0.9]]],
  end: [felt(1), [[71, 0, 0.7], [69, 0.15, 0.6], [62, 0.32, 0.7], [50, 0.32, 0.5]]],
};

/** The same sound again within this is the same news: twenty people who enter at once make one. */
const SAME_NEWS_MS = 500;
/** Later than this a sound is about something long past. */
const LATE_MS = 500;

let context: AudioContext | undefined;
let speaker = "";
const played = new Map<Sound, number>();

export function play(sound: Sound): void {
  const now = performance.now();
  if (!settings().sounds || now - (played.get(sound) ?? -Infinity) < SAME_NEWS_MS) return;
  played.set(sound, now);
  const audio = (context ??= new AudioContext());
  followSpeaker(audio);
  // Until someone touches the page this waits, and then everything would sound at once.
  void audio.resume().then(() => {
    if (performance.now() - now < LATE_MS) schedule(audio, sound);
  });
}

function followSpeaker(audio: AudioContext): void {
  const chosen = settings().speaker;
  if (chosen === speaker || !("setSinkId" in audio)) return;
  speaker = chosen;
  (audio.setSinkId as (id: string) => Promise<void>)(chosen).catch(() => undefined);
}

function schedule(audio: AudioContext, sound: Sound): void {
  const [{ volume, room, strike }, notes] = SOUNDS[sound];
  const mix = audio.createGain();
  mix.gain.value = volume;
  mix.connect(audio.destination);
  const echo = audio.createConvolver();
  echo.buffer = noise(audio, 0.9, (time) => 0.5 * Math.exp(-7 * time));
  const wet = audio.createGain();
  wet.gain.value = room;
  mix.connect(echo).connect(wet).connect(audio.destination);
  for (const [note, at, loud] of notes) {
    strike({ context: audio, to: mix }, audio.currentTime + 0.02 + at, 440 * 2 ** ((note - 69) / 12), loud);
  }
}

function tone(
  { context, to }: Out,
  at: number,
  pitch: number,
  loud: number,
  length: number,
  {
    shape = "sine",
    rise = 0.003,
    glide,
  }: { shape?: OscillatorType; rise?: number; glide?: { to: number; within: number } } = {},
): void {
  const source = context.createOscillator();
  source.type = shape;
  source.frequency.setValueAtTime(pitch, at);
  if (glide !== undefined) source.frequency.exponentialRampToValueAtTime(glide.to, at + glide.within);
  source.connect(fade(context, at, loud, rise, length)).connect(to);
  source.start(at);
  source.stop(at + length + 0.05);
}

/** The touch before the tone. */
function tap({ context, to }: Out, at: number, pitch: number, loud: number, length: number): void {
  const source = context.createBufferSource();
  source.buffer = noise(context, 0.1, () => 1);
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = pitch;
  source.connect(band).connect(fade(context, at, loud, 0.001, length)).connect(to);
  source.start(at);
}

/** Up from nothing and back to it: an edge would click. */
function fade(context: AudioContext, at: number, loud: number, rise: number, length: number): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.gain.linearRampToValueAtTime(0, at + length + 0.02);
  return gain;
}

function noise(context: AudioContext, seconds: number, loud: (time: number) => number): AudioBuffer {
  const length = Math.ceil(seconds * context.sampleRate);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < length; index++) {
    samples[index] = (Math.random() * 2 - 1) * loud(index / context.sampleRate);
  }
  return buffer;
}
