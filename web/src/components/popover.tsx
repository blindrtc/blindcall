import type { ReactNode, RefObject, ToggleEvent } from "react";

const WIDTH = 288;
const EDGE = 8;

interface Props {
  id: string;
  label: string;
  /** Where to open it, if not beside its button. */
  at?: RefObject<{ x: number; y: number } | undefined>;
  children: ReactNode;
}

/**
 * Opened and closed by any button whose `popoverTarget` is `id`. The browser also
 * closes it on Esc and on a touch elsewhere.
 */
export function Popover({ id, label, at, children }: Props) {
  // Before it is drawn, so that it does not jump there.
  const place = (event: ToggleEvent<HTMLDivElement>) => {
    const opener = document.querySelector(`[popovertarget="${CSS.escape(id)}"]`);
    if (event.newState !== "open" || opener === null) return;
    const beside = at?.current ? new DOMRect(at.current.x, at.current.y) : opener.getBoundingClientRect();
    const furthest = innerWidth - WIDTH - EDGE;
    const above = beside.top > innerHeight / 2;
    Object.assign(event.currentTarget.style, {
      left: `${Math.max(EDGE, Math.min(beside.left + beside.width / 2 - WIDTH / 2, furthest))}px`,
      top: above ? "auto" : `${beside.bottom + EDGE}px`,
      bottom: above ? `${innerHeight - beside.top + EDGE}px` : "auto",
    });
  };
  return (
    <div
      id={id}
      popover="auto"
      role="group"
      aria-label={label}
      style={{ width: `min(${WIDTH}px, calc(100vw - ${2 * EDGE}px))` }}
      className="fixed inset-auto m-0 max-h-[60dvh] animate-fade-in overflow-y-auto rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
      onBeforeToggle={place}
    >
      {children}
    </div>
  );
}
