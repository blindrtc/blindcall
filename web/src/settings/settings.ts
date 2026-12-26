// What a person chose, kept in this browser. None of it is sent to anyone.

import { useSyncExternalStore } from "react";

export type Theme = "system" | "light" | "dark";

/** What takes the noise out of the microphone: nothing, the browser, or RNNoise. */
export type Noise = "off" | "standard" | "strong";

/** What a person picks a device for, by its id. Empty is what the browser would take. */
export type Device = "camera" | "mic" | "speaker";

export interface Settings extends Record<Device, string> {
  theme: Theme;
  sounds: boolean;
  animations: boolean;
  developer: boolean;
  noise: Noise;
}

const KEY = "blindcall.settings";
const DEFAULTS: Settings = {
  theme: "system",
  animations: true,
  developer: false,
  sounds: true,
  noise: "standard",
  camera: "",
  mic: "",
  speaker: "",
};

function read(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const watchers = new Set<() => void>();
showAppearance();

export const settings = (): Settings => current;

export function choose(part: Partial<Settings>): void {
  current = { ...current, ...part };
  localStorage.setItem(KEY, JSON.stringify(current));
  showAppearance();
  for (const watcher of watchers) watcher();
}

export function useSettings(): Settings {
  return useSyncExternalStore((watcher) => {
    watchers.add(watcher);
    return () => watchers.delete(watcher);
  }, settings);
}

/** index.css follows the system unless this says otherwise. */
function showAppearance(): void {
  document.documentElement.toggleAttribute("data-still", !current.animations);
  if (current.theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = current.theme;
}
