import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactElement, useState } from "react";

import { Button } from "@/components/button";
import { cn } from "@/lib/utils";
import { Grid, useMeasured } from "@/screens/Grid";

const SHAPE = 16 / 9;

/// One picture large and the rest along the side, which is what a room does when the
/// thing worth watching is a screen rather than a face. The strip goes underneath on
/// a tall window and down the side on a wide one, because a strip across the bottom
/// of a phone leaves nothing above it.
export function Stage({
  tiles,
  spotlit,
}: {
  tiles: ReactElement[];
  spotlit: string | null;
}) {
  const { box, size } = useMeasured();
  const [hidden, setHidden] = useState(false);
  const wide = Math.min(size.width, size.height * SHAPE);

  if (spotlit === null) {
    return <Grid>{tiles}</Grid>;
  }

  const chosen = tiles.find((tile) => tile.key === spotlit);
  if (!chosen) {
    return <Grid>{tiles}</Grid>;
  }
  const rest = tiles.filter((tile) => tile.key !== spotlit);

  return (
    <div
      data-testid="stage"
      className="flex min-h-0 flex-1 flex-col gap-3 p-4 lg:flex-row"
    >
      <div
        ref={box}
        className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center"
      >
        {/* Measured rather than told to fill: aspect-video with a full width takes
            whatever height that implies, which on a wide window is more than there is
            and pushes the controls off the bottom. */}
        <div style={{ width: Math.max(wide, 0) }} data-testid="spotlight">
          {chosen}
        </div>
      </div>
      {rest.length > 0 ? (
        <>
          <Button
            className="h-5 w-12 shrink-0 self-center lg:h-12 lg:w-5"
            variant="secondary"
            size="icon"
            aria-label={hidden ? "Show the others" : "Hide the others"}
            aria-expanded={!hidden}
            onClick={() => setHidden(!hidden)}
          >
            {hidden ? <ChevronLeft className="rotate-90 lg:rotate-0" /> : <ChevronRight className="rotate-90 lg:rotate-0" />}
          </Button>
          {/* Hidden, not taken away: each tile plays its member's sound. */}
          <div
            data-testid="strip"
            className={cn(
              "shrink-0 overflow-hidden transition-[width,height,margin,visibility] duration-200 ease-out",
              hidden ? "invisible -mt-3 h-0 lg:mt-0 lg:-ml-3 lg:h-auto lg:w-0" : "h-24 lg:h-auto lg:w-56",
            )}
          >
            <div className="flex h-24 gap-3 overflow-auto lg:h-full lg:w-56 lg:flex-col">
              {rest.map((tile) => (
                <div key={tile.key} className="w-40 shrink-0 lg:w-full">
                  {tile}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
