// What happens to a file on its way, without a page.

import { expect, test } from "@playwright/test";

import { fileName, newKey, open, read, seal, sealedSize } from "../src/call/files";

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
