// One stay in a room as the screens see it: what the SDK's events add up to,
// and what a person can do. It knows nothing of React.

import { Call, type FrameStats, type Member, type Mode, Room, type RoomEvent, type Slot } from "@blindrtc/sdk";

import { capture, type Source } from "@/call/capture";
import * as files from "@/call/files";
import { withoutDetails } from "@/call/photo";
import { play } from "@/call/sounds";

/** Beside the page, unless told otherwise. */
const server: string =
  import.meta.env.VITE_BLINDRTC_SERVER ??
  (import.meta.env.DEV ? "ws://127.0.0.1:8080/" : `${location.origin.replace("http", "ws")}/server`);

export type EndReason = Extract<RoomEvent, { type: "ended" }>["reason"];
export type Knock = Omit<Extract<RoomEvent, { type: "knock" }>, "type">;

/** What a person opens a room with. */
export interface Opening {
  name: string;
  mode: Mode;
  /** The server's, which may ask for none. */
  password: string;
}

export interface Line {
  id: number;
  from: string;
  own: boolean;
  text: string;
  file?: files.SharedFile;
}

/** A file on its way to the others. */
export interface Sending {
  id: number;
  name: string;
  /** From 0 to 1. */
  part: number;
  cancel: () => void;
}

/** Replaced, never changed, so whoever watches can compare it. */
export interface View {
  /** Whether the server is reachable. */
  connected: boolean;
  /** This member, once it is in the group. */
  me: Member | undefined;
  members: readonly Member[];
  safetyCode: string;
  epoch: number;
  /** When this member entered. */
  since: number;
  knocks: readonly Knock[];
  chat: readonly Line[];
  sending: readonly Sending[];
  /** The most bytes a sealed file may have, unless this server takes none. */
  fileLimit: number | undefined;
  /** What the others send, by `trackKey`. */
  tracks: ReadonlyMap<string, MediaStreamTrack>;
  /** What this member sends. */
  own: Readonly<Partial<Record<Slot, MediaStreamTrack>>>;
  ended: EndReason | undefined;
}

export function trackKey(leaf: number, slot: Slot): string {
  return `${leaf}:${slot}`;
}

export class Session {
  private current: View = {
    connected: false,
    me: undefined,
    members: [],
    safetyCode: "",
    epoch: 0,
    since: 0,
    knocks: [],
    chat: [],
    sending: [],
    fileLimit: undefined,
    tracks: new Map(),
    own: {},
    ended: undefined,
  };
  private readonly watchers = new Set<() => void>();
  private readonly call: Call;
  /** The leaves of those who share a screen. */
  private readonly sharing = new Set<number>();
  /** What the browser is being asked for. */
  private readonly asking = new Set<Source>();
  private nextSending = 0;
  private sharingFiles: Promise<void> = Promise.resolve();
  /** One at a time, so that the last device chosen is the one that stays. */
  private renewing = Promise.resolve();

  constructor(
    private readonly room: Room,
    /** Whether it was in the room before the page reloaded. */
    readonly returning: boolean,
    /** If it opens the room. */
    readonly opening?: Opening,
  ) {
    this.call = new Call(room);
    room.onEvent((event) => this.onEvent(event));
    this.change({ connected: room.connected });
    room.onConnection((connected) => {
      if (this.current.me !== undefined && this.current.ended === undefined) play(connected ? "back" : "lost");
      this.change({ connected });
    });
    this.call.onTrack((leaf, slot, track) => {
      const tracks = new Map(this.current.tracks);
      if (track === null) tracks.delete(trackKey(leaf, slot));
      else tracks.set(trackKey(leaf, slot), track);
      this.change({ tracks });
    });
    this.call.onSlots((leaf, { screen }) => {
      if (screen && !this.sharing.has(leaf)) play("screen");
      if (screen) this.sharing.add(leaf);
      else this.sharing.delete(leaf);
    });
    void files.limit().then((fileLimit) => this.change({ fileLimit }));
    // Without a `hashchange`, which would load the page again.
    history.replaceState(null, "", `#${this.room.link}`);
  }

