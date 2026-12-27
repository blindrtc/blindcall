// Files on their way from one person to the others. The service that holds them
// sees only what `seal` makes; what they are and how to open them goes through
// the chat.

/** What the chat tells the others about a file. */
export interface SharedFile {
  id: string;
  /** For this file alone, in hex. */
  key: string;
  name: string;
  type: string;
  size: number;
}

/** What is shown, and not only downloaded. Nothing that can hold code, such as SVG. */
export const PICTURES: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
};

/** A file is sealed in pieces, so that no more than one is in memory at a time. */
const CHUNK = 1 << 20;
const TAG = 16;

const chunksOf = (size: number) => Math.max(1, Math.ceil(size / CHUNK));

export const sealedSize = (size: number) => size + chunksOf(size) * TAG;

export function newKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function importKey(key: string): Promise<CryptoKey> {
  const bytes = Uint8Array.from(key.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** The place of a chunk and whether it is the last, so that none can be moved or left out. */
function nonce(index: number, count: number) {
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(4, index);
  iv[11] = index === count - 1 ? 1 : 0;
  return { name: "AES-GCM", iv };
}

export async function seal(file: Blob, key: string): Promise<Blob> {
  const secret = await importKey(key);
  const count = chunksOf(file.size);
  const sealed: Blob[] = [];
  for (let index = 0; index < count; index++) {
    const chunk = await file.slice(index * CHUNK, (index + 1) * CHUNK).arrayBuffer();
    sealed.push(new Blob([await crypto.subtle.encrypt(nonce(index, count), secret, chunk)]));
  }
  return new Blob(sealed);
}

/** Rejects unless `sealed` is all of the file, as it was sealed. */
export async function open(
  sealed: ReadableStream<Uint8Array<ArrayBuffer>>,
  { key, size }: Pick<SharedFile, "key" | "size">,
  onProgress: (part: number) => void,
): Promise<Blob> {
  const secret = await importKey(key);
  const reader = sealed.getReader();
  const count = chunksOf(size);
  const opened: Blob[] = [];
  let rest = new Uint8Array(0);
  for (let index = 0; index < count; index++) {
    const chunk = new Uint8Array(Math.min(CHUNK, size - index * CHUNK) + TAG);
    let filled = 0;
    while (filled < chunk.length) {
      if (rest.length === 0) {
        const { value, done } = await reader.read();
        if (done) throw new Error("the file is cut short");
        rest = value;
      }
      const part = rest.subarray(0, chunk.length - filled);
      chunk.set(part, filled);
      filled += part.length;
      rest = rest.subarray(part.length);
    }
    opened.push(new Blob([await crypto.subtle.decrypt(nonce(index, count), secret, chunk)]));
    onProgress((index + 1) / count);
  }
  if (rest.length > 0 || !(await reader.read()).done) throw new Error("the file is longer than it was said to be");
  return new Blob(opened);
}

/** The most bytes a sealed file may have, or none if nobody takes files here. */
export async function limit(): Promise<number | undefined> {
  const text = await fetch("/files").then((answer) => (answer.ok ? answer.text() : ""), () => "");
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

const REFUSALS: Record<number, string> = {
  413: "It is too large for this server.",
  507: "The server has no space for it now.",
};

/** Resolves with the file's id. */
export function upload(sealed: Blob, room: string, onProgress: (part: number) => void, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    // `fetch` does not tell how far an upload is.
    const request = new XMLHttpRequest();
    request.upload.onprogress = ({ loaded }) => onProgress(loaded / sealed.size);
    request.onload = () =>
      request.status === 201 ? resolve(request.responseText) : reject(new Error(REFUSALS[request.status] ?? "Try it again."));
    request.onerror = () => reject(new Error("The connection failed."));
    signal.addEventListener("abort", () => {
      request.abort();
      reject(signal.reason);
    });
    request.open("POST", "/files");
    request.setRequestHeader("Room-Id", room);
    request.send(sealed);
  });
}

export async function download(file: SharedFile, onProgress: (part: number) => void): Promise<Blob> {
  const answer = await fetch(`/files/${file.id}`);
  if (answer.status === 404) throw new Error("This file is no longer there.");
  if (!answer.ok || answer.body === null) throw new Error("The file did not arrive.");
  return open(answer.body, file, onProgress).catch(() => {
    throw new Error("The file did not arrive whole.");
  });
}

export function write(file: SharedFile): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(file));
}

/** What someone's app told about a file, if it leads to one. */
export function read(data: Uint8Array): SharedFile | undefined {
  let told: Partial<Record<keyof SharedFile, unknown>> | null;
  try {
    told = JSON.parse(new TextDecoder().decode(data));
  } catch {
    return undefined;
  }
  const { id, key, name, type, size } = told ?? {};
  if (typeof id !== "string" || !/^[0-9a-f]{32}$/.test(id)) return undefined;
  if (typeof key !== "string" || !/^[0-9a-f]{64}$/.test(key)) return undefined;
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) return undefined;
  if (typeof name !== "string" || typeof type !== "string") return undefined;
  return { id, key, name: fileName(name, type), type, size };
}

/** Control characters, those that turn the writing around, and what some system does not take. */
const FORBIDDEN = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}/\\:*?"<>|]|[. ]$|^$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/iu;
const MAX_NAME_BYTES = 255;

/** The name as it is or, if it could deceive someone or not be saved, another with its extension. */
export function fileName(name: string, type: string): string {
  if (!FORBIDDEN.test(name) && new TextEncoder().encode(name).length <= MAX_NAME_BYTES) return name;
  // Never the type's before the name's: that would hide a program behind a picture.
  const extension = /\.([a-z0-9]{1,10})[. ]*$/i.exec(name)?.[1] ?? PICTURES[type];
  return extension === undefined ? "attachment" : `attachment.${extension}`;
}
