// What happens to a file on its way, without a page.

import { expect, test } from "@playwright/test";

import { fileName, newKey, open, read, seal, sealedSize } from "../src/call/files";
import { withoutDetails } from "../src/call/photo";

const MIB = 1 << 20;

/** Bytes that differ from place to place. */
const bytes = (size: number) => Uint8Array.from({ length: size }, (_, at) => (at * 31 + (at >> 12)) % 251);

for (const size of [0, 1, MIB - 1, MIB, MIB + 1, 2.5 * MIB]) {
  test(`a file of ${size} bytes comes out as it went in`, async () => {
    const key = newKey();
    const sealed = await seal(new Blob([bytes(size)]), key);
    expect(sealed.size).toBe(sealedSize(size));
    const opened = await open(sealed.stream(), { key, size }, () => undefined);
    const came = new Uint8Array(await opened.arrayBuffer());
    expect(came.length).toBe(size);
    expect(bytes(size).every((byte, at) => byte === came[at])).toBe(true);
  });
}

test("a file that was changed on the way, or is not the size it was said to be, does not open", async () => {
  const key = newKey();
  const size = 2.5 * MIB;
  const sealed = new Uint8Array(await (await seal(new Blob([bytes(size)]), key)).arrayBuffer());
  const chunk = MIB + 16;
  const flipped = sealed.slice();
  flipped[chunk + 5]! ^= 1;
  const swapped = new Uint8Array([
    ...sealed.subarray(chunk, 2 * chunk),
    ...sealed.subarray(0, chunk),
    ...sealed.subarray(2 * chunk),
  ]);
  const opening = (data: Uint8Array<ArrayBuffer>, said = { key, size }) =>
    open(new Blob([data]).stream(), said, () => undefined);
  await expect(opening(sealed)).resolves.toBeTruthy();
  await expect(opening(flipped)).rejects.toThrow();
  await expect(opening(swapped)).rejects.toThrow();
  await expect(opening(sealed.slice(0, 2 * chunk))).rejects.toThrow();
  await expect(opening(sealed.slice(0, 2 * chunk), { key, size: 2 * MIB })).rejects.toThrow();
  await expect(opening(new Uint8Array([...sealed, 0]))).rejects.toThrow();
  await expect(opening(sealed, { key, size: size - 1 })).rejects.toThrow();
  await expect(opening(sealed, { key: newKey(), size })).rejects.toThrow();
});

test("a name stays as it is unless it could deceive someone or no system takes it", () => {
  const png = "image/png";
  for (const name of ["EKİM AYI SATIŞLAR (1).xlsx", "my-config", ".env", "写真 👨‍👩‍👧.jpg", "a.tar.gz", "console.log"]) {
    expect(fileName(name, "")).toBe(name);
  }
  expect(fileName("rapor: 10/12.pdf", "")).toBe("attachment.pdf");
  expect(fileName("..\\..\\boot.ini", "")).toBe("attachment.ini");
  // Reads as fotoexe.jpg.
  expect(fileName("foto‮gpj.exe", png)).toBe("attachment.exe");
  expect(fileName("line\nbreak.txt", "")).toBe("attachment.txt");
  expect(fileName("NUL.txt", "")).toBe("attachment.txt");
  expect(fileName("setup.exe. ", png)).toBe("attachment.exe");
  expect(fileName(`${"ş".repeat(126)}.txt`, "")).toBe("attachment.txt");
  expect(fileName("", png)).toBe("attachment.png");
  expect(fileName("a/b", "text/html")).toBe("attachment");
});

test("a message about a file is read only if it leads to one", () => {
  const file = { id: "0".repeat(32), key: newKey(), name: "a.txt", type: "text/plain", size: 5 };
  const told = (part: object) => read(new TextEncoder().encode(JSON.stringify({ ...file, ...part })));
  expect(told({})).toEqual(file);
  expect(told({ name: "a/b.txt" })).toEqual({ ...file, name: "attachment.txt" });
  for (const part of [{ id: "../../server" }, { id: 7 }, { key: "00" }, { size: -1 }, { size: 1.5 }, { size: "5" }, { name: 1 }, { type: null }]) {
    expect(told(part), JSON.stringify(part)).toBeUndefined();
  }
  expect(read(new TextEncoder().encode("not JSON"))).toBeUndefined();
  expect(read(new TextEncoder().encode("null"))).toBeUndefined();
});

const text = (words: string) => [...new TextEncoder().encode(words)];
/** One part of a JPEG: its marker, its length and what it holds. */
const part = (marker: number, holds: number[]) => [0xff, marker, (holds.length + 2) >> 8, (holds.length + 2) & 255, ...holds];
/** What a phone writes about a photo, in either byte order: how it was held, and where. */
const details = (turned: number, order: "II" | "MM") => {
  const number = (value: number, size: number) => {
    const bytes = Array.from({ length: size }, (_, at) => (value >> (8 * at)) & 255);
    return order === "II" ? bytes : bytes.reverse();
  };
  const entry = (tag: number, value: number[]) => [...number(tag, 2), ...number(3, 2), ...number(1, 4), ...value];
  return part(0xe1, [
    ...text("Exif\0\0"),
    ...text(order),
    ...number(42, 2),
    ...number(8, 4),
    ...number(2, 2),
    ...entry(0x0100, [...number(40, 2), 0, 0]),
    ...entry(0x0112, [...number(turned, 2), 0, 0]),
    ...text("GPS 41.0082 N 28.9784 E"),
  ]);
};
const JFIF = part(0xe0, text("JFIF\0"));
const COLOURS = part(0xe2, text("ICC_PROFILE\0 colours"));
const PICTURE = [
  ...part(0xdb, [1, 2, 3]),
  ...part(0xda, [4, 5]),
  // A 0xff in the picture itself is followed by 0, or by a mark to start again.
  ...[9, 0xff, 0, 0xe1, 9, 0xff, 0xd3, 9],
  ...part(0xc4, [6]),
  ...part(0xda, [7]),
  ...[8, 8, 0xff, 0xd9],
];

for (const order of ["II", "MM"] as const) {
  test(`a photo keeps its picture, its colours and how it was held, and loses the rest: ${order}`, async () => {
    const taken = [
      ...[0xff, 0xd8],
      ...JFIF,
      ...details(6, order),
      ...part(0xe1, text("http://ns.adobe.com/xap/1.0/\0 place")),
      ...COLOURS,
      ...part(0xe2, text("MPF\0 a second picture")),
      ...part(0xed, text("Photoshop 3.0\0 city")),
      ...part(0xfe, text("a remark")),
      ...PICTURE,
      ...text("a film with its own place"),
    ];
    const kept = [...new Uint8Array(await (await withoutDetails(new Blob([new Uint8Array(taken)]))).arrayBuffer())];
    const held = part(0xe1, [...text("Exif\0\0MM"), 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
    expect(kept).toEqual([0xff, 0xd8, ...JFIF, ...held, ...COLOURS, ...PICTURE]);
  });
}

test("what is no JPEG stays as it is, and one that cannot be read is not sent", async () => {
  const other = new Blob(["GPS in a text"]);
  expect(await withoutDetails(other)).toBe(other);
  const plain = new Uint8Array([0xff, 0xd8, ...JFIF, ...PICTURE]);
  expect(new Uint8Array(await (await withoutDetails(new Blob([plain]))).arrayBuffer())).toEqual(plain);
  for (const broken of [[0xff, 0xd8, 1, 2], [0xff, 0xd8, ...details(6, "MM")], [0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1]]) {
    await expect(withoutDetails(new Blob([new Uint8Array(broken)]))).rejects.toThrow("zip");
  }
});