  readonly view = (): View => this.current;

  readonly subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  get mode(): Mode {
    return this.room.mode;
  }

  get fingerprint(): string {
    return this.room.fingerprint;
  }

  admit(knock: Knock): void {
    this.room.admit(knock.applicant);
    this.dismiss(knock);
  }

  /** Only hides it here: another admin may still let them in. */
  dismiss(knock: Knock): void {
    this.change({ knocks: this.current.knocks.filter((other) => other !== knock) });
  }

  remove(member: Member): void {
    this.room.remove(member.leaf);
  }

  setAdmin(member: Member, admin: boolean): void {
    this.room.setAdmin(member.leaf, admin);
  }

  leave(): void {
    this.room.leave();
  }

  /** Rejects if the file does not reach the others. Whoever calls it off knows. */
  share(file: File): Promise<void> {
    const id = this.nextSending++;
    const name = files.fileName(file.name, file.type);
    const off = new AbortController();
    const over = () => this.change({ sending: this.current.sending.filter((one) => one.id !== id) });
    const cancel = () => {
      off.abort();
      over();
    };
    this.change({ sending: [...this.current.sending, { id, name, part: 0, cancel }] });
    const progress = (part: number) =>
      this.change({ sending: this.current.sending.map((one) => (one.id === id ? { ...one, part } : one)) });
    // One after another, so that they arrive in this order.
    const shared = this.sharingFiles.then(async () => {
      try {
        off.signal.throwIfAborted();
        const key = files.newKey();
        const bare = await withoutDetails(file);
        const sealed = await files.seal(bare, key);
        off.signal.throwIfAborted();
        const at = await files.upload(sealed, this.room.id, progress, off.signal);
        const told = { id: at, key, name, type: file.type, size: bare.size };
        this.room.sendApp("file", files.write(told));
        this.addLine(this.current.me?.name ?? "", true, "", told);
      } catch (error) {
        if (!off.signal.aborted) throw error;
      } finally {
        over();
      }
    });
    this.sharingFiles = shared.catch(() => undefined);
    return shared;
  }

  /** Throws on text longer than the room takes. */
  say(text: string): void {
    this.room.chat(text);
    this.addLine(this.current.me?.name ?? "", true, text);
  }

  /** Rejects as `capture` does. */
  async toggle(source: Source): Promise<void> {
    if (this.asking.has(source)) return;
    await (this.current.own[source] === undefined ? this.start(source) : this.stop(source));
  }

  /** Goes over to the device now chosen, if one is in use. Rejects as `capture` does. */
  renew(source: "camera" | "mic"): Promise<void> {
    const renewed = this.renewing.then(async () => {
      if (this.current.own[source] === undefined) return;
      // Some phones open no second camera while the first is on.
      this.current.own[source].stop();
      try {
        await this.start(source);
      } catch (error) {
        await this.stop(source);
        throw error;
      }
    });
    this.renewing = renewed.catch(() => undefined);
    return renewed;
  }

  /** Sends nothing more, until someone turns it on again. */
  async hush(): Promise<void> {
    await Promise.all((["camera", "mic", "screen"] as const).map((source) => this.stop(source)));
  }

  frames(): Promise<FrameStats> {
    return this.call.stats();
  }

  private async start(source: Source): Promise<void> {
    this.asking.add(source);
    try {
      const tracks = (await capture(source)).getTracks();
      if (this.current.ended !== undefined) {
        for (const track of tracks) track.stop();
        return;
      }
      for (const track of tracks) {
        const slot = source === "screen" && track.kind === "audio" ? "screen_audio" : source;
        // A screen may end its sound alone, but its picture ends both.
        track.onended = () => void (slot === "screen_audio" ? this.send(slot, null) : this.stop(source));
        await this.send(slot, track);
      }
    } finally {
      this.asking.delete(source);
    }
  }

