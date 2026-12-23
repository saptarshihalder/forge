import { reached } from '../../engine/ladder.ts';
import { count, money } from '../format.ts';
import { useSize } from '../hooks.ts';
import { STOPS } from '../solve.ts';
import { chosen, district, goal, solution, stop } from '../state.ts';

const TICKS = [0, 1, 10, 100, 500];
const show = (v: number) => (goal.value === 'jobs' ? count(v) : money(v));
const WHAT = { value: 'Value added a year if it all sells', jobs: 'Jobs', imports: 'Imports replaced a year' };
/** A round step that gives three or four gridlines. */
const step = (top: number) => [1, 2, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(top / 4))).find((s) => top / s <= 4.5) ?? top;

/** What each way of choosing gets for the same money. Drag along it to change the sum. */
export function LadderChart() {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const s = solution.value, p = chosen.value, at = STOPS[stop.value];
  const L = 8, R = 10, T = 14, B = 30, x = (i: number) => L + (i / (STOPS.length - 1)) * (w - L - R);
  const top = s ? s.rungs.at(-1)!.value * 1.06 : 1, y = (v: number) => T + (1 - v / top) * (h - T - B);
  const gap = step(top);
  const line = (f: (i: number) => number | undefined) => STOPS.map((_, i) => [i, f(i)] as const).filter((q) => q[1] !== undefined)
    .map(([i, v], n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v!).toFixed(1)}`).join('');
  const choose = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    stop.value = Math.max(0, Math.min(STOPS.length - 1, Math.round(((e.clientX - r.left - L) / (w - L - R)) * (STOPS.length - 1))));
  };
  const rows = s && p ? [
    ['forge', 'Forge', p.value], ['cheap', 'Cheapest machine first', reached(s.cheapest, at)], ['pop', 'Most requested first', reached(s.popular, at)],
  ] as const : [];
  return (
    <figure class="ladder">
      <figcaption>
        <h3>The same money, spent three ways</h3>
        <table class="key">
          <caption>{WHAT[goal.value]} in {district.value.name} for {money(at)}</caption>
          <tbody>
            {rows.map(([k, name, v]) => <tr><th scope="row"><i class={k} />{name}</th><td>{show(v)}</td></tr>)}
            {p && <tr class="limit"><th scope="row"><i class="lim" />No plan can beat</th><td>{show(p.ceiling)}</td></tr>}
          </tbody>
        </table>
      </figcaption>
      <div
        class="plot" ref={ref} onPointerDown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), choose(e))}
        onPointerMove={(e) => e.buttons && choose(e)}
      >
        {w > 0 && s && (
          <svg width={w} height={h} aria-hidden="true">
            {Array.from({ length: Math.floor(top / gap) }, (_, i) => (i + 1) * gap).map((v) => (
              <><line class="grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text x={L} y={y(v) - 6}>{show(v)}</text></>
            ))}
            <line class="axis" x1={L} x2={w - R} y1={y(0)} y2={y(0)} />
            {TICKS.map((t) => {
              const i = STOPS.indexOf(t);
              return <text x={x(i)} y={h - 8} text-anchor={i === 0 ? 'start' : i === STOPS.length - 1 ? 'end' : 'middle'}>{money(t)}</text>;
            })}
            <path class="lim" d={line((i) => s.plans[i]?.ceiling)} />
            <path class="pop" d={line((i) => reached(s.popular, STOPS[i]))} />
            <path class="cheap" d={line((i) => reached(s.cheapest, STOPS[i]))} />
            <path class="forge" d={line((i) => s.plans[i]?.value)} />
            <line class="now" x1={x(stop.value)} x2={x(stop.value)} y1={T - 6} y2={y(0)} />
            {rows.toReversed().map(([k, , v]) => <circle class={k} cx={x(stop.value)} cy={y(v)} r="5" />)}
          </svg>
        )}
      </div>
    </figure>
  );
}
