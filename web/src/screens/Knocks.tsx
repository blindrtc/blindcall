import type { Knock, Session } from "@/call/session";
import { Button } from "@/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/card";

/** Over the call, not in its way: the call goes on while someone waits. */
export function Knocks({ session, knocks }: { session: Session; knocks: readonly Knock[] }) {
  return (
    <div className="absolute top-3 right-3 left-3 z-10 max-h-[60%] space-y-2 overflow-y-auto sm:left-auto sm:w-80">
      {knocks.map((knock) => (
        <Card key={knock.applicant} size="sm" role="alertdialog" aria-label={`${knock.name} wants to join`} className="shadow-lg">
          <CardHeader>
            <CardTitle className="break-words">{knock.name} wants to join</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Anyone can claim a name. If you are not sure, ask them for this fingerprint over another channel.
              <code className="mt-1 block break-words text-foreground">{knock.fingerprint}</code>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => session.dismiss(knock)}>
                Ignore
              </Button>
              <Button onClick={() => session.admit(knock)}>Let them in</Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
