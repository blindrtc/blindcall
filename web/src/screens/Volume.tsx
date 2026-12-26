import { EllipsisVertical, Volume2, VolumeX } from "lucide-react";
import { type MouseEvent, useId, useRef } from "react";

import { Button } from "@/components/button";
import { Popover } from "@/components/popover";

/** How loud someone is here. Nobody else hears a difference. */
export interface Volume {
  /** From 0 to 1, and kept while they are muted. */
  level: number;
  muted: boolean;
}

export const FULL: Volume = { level: 1, muted: false };

/** iPhones leave this to their own buttons, and pages can only mute. */
const canSetLevel = (() => {
  const audio = new Audio();
  audio.volume = 0.5;
  return audio.volume === 0.5;
})();

interface Options {
  name: string;
  /** Leave it out for one's own, which has no menu. */
  volume: Volume | undefined;
  /** A screen that brought no sound along. */
  soundless: boolean;
  onChange: (volume: Volume) => void;
}

/** The menu of one picture, and what opens it where that picture is right-clicked. */
export function useVolumeMenu({ name, volume, soundless, onChange }: Options) {
  const id = useId();
  const pointer = useRef<{ x: number; y: number }>(undefined);
  if (volume === undefined) return { menu: null, onContextMenu: undefined };

  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    pointer.current = { x: event.clientX, y: event.clientY };
    const open = () => document.getElementById(id)?.showPopover();
    // On some systems this comes with the press, and the release would close it again.
    if (event.buttons === 0) open();
    else addEventListener("pointerup", () => setTimeout(open), { once: true });
  };
  const Speaker = volume.muted ? VolumeX : Volume2;
  const menu = (
    <div onDoubleClick={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()}>
      <Button
        className="absolute top-2 right-2 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
        variant="secondary"
        size="icon"
        aria-label={`Volume of ${name}`}
        popoverTarget={id}
        onClick={() => (pointer.current = undefined)}
      >
        <EllipsisVertical />
      </Button>
      <Popover id={id} label={`Volume of ${name}`} at={pointer}>
        {soundless ? (
          <p className="px-3 py-2">
            This screen is shared without sound.
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Browsers like Chrome can send it along, if whoever shares it says so.
            </span>
          </p>
        ) : (
          <div className="flex items-center gap-2 p-1">
            <Button
              variant={volume.muted ? "default" : "ghost"}
              size="icon"
              aria-label="Mute"
              aria-pressed={volume.muted}
              onClick={() => onChange({ ...volume, muted: !volume.muted })}
            >
              <Speaker />
            </Button>
            {canSetLevel ? (
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={100}
                value={Math.round(volume.level * 100)}
                className="h-1.5 min-w-0 flex-1 cursor-pointer accent-primary data-muted:opacity-50"
                data-muted={volume.muted || undefined}
                onChange={(event) => onChange({ level: event.target.valueAsNumber / 100, muted: false })}
              />
            ) : null}
            <span className="shrink-0 pr-2 text-xs text-muted-foreground">Only for you</span>
          </div>
        )}
      </Popover>
    </div>
  );
  return { menu, onContextMenu };
}
