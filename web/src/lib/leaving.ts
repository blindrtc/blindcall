import { useEffect, useRef, useState } from "react";

/** Resolves when nothing about the element moves any more: at once where animations are off. */
export async function settled(element: Element): Promise<void> {
  await Promise.allSettled(element.getAnimations().map(({ finished }) => finished));
}

/** Goes on giving the last value after it is gone, until `element` has animated its way out. */
export function useLeaving<Value, Shown extends Element>(value: Value | undefined) {
  const element = useRef<Shown>(null);
  const [kept, keep] = useState(value);
  if (value !== undefined && value !== kept) keep(value);
  const leaving = value === undefined && kept !== undefined;

  useEffect(() => {
    if (!leaving || element.current === null) return;
    let isBack = false;
    void settled(element.current).then(() => isBack || keep(undefined));
    return () => {
      isBack = true;
    };
  }, [leaving]);

  return { shown: value ?? kept, leaving, element };
}
