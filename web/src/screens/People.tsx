import { Shield } from "lucide-react";
import { Fragment } from "react";

import type { Session, View } from "@/call/session";
import { Button } from "@/components/button";

export function People({ session, view }: { session: Session; view: View }) {
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-3 text-sm">
      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 font-medium">
          <Shield className="size-4" />
          Safety code
        </h3>
        <p
          className="grid grid-cols-3 gap-y-1 rounded-lg bg-muted px-2 py-3 text-center font-mono text-lg"
          data-testid="safety-code"
        >
          {view.safetyCode.split(" ").map((digits, index) => (
            <Fragment key={index}>
              {index > 0 ? " " : null}
              <span>{digits}</span>
            </Fragment>
          ))}
        </p>
        <p className="text-xs text-muted-foreground">
          Read it to each other aloud, not in the chat. If everyone has the same code, nobody is between you. It
          changes when someone comes or goes, and at least every ten minutes.
        </p>
      </section>
      <ul aria-label="Members" className="space-y-3">
        {view.members.map((member) => {
          const own = member.leaf === view.me?.leaf;
          return (
            <li key={member.leaf} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{member.name}</span>
                {own ? <span className="text-xs text-muted-foreground">you</span> : null}
                {member.admin ? (
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">admin</span>
                ) : null}
              </div>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">Fingerprint</summary>
                <code className="break-words">{member.fingerprint}</code>
              </details>
              {view.me?.admin && !own ? (
                <div className="flex gap-2">
                  <Button size="xs" variant="secondary" onClick={() => session.setAdmin(member, !member.admin)}>
                    {member.admin ? "Take admin away" : "Make admin"}
                  </Button>
                  <Button size="xs" variant="destructive" onClick={() => session.remove(member)}>
                    Remove
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
