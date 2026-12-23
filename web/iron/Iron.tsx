import { useEffect, useRef } from 'preact/hooks';
import { Plate, type PlateOptions } from './plate.ts';

/** A canvas that is an iron plate. `options` is read once; keep live values in a ref. */
export function Iron(props: { options: PlateOptions; onPlate?: (p: Plate) => void; class?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let plate: Plate | undefined, gone = false;
    // Letters are cast from the page's own typeface, so wait for it.
    Promise.all([document.fonts.load("800 expanded 100px 'Anek Latin Variable'", 'FORGE'), document.fonts.ready]).catch(() => {}).then(() => {
      if (gone || !ref.current) return;
      plate = new Plate(ref.current, props.options);
      props.onPlate?.(plate);
    });
    return () => {
      gone = true;
      plate?.destroy();
    };
  }, []);
  return <canvas ref={ref} class={`iron ${props.class ?? ''}`} aria-hidden="true" />;
}
