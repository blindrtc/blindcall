import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button } from "@/components/button";
import { settled } from "@/lib/leaving";
import { cn } from "@/lib/utils";

/** Open for as long as it is there. `onClose` comes once it is out of sight. */
export function Dialog(props: { title: string; className?: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState(false);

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
      aria-label={props.title}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] max-w-none overflow-hidden rounded-xl border bg-background text-sm text-foreground shadow-2xl transition duration-150 backdrop:bg-black/50 backdrop:transition-opacity backdrop:duration-150 animate-grow-in backdrop:animate-fade-in",
        props.className,
        leaving && "pointer-events-none scale-97 opacity-0 backdrop:opacity-0",
      )}
      onClose={props.onClose}
      onCancel={(event) => {
        event.preventDefault();
        setLeaving(true);
      }}
      // The backdrop is part of the dialog, which its contents cover whole.
      onClick={(event) => event.target === event.currentTarget && setLeaving(true)}
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b pr-2 pl-4">
          <h2 className="font-medium">{props.title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setLeaving(true)}>
            <X />
          </Button>
        </header>
        {props.children}
      </div>
    </dialog>
  );
}
