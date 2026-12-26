import { SendHorizonal } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import type { Line } from "@/call/session";
import { Button } from "@/components/button";
import { Textarea } from "@/components/textarea";
import { cn } from "@/lib/utils";

const MAX_CHARACTERS = 4000;

export function Chat({ lines, onSay }: { lines: readonly Line[]; onSay: (text: string) => void }) {
  const [text, setText] = useState("");
  const foot = useRef<HTMLDivElement>(null);
  const ready = text.trim() !== "";

  useEffect(() => foot.current?.scrollIntoView({ block: "end" }), [lines.length]);

  const send = () => {
    if (!ready) return;
    onSay(text.trim());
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
                <Text text={line.text} />
              </li>
            );
          })}
        </ol>
        <div ref={foot} />
      </div>
      <form
        className="relative border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <Textarea
          rows={1}
          value={text}
          maxLength={MAX_CHARACTERS}
          aria-label="Message"
          placeholder="Say something"
          className="max-h-40 min-h-10 resize-none pr-11"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter also ends a word in an input method, such as one for Japanese.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
        />
        <Button type="submit" size="icon" className="absolute right-4 bottom-4" disabled={!ready} aria-label="Send">
          <SendHorizonal />
        </Button>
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
