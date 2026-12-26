import { Maximize2, MicOff, Minimize2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/button";
import { cn } from "@/lib/utils";
import { useVolumeMenu, type Volume } from "@/screens/Volume";
import { useSettings } from "@/settings/settings";

interface Props {
  name: string;
  picture: MediaStreamTrack | null | undefined;
  /** What to play with it. Leave it out for one's own. */
  sound?: MediaStreamTrack | undefined;
  /** A screen is shown whole; a face may lose its edges. */
  whole?: boolean;
  muted?: boolean;
  speaking?: boolean;
  /** How loud it is here, for those that can be changed. */
  volume?: Volume;
  onVolume?: (volume: Volume) => void;
  /** Its own among those on the screen, by which it glides to a new place. */
  id: string;
  spotlit: boolean;
  onSpotlight: () => void;
  /** The browser plays no sound before someone touches the page. */
  onSilenced: () => void;
}

export function Tile(props: Props) {
  const { name, picture, sound, whole, muted, speaking, volume, spotlit, onSpotlight, onSilenced } = props;
  const { menu, onContextMenu } = useVolumeMenu({
    name,
    volume,
    soundless: whole === true && sound === undefined,
    onChange: (volume) => props.onVolume?.(volume),
  });
  const level = volume?.level ?? 1;
  const video = useRef<HTMLVideoElement>(null);
  const { speaker } = useSettings();

  useEffect(() => {
    const element = video.current;
    // An unplugged one is refused, and the sound stays where it was.
    if (element !== null && "setSinkId" in element) element.setSinkId(speaker).catch(() => undefined);
  }, [speaker]);

  useEffect(() => {
    if (video.current) video.current.volume = level;
  }, [level]);

  useEffect(() => {
    const element = video.current;
    if (element === null) return;
    // A new stream each time: an element does not pick up a track added to the
    // one it plays.
    element.srcObject = new MediaStream([picture, sound].filter((track) => track != null));
    element.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") onSilenced();
    });
    return () => {
      element.srcObject = null;
    };
  }, [picture, sound, onSilenced]);

  return (
    <figure
      aria-label={name}
      className={cn(
        "group relative aspect-video overflow-hidden rounded-xl border-2 bg-muted transition-colors",
        speaking ? "border-primary" : "border-transparent",
      )}
      style={{ viewTransitionName: `tile-${props.id}` }}
      onDoubleClick={onSpotlight}
      onContextMenu={onContextMenu}
    >
      <video
        ref={video}
        autoPlay
        playsInline
        muted={sound === undefined || volume?.muted}
        // Its own corners: a parent's do not clip a composited video everywhere.
        className={cn("size-full rounded-xl bg-black", whole ? "object-contain" : "object-cover")}
      />
      {picture ? null : (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <span className="flex size-16 items-center justify-center rounded-full bg-background text-xl font-medium uppercase">
            {[...name][0]}
          </span>
        </div>
      )}
      <figcaption className="absolute bottom-2 left-2 flex max-w-[calc(100%-4rem)] items-center gap-1 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
        {muted ? <MicOff role="img" aria-label="Microphone off" className="size-3 shrink-0" /> : null}
        {volume?.muted ? <VolumeX role="img" aria-label="Muted for you" className="size-3 shrink-0" /> : null}
        <span className="truncate">{name}</span>
      </figcaption>
      {menu}
      <Button
        className="absolute right-2 bottom-2 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
        variant="secondary"
        size="icon"
        aria-label={spotlit ? "Back to the grid" : `Enlarge ${name}`}
        onClick={onSpotlight}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {spotlit ? <Minimize2 /> : <Maximize2 />}
      </Button>
    </figure>
  );
}
