import { useState, useSyncExternalStore } from "react";

import type { Session } from "@/call/session";
import { Broken } from "@/screens/Broken";
import { InCall } from "@/screens/InCall";
import { Knocking } from "@/screens/Knocking";
import { Naming } from "@/screens/Naming";
import { Over } from "@/screens/Over";

export function App({ restored }: { restored: Session | undefined }) {
  const [session, setSession] = useState(restored);
  if (session === undefined) {
    return <Naming link={location.hash.slice(1)} onSession={setSession} />;
  }
  return <Call session={session} onSession={setSession} />;
}

function Call({ session, onSession }: { session: Session; onSession: (session: Session) => void }) {
  const view = useSyncExternalStore(session.subscribe, session.view);
  if (view.ended === "denied") return <Naming link="" refused={session.opening} onSession={onSession} />;
  if (view.ended !== undefined) return <Over reason={view.ended} />;
  if (view.me === undefined) return <Knocking session={session} connected={view.connected} />;
  return (
    <Broken onBroken={() => void session.hush()}>
      <InCall session={session} view={view} />
    </Broken>
  );
}
