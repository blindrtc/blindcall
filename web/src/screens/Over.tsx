import type { EndReason } from "@/call/session";
import { Button } from "@/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/card";
import { Door } from "@/screens/Door";

/** Whoever is `denied` a room is asked for the password instead. */
type Reason = Exclude<EndReason, "denied">;

const REASONS: Record<Reason, string> = {
  left: "You left the call.",
  removed: "An admin removed you from the room.",
  replaced: "You are in this room in another tab.",
  no_answer: "Nobody let you in within five minutes.",
  unsupported: "This page and the server do not speak the same version.",
  full: "The room is full.",
};

export function Over({ reason }: { reason: Reason }) {
  const startAnew = () => {
    history.replaceState(null, "", location.pathname);
    location.reload();
  };
  return (
    <Door>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Call ended</CardTitle>
          <CardDescription>{REASONS[reason]}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <Button size="lg" onClick={() => location.reload()}>
            Ask to join again
          </Button>
          <Button size="lg" variant="secondary" onClick={startAnew}>
            Start another call
          </Button>
        </CardContent>
      </Card>
    </Door>
  );
}
