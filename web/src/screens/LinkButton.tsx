import { Check, Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { encode } from "uqr";

import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Input } from "@/components/input";

/** The room's link, to send to someone or to hold up to their phone. */
export function LinkButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = location.href;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("The link was not copied", { description: "Copy it from the address bar." });
    }
  };
  return (
    <>
      <Button variant="secondary" size="icon" aria-label="Room link" onClick={() => setOpen(true)}>
        <Link2 />
      </Button>
      {open ? (
        <Dialog title="Room link" className="w-[min(24rem,calc(100vw-2rem))]" onClose={() => setOpen(false)}>
          <div className="min-h-0 space-y-4 overflow-y-auto p-4">
            <div className="flex gap-2">
              <Input readOnly aria-label="Link" value={link} onFocus={(event) => event.target.select()} />
              <Button className="w-24" onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <Code text={link} />
            <p className="text-center text-xs text-muted-foreground">
              Whoever has it can only knock. An admin lets them in.
            </p>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

/** Light in a dark theme too: some phones do not read it the other way round. */
function Code({ text }: { text: string }) {
  const border = 4;
  const { data, size } = encode(text, { border });
  const dark = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")));
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="QR code of the link"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto w-full max-w-72 rounded-lg"
    >
      <path fill="#fff" d={`M0 0h${size}v${size}h-${size}z`} />
      <path fill="#000" d={dark.join("")} />
    </svg>
  );
}
