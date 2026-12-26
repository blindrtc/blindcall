/// The mark and the name, in the one place both are said. A missing file leaves the
/// name standing on its own rather than a broken-image glyph beside it: the whole
/// point of a mark is that it looks deliberate.
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`flex min-w-0 items-center gap-1 ${className}`} data-testid="wordmark">
      <img
        src="/logo.svg"
        alt=""
        className="size-8 shrink-0"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
      <span className="truncate text-sm font-medium">BlindCall</span>
    </span>
  );
}
