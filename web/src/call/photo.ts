// A photo tells where and when it was taken, with what, and often holds a small
// copy of itself from before it was cut. None of that is needed to see it.

const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
const REMARK = 0xfe;
/** Those an application may write what it likes into: 0xe0 to 0xef. */
const isApplications = (marker: number) => marker >= 0xe0 && marker <= 0xef;
const EXIF = 0xe1;
const ORIENTATION = 0x0112;

/** The same picture, bit for bit, or `file` itself if it is no JPEG. Rejects one it cannot read. */
export async function withoutDetails(file: Blob): Promise<Blob> {
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (first !== 0xff || second !== START) return file;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kept: Uint8Array<ArrayBuffer>[] = [bytes.subarray(0, 2)];
  for (let at = 2; ; ) {
    const marker = bytes[at + 1];
    // Whatever follows the end is not this picture: a phone may put a film there.
    if (bytes[at] === 0xff && marker === END) return new Blob([...kept, bytes.subarray(at, at + 2)]);
    const end = at + 2 + (((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));
    if (bytes[at] !== 0xff || marker === undefined || end < at + 4 || end > bytes.length) {
      throw new Error("Where it was taken could not be left out. To send it as it is, put it in a zip.");
    }
    const part = bytes.subarray(at, end);
    if (marker === EXIF) {
      const turned = orientation(part.subarray(4));
      if (turned !== undefined) kept.push(held(turned));
    } else if ((!isApplications(marker) && marker !== REMARK) || isForSeeing(part)) {
      kept.push(part);
    }
    at = end;
    if (marker !== SCAN) continue;
    while (at < bytes.length && !(bytes[at] === 0xff && !isPartOfScan(bytes[at + 1]))) at++;
    kept.push(bytes.subarray(end, at));
  }
}

/** After 0xff: a plain 0xff in the picture, or a mark from which to go on. */
const isPartOfScan = (next: number | undefined) => next === 0 || (next !== undefined && next >= 0xd0 && next <= 0xd7);

/** What the colours mean: JFIF, a colour profile, Adobe's transform. */
function isForSeeing(part: Uint8Array): boolean {
  const name = String.fromCharCode(...part.subarray(4, 16));
  return ["JFIF\0", "ICC_PROFILE\0", "Adobe"].some((start) => name.startsWith(start));
}

/** How the phone was held, from 1 to 8. Without it the picture would lie on its side. */
function orientation(exif: Uint8Array): number | undefined {
  if (String.fromCharCode(...exif.subarray(0, 6)) !== "Exif\0\0") return undefined;
  const tiff = new DataView(exif.buffer, exif.byteOffset + 6, exif.byteLength - 6);
  try {
    const isLittle = tiff.getUint16(0) === 0x4949;
    const list = tiff.getUint32(4, isLittle);
    for (let index = 0; index < tiff.getUint16(list, isLittle); index++) {
      const entry = list + 2 + index * 12;
      if (tiff.getUint16(entry, isLittle) === ORIENTATION) return tiff.getUint16(entry + 8, isLittle);
    }
  } catch {
    // It ends too early, and says nothing that could be kept.
  }
  return undefined;
}

/** An Exif part with nothing but the orientation. */
function held(turned: number): Uint8Array<ArrayBuffer> {
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0];
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8];
  const list = [0, 1, ORIENTATION >> 8, ORIENTATION & 255, 0, 3, 0, 0, 0, 1, 0, turned & 255, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([0xff, EXIF, 0, 2 + exif.length + tiff.length + list.length, ...exif, ...tiff, ...list]);
}
