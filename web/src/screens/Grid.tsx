import { useCallback, useRef, useState, type ReactNode } from "react";

/// What a picture is shaped like. Everything on the wire is this, so a tile that is
/// not leaves bars down two sides of every face in the room.
const SHAPE = 16 / 9;
const GAP = 12;

/// A room of one should not be a wall of one face. Past this the tile stops growing
/// and the grid keeps it in the middle instead.
const WIDEST = 560;

type Size = { width: number; height: number };

/// The columns that make the tiles largest. Every arrangement is tried rather than
/// guessed, which is why four tiles land as two by two and three as two above one
/// without either being written down as a case.
function bestColumns(count: number, { width, height }: Size) {
  if (count < 1 || width < 1 || height < 1) {
    return 1;
  }
  let best = 1;
  let biggest = 0;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const across = (width - GAP * (columns - 1)) / columns;
    const down = (height - GAP * (rows - 1)) / rows;
    // Whichever runs out first decides the tile, because a tile keeps its shape.
    const tile = Math.min(across, down * SHAPE);
    if (tile > biggest) {
      biggest = tile;
      best = columns;
    }
  }
  return best;
}

/// A callback ref rather than an effect over a ref object. The box being measured is
/// not always on the page - a stage renders a grid instead until something is chosen -
/// and an effect that ran while it was absent would attach to nothing and never
/// measure anything, leaving every tile a width of zero.
export function useMeasured() {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const watching = useRef<ResizeObserver | null>(null);

  const box = useCallback((element: HTMLDivElement | null) => {
    watching.current?.disconnect();
    if (!element) {
      watching.current = null;
      return;
    }
    watching.current = new ResizeObserver(([entry]) => {
      if (entry === undefined) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    watching.current.observe(element);
    // The first time at once: a frame later the tiles would be laid out anew, which
    // cuts off their glide.
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(element);
    setSize({
      width: element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
      height: element.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom),
    });
  }, []);

  return { box, size };
}

export function Grid({ children }: { children: ReactNode[] }) {
  const { box, size } = useMeasured();
  const count = children.length;
  const columns = bestColumns(count, size);
  const rows = Math.ceil(count / columns);
  const across = (size.width - GAP * (columns - 1)) / columns;
  const down = (size.height - GAP * (rows - 1)) / rows;
  const tile = Math.min(across, down * SHAPE, WIDEST);

  // Rows of their own rather than one grid, so a last row with a gap in it is centred
  // instead of sitting against the left edge with a hole beside it.
  const laid: ReactNode[][] = [];
  for (let at = 0; at < count; at += columns) {
    laid.push(children.slice(at, at + columns));
  }

  return (
    <div ref={box} className="flex min-h-0 flex-1 items-center justify-center p-4">
      <div
        data-testid="grid"
        data-columns={columns}
        className="flex flex-col items-center"
        style={{ gap: GAP }}
      >
        {laid.map((row, at) => (
          <div key={at} className="flex justify-center" style={{ gap: GAP }}>
            {row.map((tileInRow, across) => (
              <div key={across} style={{ width: Math.max(tile, 0) }}>
                {tileInRow}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
