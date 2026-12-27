import { Paperclip, SendHorizonal } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import type { Line, Sending } from "@/call/session";
import { Button } from "@/components/button";
import { cn } from "@/lib/utils";
import { AttachedLine, FileLine, SendingLine } from "@/screens/FileLine";

const MAX_CHARACTERS = 4000;

interface Props {
  lines: readonly Line[];
  sending: readonly Sending[];
  /** What goes with the next message. */
  attached: readonly File[];
  /** `text` may be empty if something is attached. */
  onSend: (text: string) => void;
  /** Left out where files are not taken. */
  onAttach?: (files: FileList) => void;
  onDetach: (file: File) => void;
}

export function Chat({ lines, sending, attached, onSend, onAttach, onDetach }: Props) {
  const [text, setText] = useState("");
  const foot = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const ready = text.trim() !== "" || attached.length > 0;

  // In braces: newer browsers return a promise, which React would call as a cleanup.
  useEffect(() => {
    foot.current?.scrollIntoView({ block: "end" });
  }, [lines.length, sending.length]);

  const send = () => {
    if (!ready) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing said yet. Only the people in this room can read what goes here, and nobody who comes later.
          </p>
        ) : null}
        <ol aria-label="Messages">
          {lines.map((line, index) => {
            const before = lines[index - 1];
            const goesOn = before?.from === line.from && before.own === line.own;
            return (
              <li key={line.id} className={cn("text-sm", goesOn ? "mt-1" : "mt-3 first:mt-0")}>
                {goesOn ? null : <span className="font-medium">{line.own ? "You" : line.from}</span>}
                {line.file ? <FileLine file={line.file} /> : <Text text={line.text} />}
              </li>
            );
          })}
        </ol>
        {sending.map((one) => (
          <SendingLine key={one.id} {...one} />
        ))}
        <div ref={foot} />
      </div>
      <form
        className="m-3 mt-0 shrink-0 cursor-text rounded-xl border bg-muted/40 transition-colors focus-within:border-ring"
        onClick={() => field.current?.focus()}
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {attached.length === 0 ? null : (
          <ul aria-label="Attached" className="max-h-48 space-y-1.5 overflow-y-auto p-2 pb-0">
            {attached.map((file, index) => (
              <AttachedLine key={index} file={file} onDetach={() => onDetach(file)} />
            ))}
          </ul>
        )}
        <textarea
          ref={field}
          rows={1}
          value={text}
          maxLength={MAX_CHARACTERS}
          aria-label="Message"
          placeholder="Say something"
          // 16 px on a phone, where Safari zooms in on anything smaller.
          className="block field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent px-3 pt-2.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
          onChange={(event) => setText(event.target.value)}
          onPaste={(event) => {
            if (onAttach === undefined || event.clipboardData.files.length === 0) return;
            event.preventDefault();
            onAttach(event.clipboardData.files);
          }}
          onKeyDown={(event) => {
            // Enter also ends a word in an input method, such as one for Japanese.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
        />
        <div className="flex items-center gap-2 p-2">
          {onAttach ? (
            <>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                aria-label="Attach a file"
                onChange={(event) => {
                  if (event.target.files) onAttach(event.target.files);
                  // So that the same one can be picked again.
                  event.target.value = "";
                }}
              />
              <Button type="button" size="icon" variant="ghost" aria-label="Attach" onClick={() => picker.current?.click()}>
                <Paperclip />
              </Button>
            </>
          ) : null}
          <span className="flex-1 pl-1 text-xs text-muted-foreground pointer-coarse:invisible">
            Shift + Enter for a new line
          </span>
          <Button type="submit" size="icon" disabled={!ready} aria-label="Send">
            <SendHorizonal />
          </Button>
        </div>
      </form>
    </>
  );
}

/** Links open on a click and are never fetched before: that would tell whoever
 * owns the address who is in the room. */
function Text({ text }: { text: string }) {
  return (
    <p className="break-words whitespace-pre-wrap text-muted-foreground">
      {text.split(/(https?:\/\/[^\s<]+)/g).map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {part}
          </a>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </p>
  );
}