  private async stop(source: Source): Promise<void> {
    await this.send(source, null);
    if (source === "screen") await this.send("screen_audio", null);
  }

  private async send(slot: Slot, track: MediaStreamTrack | null): Promise<void> {
    const before = this.current.own[slot];
    before?.stop();
    if (slot === "mic" && (before === undefined) !== (track === null)) play(track === null ? "mic-off" : "mic-on");
    this.change({ own: { ...this.current.own, [slot]: track ?? undefined } });
    await this.call.setTrack(slot, track);
  }

  private onEvent(event: RoomEvent): void {
    switch (event.type) {
      case "knock": {
        // After a reload the same person knocks anew, with another applicant id.
        const others = this.current.knocks.filter((knock) => knock.fingerprint !== event.fingerprint);
        if (others.length === this.current.knocks.length) play("knock");
        this.change({ knocks: [...others, event] });
        break;
      }
      case "knock_gone":
        this.change({ knocks: this.current.knocks.filter((knock) => knock.applicant !== event.applicant) });
        break;
      case "epoch": {
        const me = event.members.find((member) => member.leaf === event.leaf);
        const inside = new Set(event.members.map((member) => member.fingerprint));
        this.soundMoves(inside);
        this.change({
          me,
          members: event.members,
          safetyCode: event.safety_code,
          epoch: event.number,
          since: this.current.since || Date.now(),
          knocks: me?.admin ? this.current.knocks : [],
        });
        break;
      }
      case "chat":
        play("message");
        this.addLine(this.nameOf(event.leaf), false, event.text);
        break;
      case "app": {
        const file = event.app_type === "file" ? files.read(event.data) : undefined;
        if (file === undefined) break;
        play("message");
        this.addLine(this.nameOf(event.leaf), false, "", file);
        break;
      }
      case "ended":
        for (const track of Object.values(this.current.own)) track?.stop();
        for (const { cancel } of this.current.sending) cancel();
        this.call.close();
        if (this.current.me !== undefined) play("end");
        // There is no room at this link.
        if (event.reason === "denied") history.replaceState(null, "", location.pathname + location.search);
        this.change({ ended: event.reason, own: {}, tracks: new Map() });
        break;
    }
  }

  /** Whoever reloads takes a new leaf under the same fingerprint, and is no news. */
  private soundMoves(inside: ReadonlySet<string>): void {
    const { members } = this.current;
    if (members.length === 0) return;
    const gone = members.filter((member) => !inside.has(member.fingerprint));
    for (const { leaf } of gone) this.sharing.delete(leaf);
    if (inside.size > members.length - gone.length) play("enter");
    else if (gone.length > 0) play("leave");
  }

  private nameOf(leaf: number): string {
    return this.current.members.find((member) => member.leaf === leaf)?.name ?? "Someone who left";
  }

  private addLine(from: string, own: boolean, text: string, file?: files.SharedFile): void {
    const { chat } = this.current;
    this.change({ chat: [...chat, { id: chat.length, from, own, text, file }] });
  }

  private change(part: Partial<View>): void {
    this.current = { ...this.current, ...part };
    for (const watcher of this.watchers) watcher();
  }
}

/** Ends with `denied` if the server asks for another password. */
export async function open(opening: Opening): Promise<Session> {
  return new Session(await Room.create({ server, ...opening }), false, opening);
}

/** Knocks at the room `link` names. */
export async function knock(name: string, link: string): Promise<Session> {
  return new Session(await Room.join({ server, link, name }), false);
}

/** Comes back after a reload, if this tab was in the room. */
export async function restore(link: string): Promise<Session | undefined> {
  if (link === "") return undefined;
  const room = await Room.restore({ server, link }).catch(() => undefined);
  return room && new Session(room, true);
}
