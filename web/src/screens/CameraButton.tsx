import { Check, ChevronUp, Video, VideoOff } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/button";
import { Popover } from "@/components/popover";
import { cn } from "@/lib/utils";
import { useDevices } from "@/settings/devices";
import { choose, useSettings } from "@/settings/settings";

interface Props {
  track: MediaStreamTrack | undefined;
  onToggle: () => void;
  /** Another one is chosen, for now or for when it is turned on. */
  onChosen: () => void;
}

/** Turns the camera on and off and, for whoever has more than one, picks it. */
export function CameraButton({ track, onToggle, onChosen }: Props) {
  const id = useId();
  const chosen = useSettings().camera;
  const cameras = useDevices("camera", track);
  const several = cameras.length > 1;
  const inUse = track?.getSettings().deviceId ?? chosen;
  const variant = track ? "default" : "secondary";
  return (
    <div className="flex">
      <Button
        className={cn(several && "rounded-r-none")}
        variant={variant}
        size="icon-lg"
        aria-label="Camera"
        aria-pressed={track !== undefined}
        onClick={onToggle}
      >
        {track ? <Video /> : <VideoOff />}
      </Button>
      {several ? (
        <>
          <Button
            className="w-7 rounded-l-none border-l-background/25"
            variant={variant}
            size="icon-lg"
            aria-label="Choose a camera"
            popoverTarget={id}
          >
            <ChevronUp />
          </Button>
          <Popover id={id} label="Cameras">
            {cameras.map(({ deviceId, label }) => (
              <button
                key={deviceId}
                type="button"
                aria-pressed={deviceId === inUse}
                popoverTarget={id}
                popoverTargetAction="hide"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-muted focus-visible:bg-muted"
                onClick={() => {
                  choose({ camera: deviceId });
                  onChosen();
                }}
              >
                <Check className={cn("size-4 shrink-0", deviceId !== inUse && "invisible")} />
                <span className="min-w-0 break-words">{label}</span>
              </button>
            ))}
          </Popover>
        </>
      ) : null}
    </div>
  );
}
