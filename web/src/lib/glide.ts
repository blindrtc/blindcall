import { flushSync } from "react-dom";

import { settings } from "@/settings/settings";

/** Lets the pictures that `change` moves glide there, where the browser can and nobody minds. */
export function glide(change: () => void): void {
  const still = !settings().animations || matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("startViewTransition" in document)) return change();
  document.startViewTransition(() => flushSync(change));
}
