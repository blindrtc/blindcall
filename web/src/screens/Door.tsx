import type { ReactNode } from "react";

import { Wordmark } from "@/screens/Wordmark";
import { SettingsButton } from "@/settings/Settings";

/// Every screen outside a call: naming yourself, waiting to be let in, and being told
/// it is over. They are one screen at three moments, so the mark sits in one place and
/// does not appear and disappear as somebody moves between them.
export function Door({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex flex-col min-h-dvh items-center justify-center p-6">
      <Wordmark className="absolute left-6 top-6" />
      <div className="absolute top-6 right-6">
        <SettingsButton />
      </div>
      {children}
    </div>
  );
}
