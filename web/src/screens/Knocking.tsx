import type { Session } from "@/call/session";
import { Button } from "@/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/card";
import { Door } from "@/screens/Door";

export function Knocking({ session, connected }: { session: Session; connected: boolean }) {
  const [title, description] = !connected
    ? ["Connecting to the server…", "If this takes long, check your internet connection."]
    : session.returning
      ? ["Coming back…", "You were in this room before the page reloaded."]
      : ["Waiting to be let in", "An admin of the room has to let you in before you can see or hear anything."];
  return (
    <Door>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-1 overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Your fingerprint. If the admin asks, read it to them over another channel.
            </p>
            <code className="block text-xs break-words">{session.fingerprint}</code>
          </div>
          <Button variant="secondary" className="w-full" onClick={() => session.leave()}>
            Give up
          </Button>
        </CardContent>
      </Card>
    </Door>
  );
}
