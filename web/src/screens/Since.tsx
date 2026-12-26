import { useEffect, useState } from "react";

/// How long the call has been going. Minutes and seconds until there is an hour to
/// show, because a leading "00:" on every call teaches people to read past the first
/// two digits, and then the hour arrives and nobody sees it.
export function spell(seconds: number) {
  const pad = (part: number) => String(part).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(rest)}`
    : `${pad(minutes)}:${pad(rest)}`;
}

export function Since({ started }: { started: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const ticking = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(ticking);
  }, []);

  return (
    <span
      className="rounded bg-secondary px-2 py-1 text-sm min-w-14 text-center tabular-nums text-secondary-foreground leading-tight"
      data-testid="since"
    >
      {spell(Math.max(0, Math.floor((now - started) / 1000)))}
    </span>
  );
}
