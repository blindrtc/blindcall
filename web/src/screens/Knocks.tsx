import type { Knock, Session } from "@/call/session";
import { Button } from "@/components/button";
import { useLeaving } from "@/lib/leaving";
import { cn } from "@/lib/utils";

/** Over the call, not in its way: the call goes on while someone waits. */
export function Knocks({ session, knocks }: { session: Session; knocks: readonly Knock[] }) {
  const { shown, leaving, element } = useLeaving<readonly Knock[], HTMLElement>(knocks.length > 0 ? knocks : undefined);
  return (
    <div aria-live="polite">
      {shown === undefined ? null : (
        <section
          ref={element}
          aria-label="Waiting to join"
          inert={leaving}
          className={cn(
            "absolute top-3 right-3 left-3 z-10 flex max-h-[60%] flex-col rounded-xl border bg-popover text-sm text-popover-foreground shadow-lg transition duration-200 sm:left-auto sm:w-88 starting:-translate-y-2 starting:opacity-0",
            leaving && "-translate-y-2 opacity-0",
          )}
        >
          <header className="shrink-0 space-y-1 border-b px-4 py-3">
            <h2 className="font-medium">{shown.length === 1 ? "Someone wants to join" : `${shown.length} people want to join`}</h2>
            <p className="text-xs text-muted-foreground">
              Anyone can claim a name. If you are not sure, ask them for their fingerprint over another channel.
            </p>
          </header>
          <div className="min-h-0 divide-y overflow-y-auto px-4">
            {shown.map((knock) => (
              <div
                key={knock.applicant}
                role="group"
                aria-label={`${knock.name} wants to join`}
                className="space-y-1.5 py-3 transition-opacity duration-200 starting:opacity-0"
              >
                <div className="flex items-start gap-1.5">
                  <span className="min-w-0 flex-1 py-0.5 font-medium break-words">{knock.name}</span>
                  <Button size="sm" variant="ghost" onClick={() => session.dismiss(knock)}>
                    Ignore
                  </Button>
                  <Button size="sm" onClick={() => session.admit(knock)}>
                    Let in
                  </Button>
                </div>
                <code className="block text-[11px] break-words text-muted-foreground">{knock.fingerprint}</code>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
