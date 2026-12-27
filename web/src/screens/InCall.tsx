import { MessageSquare, Mic, MicOff, MonitorUp, PhoneOff, Users, WifiOff, X } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { canShareScreen, problemOf, type Source } from "@/call/capture";
import { sealedSize } from "@/call/files";
import { type Session, trackKey, type View } from "@/call/session";
import { useSpeaking } from "@/call/useSpeaking";
import { Button } from "@/components/button";
import { glide } from "@/lib/glide";
import { useLeaving } from "@/lib/leaving";
import { cn } from "@/lib/utils";
import { CameraButton } from "@/screens/CameraButton";
import { Chat } from "@/screens/Chat";
import { Knocks } from "@/screens/Knocks";
import { LinkButton } from "@/screens/LinkButton";
import { People } from "@/screens/People";
import { Since } from "@/screens/Since";
import { Stage } from "@/screens/Stage";
import { Tile } from "@/screens/Tile";
import { FULL, type Volume } from "@/screens/Volume";
import { Wordmark } from "@/screens/Wordmark";
import { SettingsButton } from "@/settings/Settings";

type Panel = "chat" | "people";

export function InCall({ session, view }: { session: Session; view: View }) {
  const [panel, setPanel] = useState<Panel>();
  const { shown, leaving, element } = useLeaving<Panel, HTMLElement>(panel);
  const [spotlit, setSpotlit] = useState<string | null>(null);
  const [silenced, setSilenced] = useState(false);
  /** By fingerprint, so that whoever reloads is as loud as before. */
  const [volumes, setVolumes] = useState<Record<string, Volume>>({});
  const [read, setRead] = useState(0);
  const [attached, setAttached] = useState<readonly File[]>([]);
  const unread = view.chat.length - read;
  const onSilenced = useCallback(() => setSilenced(true), []);

  useEffect(() => {
    if (panel === "chat") setRead(view.chat.length);
  }, [panel, view.chat.length]);

  const others = view.members.filter((member) => member.leaf !== view.me?.leaf);
  const speaking = useSpeaking([
    { key: "me", track: view.own.mic },
    ...others.map(({ leaf }) => ({ key: trackKey(leaf, "camera"), track: view.tracks.get(trackKey(leaf, "mic")) })),
  ]);

  const report = (source: Source) => (error: unknown) => {
    // Whoever closes the browser's list of screens meant to.
    if (source === "screen" && error instanceof Error && error.name === "NotAllowedError") return;
    const { title, description } = problemOf(source, error);
    toast.error(title, { description });
  };
  const toggle = (source: Source) => void session.toggle(source).catch(report(source));
  const attach = (files: FileList) => {
    const { fileLimit = 0 } = view;
    const fits = (file: File) => sealedSize(file.size) <= fileLimit;
    const all = [...files];
    for (const file of all.filter((file) => !fits(file))) {
      const description = `Files can have up to ${Math.floor(fileLimit / 1_000_000)} MB here.`;
      toast.error(`${file.name} is too large`, { description });
    }
    setAttached((before) => [...before, ...all.filter(fits)]);
  };
  const send = (text: string) => {
    if (text !== "") session.say(text);
    for (const file of attached) {
      session.share(file).catch((error: Error) => toast.error(`${file.name} was not sent`, { description: error.message }));
    }
    setAttached([]);
  };
  const playAll = () => {
    for (const video of document.querySelectorAll("video")) void video.play().catch(() => undefined);
    setSilenced(false);
  };

  const spotlight = (key: string) => ({
    id: key.replace(":", "-"),
    spotlit: spotlit === key,
    onSpotlight: () => glide(() => setSpotlit((was) => (was === key ? null : key))),
    onSilenced,
  });
  const volume = (whose: string) => ({
    volume: volumes[whose] ?? FULL,
    onVolume: (volume: Volume) => setVolumes((all) => ({ ...all, [whose]: volume })),
  });
  const tiles: ReactElement[] = [
    <Tile
      key="me"
      name={`${view.me?.name} (you)`}
      picture={view.own.camera}
      muted={view.own.mic === undefined}
      speaking={speaking.has("me")}
      {...spotlight("me")}
    />,
  ];
  if (view.own.screen) {
    tiles.push(<Tile key="screen" name="Your screen" picture={view.own.screen} whole {...spotlight("screen")} />);
  }
  const screens: string[] = [];
  for (const { leaf, name, fingerprint } of others) {
    const camera = trackKey(leaf, "camera");
    const screen = trackKey(leaf, "screen");
    const mic = view.tracks.get(trackKey(leaf, "mic"));
    tiles.push(
      <Tile
        key={camera}
        name={name}
        picture={view.tracks.get(camera)}
        sound={mic}
        muted={mic === undefined}
        speaking={speaking.has(camera)}
        {...volume(fingerprint)}
        {...spotlight(camera)}
      />,
    );
    if (view.tracks.has(screen)) {
      screens.push(screen);
      tiles.push(
        <Tile
          key={screen}
          name={`${name}'s screen`}
          picture={view.tracks.get(screen)}
          sound={view.tracks.get(trackKey(leaf, "screen_audio"))}
          whole
          {...volume(`${fingerprint} screen`)}
          {...spotlight(screen)}
        />,
      );
    }
  }

  // A screen that someone starts to share is what the room looks at, unless
  // something else is enlarged already.
  const before = useRef<string[]>([]);
  const keys = tiles.map((tile) => tile.key).join(" ");
  useEffect(() => {
    const started = screens.find((screen) => !before.current.includes(screen));
    before.current = screens;
    setSpotlit((was) => (was !== null && keys.split(" ").includes(was) ? was : (started ?? null)));
  }, [keys]);

  const panelButton = (which: Panel, label: string, icon: ReactElement, count: number) => (
    <Button
      className="relative"
      variant={panel === which ? "default" : "secondary"}
      size="icon"
      aria-label={label}
      aria-pressed={panel === which}
      onClick={() => setPanel(panel === which ? undefined : which)}
    >
      {icon}
      {count > 0 ? (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] text-primary-foreground ring-2 ring-background">
          {count}
        </span>
      ) : null}
    </Button>
  );

  return (
    <div
      className="flex h-dvh overflow-hidden"
      // Left to the browser, a file that is dropped would take the place of the call.
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (view.fileLimit === undefined || event.dataTransfer.files.length === 0) return;
        setPanel("chat");
        attach(event.dataTransfer.files);
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3">
          <div className="flex min-w-0 items-center gap-2">
            <Wordmark />
            <Since started={view.since} />
            <span className="hidden truncate text-xs text-muted-foreground sm:inline">
              {session.mode === "p2p" ? "Direct" : "Through the server"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <LinkButton />
            {panelButton("people", "People", <Users />, 0)}
            {panelButton("chat", "Chat", <MessageSquare />, panel === "chat" ? 0 : unread)}
            <SettingsButton call={{ session, view }} />
          </div>
        </header>

        <main className="relative flex min-h-0 flex-1 flex-col">
          <Stage spotlit={spotlit} tiles={tiles} />
          <Knocks session={session} knocks={view.knocks} />
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
            <div role="status">
              {view.connected ? null : (
                <p className="flex items-center gap-2 rounded-full border bg-popover px-4 py-2 text-sm whitespace-nowrap text-popover-foreground shadow-lg">
                  <WifiOff className="size-4 animate-pulse text-destructive" />
                  Connection lost. Reconnecting…
                </p>
              )}
            </div>
            {silenced ? (
              <Button className="shadow-lg" size="lg" onClick={playAll}>
                Turn the sound on
              </Button>
            ) : null}
          </div>
        </main>

        <footer className="flex shrink-0 items-center justify-center gap-2 border-t px-4 py-3">
          <Button
            variant={view.own.mic ? "default" : "secondary"}
            size="icon-lg"
            aria-label="Microphone"
            aria-pressed={view.own.mic !== undefined}
            onClick={() => toggle("mic")}
          >
            {view.own.mic ? <Mic /> : <MicOff />}
          </Button>
          <CameraButton
            track={view.own.camera}
            onToggle={() => toggle("camera")}
            onChosen={() => void session.renew("camera").catch(report("camera"))}
          />
          {canShareScreen ? (
            <Button
              variant={view.own.screen ? "default" : "secondary"}
              size="icon-lg"
              aria-label="Share screen"
              aria-pressed={view.own.screen !== undefined}
              onClick={() => toggle("screen")}
            >
              <MonitorUp />
            </Button>
          ) : null}
          <Button variant="destructive" size="icon-lg" aria-label="Leave" onClick={() => session.leave()}>
            <PhoneOff />
          </Button>
        </footer>
      </div>

      {shown === undefined ? null : (
        <aside
          ref={element}
          aria-label={shown === "chat" ? "Chat" : "People"}
          inert={leaving}
          // Over the call on a phone, beside it elsewhere.
          className={cn(
            "fixed inset-0 z-20 overflow-hidden bg-background transition-[translate,width] duration-200 ease-out md:static md:w-80 max-md:animate-slide-in md:animate-widen",
            leaving && "max-md:translate-x-full md:w-0",
          )}
        >
          <div className="flex h-full flex-col md:w-80 md:border-l">
            <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
              <h2 className="text-sm font-medium">{shown === "chat" ? "Chat" : "People"}</h2>
              <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setPanel(undefined)}>
                <X />
              </Button>
            </div>
            {shown === "chat" ? (
              <Chat
                lines={view.chat}
                sending={view.sending}
                attached={attached}
                onSend={send}
                onAttach={view.fileLimit === undefined ? undefined : attach}
                onDetach={(file) => setAttached((before) => before.filter((other) => other !== file))}
              />
            ) : (
              <People session={session} view={view} />
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
