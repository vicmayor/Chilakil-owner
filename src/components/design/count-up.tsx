"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Number that counts up (0.9 s, ease-out). The server renders the final value,
 * so the figure is right even without JavaScript. Off with Reduce Motion.
 */
export function CountUp({
  value,
  format = "money",
  duration = 900,
}: {
  value: number;
  format?: "money" | "int";
  duration?: number;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);
  const raf = useRef<number>(0);

  useIsoLayoutEffect(() => {
    const reduce =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = from.current ?? 0;
    from.current = value;
    if (reduce || start === value) {
      setShown(value);
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - k, 4);
      setShown(start + (value - start) * eased);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    setShown(start);
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration]);

  const rounded = Math.round(shown);
  const text = format === "money" ? `$${rounded.toLocaleString("en-US")}` : rounded.toLocaleString("en-US");
  return (
    <>
      <span aria-hidden>{text}</span>
      <span className="sr-only">
        {format === "money" ? `$${Math.round(value).toLocaleString("en-US")}` : Math.round(value).toLocaleString("en-US")}
      </span>
    </>
  );
}
