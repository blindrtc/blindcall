import type { Mode } from "@blindrtc/sdk";
import { useState } from "react";

import { enter, type Session } from "@/call/session";
import { Button } from "@/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/card";
import { Input } from "@/components/input";
import { cn } from "@/lib/utils";
import { Door } from "@/screens/Door";

const MODES: { mode: Mode; title: string; about: string }[] = [
  { mode: "p2p", title: "Direct", about: "Up to 4 people. They see each other's IP address." },
  { mode: "sfu", title: "Through the server", about: "Up to 100 people. The server cannot see or hear." },
];

export function Naming({ link, onSession }: { link: string; onSession: (session: Session) => void }) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("p2p");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const invited = link !== "";

  const go = async () => {
    setBusy(true);
    setProblem("");
    try {
      onSession(await enter(name.trim(), link, mode));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  return (
    <Door>
      <div className="w-full max-w-md space-y-3">
        <Card>
          <CardHeader>
            <CardTitle>{invited ? "Join a call" : "Start a call"}</CardTitle>
            <CardDescription>
              Everything you send is encrypted to the people in this room. No server on the way can open it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void go();
              }}
            >
              <Input
                autoFocus
                required
                maxLength={64}
                autoComplete="nickname"
                aria-label="Your name"
                placeholder="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              {invited ? null : (
                <fieldset className="grid gap-2 sm:grid-cols-2">
                  <legend className="sr-only">How the call travels</legend>
                  {MODES.map((one) => (
                    <label
                      key={one.mode}
                      className={cn(
                        "cursor-pointer rounded-lg border p-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                        mode === one.mode ? "border-primary bg-muted" : "hover:bg-muted/50",
                      )}
                    >
                      <input
                        type="radio"
                        name="mode"
                        className="sr-only"
                        checked={mode === one.mode}
                        onChange={() => setMode(one.mode)}
                      />
                      <span className="font-medium">{one.title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{one.about}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {problem === "" ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {problem}
                </p>
              )}
              <Button type="submit" size="lg" className="w-full" disabled={busy || name.trim() === ""}>
                {invited ? "Ask to join" : "Open the room"}
              </Button>
            </form>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Other participants may be recording this call.
        </p>
      </div>
    </Door>
  );
}
