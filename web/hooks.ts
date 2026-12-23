import { useEffect, useRef, useState } from 'preact/hooks';

/** The element's width and height, kept current. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null), [size, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => set({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, size] as const;
}
