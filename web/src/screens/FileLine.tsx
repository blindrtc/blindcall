import { Download, Eye, File as FileIcon, X } from "lucide-react";
import { useEffect, useState } from "react";

import { download, fileName, PICTURES, type SharedFile } from "@/call/files";
import type { Sending } from "@/call/session";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";

/** One that someone shared. Nothing is fetched before a click asks for it. */
export function FileLine({ file }: { file: SharedFile }) {
  const [part, setPart] = useState<number>();
  const [problem, setProblem] = useState("");
  const [opened, setOpened] = useState<Blob>();
  const [picture, setPicture] = useState("");
  const [large, setLarge] = useState(false);

  useEffect(() => () => URL.revokeObjectURL(picture), [picture]);

  const get = async (then: (opened: Blob) => void) => {
    if (part !== undefined) return;
    setProblem("");
    try {
      if (opened === undefined) setPart(0);
      const whole = opened ?? (await download(file, setPart));
      setOpened(whole);
      then(whole);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setPart(undefined);
    }
  };
  const save = (whole: Blob) => {
    const url = URL.createObjectURL(whole);
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  // Of a type that holds no code, whatever is in it.
  const show = (whole: Blob) => setPicture(URL.createObjectURL(new Blob([whole], { type: file.type })));

  return (
    <div className="mt-1 rounded-lg border p-2.5">
      <Name name={file.name} about={sizeOf(file.size)} />
      {part === undefined ? null : <Bar part={part} />}
      {problem === "" ? null : (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {problem}
        </p>
      )}
      {picture === "" ? null : (
        <button type="button" aria-label={`Enlarge ${file.name}`} className="mt-2 block w-full" onClick={() => setLarge(true)}>
          <img
            src={picture}
            alt={file.name}
            className="max-h-80 w-full rounded-md object-contain"
            onError={() => {
              setPicture("");
              setProblem("This is not a picture.");
            }}
          />
        </button>
      )}
      {large ? (
        <Dialog title={file.name} className="w-fit max-w-[calc(100vw-2rem)]" onClose={() => setLarge(false)}>
          <img
            src={picture}
            alt={file.name}
            className="max-h-[calc(100dvh-5rem)] min-w-48 max-w-full object-contain"
          />
        </Dialog>
      ) : null}
      <div className="mt-2 flex gap-1.5">
        {file.type in PICTURES && picture === "" ? (
          <Button size="sm" variant="secondary" disabled={part !== undefined} onClick={() => get(show)}>
            <Eye />
            Show
          </Button>
        ) : null}
        <Button size="sm" variant="secondary" disabled={part !== undefined} onClick={() => get(save)}>
          <Download />
          Download
        </Button>
      </div>
    </div>
  );
}

/** One that waits for the message to be sent. */
export function AttachedLine({ file, onDetach }: { file: File; onDetach: () => void }) {
  const name = fileName(file.name, file.type);
  const [picture, setPicture] = useState("");

  useEffect(() => {
    if (!(file.type in PICTURES)) return;
    const url = URL.createObjectURL(file);
    setPicture(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <li className="flex items-center gap-2 rounded-lg border bg-background p-1.5 pl-2 text-sm">
      {picture === "" ? null : (
        <img src={picture} alt="" className="size-8 shrink-0 rounded object-cover" onError={() => setPicture("")} />
      )}
      <Name name={name} about={sizeOf(file.size)} />
      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Take ${name} back`} onClick={onDetach}>
        <X />
      </Button>
    </li>
  );
}

export function SendingLine({ name, part, cancel }: Sending) {
  return (
    <div role="group" aria-label={`Sending ${name}`} className="mt-3 rounded-lg border p-2.5 text-sm">
      <div className="flex items-center gap-2">
        <Name name={name} about="Sending" />
        <Button size="icon-sm" variant="ghost" aria-label="Cancel" onClick={cancel}>
          <X />
        </Button>
      </div>
      <Bar part={part} />
    </div>
  );
}

/** Cut in its middle if it is long: its end tells what it is. */
function Name({ name, about }: { name: string; about: string }) {
  const end = name.slice(-12);
  return (
    <p className="flex min-w-0 flex-1 items-center gap-2">
      <FileIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1" title={name}>
        <span className="truncate">{name.slice(0, -12)}</span>
        <span className="shrink-0 whitespace-pre">{end}</span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{about}</span>
    </p>
  );
}

function Bar({ part }: { part: number }) {
  return (
    <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${part * 100}%` }} />
    </div>
  );
}

function sizeOf(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
