import type { Mode } from "@blindrtc/sdk";
import { useState } from "react";

import { knock, open, type Opening, type Session } from "@/call/session";
import { Button } from "@/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/card";
import { Input } from "@/components/input";
import { cn } from "@/lib/utils";
import { Door } from "@/screens/Door";

const MODES: { mode: Mode; title: string; about: string }[] = [
  { mode: "p2p", title: "Direct", about: "Up to 4 people. They see each other's IP address." },
  { mode: "sfu", title: "Through the server", about: "Up to 100 people. The server cannot see or hear." },
];

interface Props {
  link: string;
  /** What the server just refused to open a room with. */
  refused?: Opening | undefined;
  onSession: (session: Session) => void;
}

function whyRefused(refused: Opening | undefined): string {
  if (refused === undefined) return "";
  return refused.password === ""
    ? "This server asks for a password to open a room."
    : "That is not the server's password.";
}

export function Naming({ link, refused, onSession }: Props) {
  const [name, setName] = useState(refused?.name ?? "");
  const [mode, setMode] = useState<Mode>(refused?.mode ?? "p2p");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(whyRefused(refused));
  const invited = link !== "";

  const go = async () => {
    setBusy(true);
    setProblem("");
    try {
      onSession(await (invited ? knock(name.trim(), link) : open({ name: name.trim(), mode, password })));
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
                autoFocus={refused === undefined}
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
              {refused === undefined ? null : (
                <Input
                  autoFocus
                  required
                  type="password"
                  autoComplete="current-password"
                  aria-label="Server password"
                  placeholder="Server password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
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
