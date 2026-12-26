import { AudioLines, Code, Settings2, SunMoon, Video, X } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { version } from "../../package.json";
import { problemOf } from "@/call/capture";
import type { Session, View } from "@/call/session";
import { play } from "@/call/sounds";
import { Button } from "@/components/button";
import { settled } from "@/lib/leaving";
import { cn } from "@/lib/utils";
import { useDevices, useLevel, useMonitor, useTrack } from "@/settings/devices";
import { type Device, type Noise, type Theme, choose, useSettings } from "@/settings/settings";

/** Absent outside a call. */
type InCall = { session: Session; view: View } | undefined;

const SECTIONS: { name: string; icon: ReactElement; callOnly?: boolean; body: (call: InCall) => ReactNode }[] = [
  { name: "Audio", icon: <AudioLines />, body: (call) => <Audio call={call} /> },
  { name: "Video", icon: <Video />, body: (call) => <Camera call={call} /> },
  { name: "Appearance", icon: <SunMoon />, body: () => <Appearance /> },
  { name: "Developer", icon: <Code />, callOnly: true, body: (call) => call && <Developer {...call} /> },
];

export function SettingsButton({ call }: { call?: InCall }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="icon" aria-label="Settings" onClick={() => setOpen(true)}>
        <Settings2 />
      </Button>
      {open ? <SettingsDialog call={call} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SettingsDialog({ call, onClose }: { call: InCall; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("Audio");
  const [leaving, setLeaving] = useState(false);
  const sections = SECTIONS.filter((section) => call !== undefined || !section.callOnly);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  // Closed only once it is out of sight, since a closed dialog is not drawn.
  useEffect(() => {
    const element = dialog.current;
    if (leaving && element !== null) void settled(element).then(() => element.close());
  }, [leaving]);

  return (
    <dialog
      ref={dialog}
      aria-label="Settings"
      className={cn(
        "m-auto h-[min(34rem,calc(100dvh-2rem))] w-[min(50rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl border bg-background text-sm text-foreground shadow-2xl transition duration-150 backdrop:bg-black/50 backdrop:transition-opacity backdrop:duration-150 starting:scale-97 starting:opacity-0 starting:backdrop:opacity-0",
        leaving && "pointer-events-none scale-97 opacity-0 backdrop:opacity-0",
      )}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        setLeaving(true);
      }}
      // The backdrop is part of the dialog, which its contents cover whole.
      onClick={(event) => event.target === event.currentTarget && setLeaving(true)}
    >
      <div className="flex h-full flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b pr-2 pl-4">
          <h2 className="font-medium">Settings</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setLeaving(true)}>
            <X />
          </Button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav className="flex shrink-0 gap-1 border-b p-2 sm:w-44 sm:flex-col sm:border-r sm:border-b-0 sm:p-3">
            {sections.map((section) => (
              <button
                key={section.name}
                type="button"
                aria-current={section.name === name ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-none sm:flex-row sm:gap-2.5 sm:px-2.5 sm:py-1.5 sm:text-sm [&_svg]:size-4 [&_svg]:shrink-0",
                  section.name === name ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
                )}
                onClick={() => setName(section.name)}
              >
                {section.icon}
                <span className="max-w-full truncate">{section.name}</span>
              </button>
            ))}
          </nav>
          <section className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:px-6" aria-label={name}>
            {sections.find((section) => section.name === name)?.body(call)}
          </section>
        </div>
      </div>
    </dialog>
  );
}

/** One setting: what it is, and what to do about it beside that, or below on a phone. */
function Row({ label, about, children }: { label: ReactNode; about?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-col items-start gap-2.5 border-b py-3.5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3">
      <div className="min-w-0">
        {label}
        {about === undefined ? null : <p className="mt-0.5 text-xs text-muted-foreground">{about}</p>}
      </div>
      {children}
    </div>
  );
}

function DeviceRow(props: {
  label: string;
  setting: Device;
  devices: MediaDeviceInfo[];
  onChosen?: () => void;
}) {
  const id = useId();
  const chosen = useSettings()[props.setting];
  return (
    <Row label={<label htmlFor={id}>{props.label}</label>}>
      <select
        id={id}
        className="h-9 w-full min-w-0 truncate rounded-lg border sm:h-8 sm:w-56 bg-background px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        value={props.devices.some(({ deviceId }) => deviceId === chosen) ? chosen : ""}
        onChange={(event) => {
          choose({ [props.setting]: event.target.value });
          props.onChosen?.();
        }}
      >
        <option value="">System default</option>
        {props.devices.map(({ deviceId, label }) => (
          <option key={deviceId} value={deviceId}>
            {label}
          </option>
        ))}
      </select>
    </Row>
  );
}

function Switch(props: { label: string; about: string; checked: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <Row label={<label htmlFor={id}>{props.label}</label>} about={props.about}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={props.checked}
        className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-input outline-none transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-background before:shadow-sm before:transition-transform checked:bg-primary checked:before:translate-x-4 focus-visible:ring-3 focus-visible:ring-ring/50"
        onChange={(event) => props.onChange(event.target.checked)}
      />
    </Row>
  );
}

/** One out of a few, all in sight. */
function Choices<Value extends string>(props: {
  name: string;
  choices: { value: Value; label: string }[];
  chosen: Value;
  onChoose: (value: Value) => void;
}) {
  return (
    <fieldset className="flex w-full shrink-0 rounded-lg bg-muted p-0.5 sm:w-auto">
      <legend className="sr-only">{props.name}</legend>
      {props.choices.map(({ value, label }) => (
        <label
          key={value}
          className={cn(
            "relative flex-1 cursor-pointer rounded-md px-3 py-1.5 text-center has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            value === props.chosen ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
          )}
        >
          <input
            type="radio"
            name={props.name}
            className="sr-only"
            checked={value === props.chosen}
            onChange={() => props.onChoose(value)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function Problem({ children }: { children: string }) {
  return children === "" ? null : (
    <p role="alert" className="py-3 text-destructive">
      {children}
    </p>
  );
}

function renew(call: InCall, source: "camera" | "mic"): void {
  call?.session.renew(source).catch((error: unknown) => {
    const { title, description } = problemOf(source, error);
    toast.error(title, { description });
  });
}

const NOISES: { value: Noise; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "standard", label: "Standard" },
  { value: "strong", label: "Strong" },
];

const NOISE_ABOUT: Record<Noise, string> = {
  off: "Everything the microphone hears.",
  standard: "The browser's own.",
  strong: "Also keyboards and fans.",
};

function Monitor({ track }: { track: MediaStreamTrack | undefined }) {
  return <audio ref={useMonitor(track)} autoPlay />;
}

function Audio({ call }: { call: InCall }) {
  const { mic, noise, sounds } = useSettings();
  const [monitoring, setMonitoring] = useState(false);
  const { track, problem } = useTrack("mic", `${noise} ${mic}`, call?.view.own.mic);
  const level = useLevel(track);
  const microphones = useDevices("mic", track);
  const speakers = useDevices("speaker", track);
  return (
    <>
      <DeviceRow label="Microphone" setting="mic" devices={microphones} onChosen={() => renew(call, "mic")} />
      <Row label="Input level" about="Speak, and it moves.">
        <div
          role="meter"
          aria-label="Input level"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={level}
          className="h-2 w-full min-w-0 overflow-hidden rounded-full bg-secondary sm:w-56"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${level}%` }} />
        </div>
      </Row>
      <Row label="Noise suppression" about={NOISE_ABOUT[noise]}>
        <Choices
          name="Noise suppression"
          choices={NOISES}
          chosen={noise}
          onChoose={(noise) => {
            choose({ noise });
            renew(call, "mic");
          }}
        />
      </Row>
      <Switch
        label="Hear yourself"
        about={call?.view.own.mic ? "Best with headphones. The others hear you too." : "Best with headphones. Nobody else hears it."}
        checked={monitoring}
        onChange={setMonitoring}
      />
      {monitoring ? <Monitor track={track} /> : null}
      {speakers.length > 0 && "setSinkId" in HTMLMediaElement.prototype ? (
        <DeviceRow label="Speaker" setting="speaker" devices={speakers} />
      ) : null}
      <Switch
        label="Sounds"
        about="When someone knocks, enters, leaves or writes, or the connection is lost."
        checked={sounds}
        onChange={(on) => {
          choose({ sounds: on });
          play("message");
        }}
      />
      <Problem>{problem}</Problem>
    </>
  );
}

function Camera({ call }: { call: InCall }) {
  const { camera } = useSettings();
  const { track, problem } = useTrack("camera", camera, call?.view.own.camera);
  const cameras = useDevices("camera", track);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (video.current) video.current.srcObject = track ? new MediaStream([track]) : null;
  }, [track]);

  return (
    <>
      <DeviceRow label="Camera" setting="camera" devices={cameras} onChosen={() => renew(call, "camera")} />
      <Problem>{problem}</Problem>
      <video ref={video} autoPlay playsInline muted className="mt-4 aspect-video w-full rounded-lg bg-black" />
    </>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function Appearance() {
  const { theme, animations } = useSettings();
  return (
    <>
      <Row label="Theme">
        <Choices name="Theme" choices={THEMES} chosen={theme} onChoose={(theme) => choose({ theme })} />
      </Row>
      <Switch
        label="Animations"
        about="Always off when the system asks for less motion."
        checked={animations}
        onChange={(on) => choose({ animations: on })}
      />
    </>
  );
}

/** What to look at, or to send along, when a call misbehaves. */
function Developer({ session, view }: { session: Session; view: View }) {
  const [frames, setFrames] = useState<Awaited<ReturnType<Session["frames"]>>>();

  useEffect(() => {
    const look = () => void session.frames().then(setFrames);
    look();
    const timer = setInterval(look, 1000);
    return () => clearInterval(timer);
  }, [session]);

  const facts: [string, string | number][] = [
    ["Version", version],
    ["Server", view.connected ? "connected" : "out of reach"],
    ["Media", session.mode === "p2p" ? "direct" : "through the server"],
    ["Members", view.members.length],
    ["This member's leaf", view.me?.leaf ?? "none"],
    ["Epoch", view.epoch],
    ["Frames encrypted", frames?.encrypted ?? 0],
    ["Frames decrypted", frames?.decrypted ?? 0],
    ["Frames dropped", frames?.dropped ?? 0],
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([...facts, ["Browser", navigator.userAgent]].map((fact) => fact.join(": ")).join("\n"));
      toast.success("Copied");
    } catch {
      toast.error("The details were not copied");
    }
  };

  return (
    <>
      <dl>
        {facts.map(([what, value]) => (
          <div key={what} className="flex items-center justify-between gap-4 border-b py-2">
            <dt>{what}</dt>
            <dd aria-label={what} className="font-mono text-xs text-muted-foreground tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-4 pt-4">
        <p className="text-xs text-muted-foreground">Holds no names, keys or messages.</p>
        <Button variant="secondary" onClick={copy}>
          Copy
        </Button>
      </div>
    </>
  );
}
