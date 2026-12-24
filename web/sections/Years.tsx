// Twenty years of one district: what was counted, and how far luck could carry it.

import { computed, signal } from '@preact/signals';
import record from '../../data/history/site.json';
import { above, future, range, trial, type Rules } from '../../engine/evolve.ts';
import { count } from '../format.ts';
import { useSize } from '../hooks.ts';
import { district } from '../state.ts';
import { DistrictPicker } from './Workbench.tsx';

const COUNTED = [1998, 2005, 2013], SPAN = 20, PLANS = [0, 50, 100, 200, 500, 1000, 2000, 5000];
const past = signal(false), plan = signal(0), roll = signal(0);
const here = computed(() => (record.districts as Record<string, { name: string; jobs: number[] }>)[district.value.id]);

/** Two figures are plenty for a guess. */
const people = (n: number) => { const r = Number(n.toPrecision(2)); return r >= 1e5 ? `${+(r / 1e5).toFixed(1)} lakh` : count(r); };
const short = (n: number) => (n >= 1e5 ? `${+(n / 1e5).toFixed(1)} lakh` : count(n));
const step = (top: number) => [1, 2, 2.5, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(top / 5))).find((s) => top / s < 5.5) ?? top;

export function Years() {
  const d = here.value, back = past.value, rules = (back ? record.replay : record.rules) as Rules, from = back ? 1998 : 2013, years = back ? 15 : SPAN;
  const start = d ? d.jobs[back ? 0 : 2] : 1, added = back ? 0 : PLANS[plan.value], at = (t: number, p: number) => start * range(rules, t, record.nation, p);
  const [low, mid, high] = [0.1, 0.5, 0.9].map((p) => at(years, p)), real = d?.jobs[2] ?? 0, inside = real >= low && real <= high;
  const luck = Math.round(100 * above(rules, years, record.nation, (mid + added * years) / start));
  return (
    <section class="blue years" id="years">
      <div class="wrap">
        <h2>Where could a district be in twenty years?</h2>
        <p class="lead">
          India counted every factory and workshop in 1990, 1998, 2005 and 2013. We tried to use the early counts to say which districts would
          grow by the later ones. We failed, twice. What the counts do show is how far a district can drift, and that much held up.
        </p>
        <div class="controls">
          <div class="field"><label for="years-at">District</label><DistrictPicker id="years-at" /></div>
          <fieldset class="field">
            <legend>Show</legend>
            <div class="pick">
              {([[false, '2013 to 2033'], [true, 'Check it on the past']] as const).map(([v, name]) => (
                <label><input type="radio" name="years" checked={back === v} onChange={() => ((past.value = v), (roll.value = 0))} /><span>{name}</span></label>
              ))}
            </div>
          </fieldset>
          {d && !back && (
            <div class="field grow">
              <label for="plan">Lasting jobs a plan adds every year</label>
              <div class="slide">
                <input id="plan" type="range" min="0" max={PLANS.length - 1} value={plan.value} aria-valuetext={count(added)} style={`--at:${plan.value / (PLANS.length - 1)}`} onInput={(e) => (plan.value = Number(e.currentTarget.value))} />
                <output for="plan">{count(added)}</output>
              </div>
            </div>
          )}
        </div>
        {d ? (
          <>
            <div class="answer" aria-live="polite">
              {back ? (
                <p>In 1998 we would have said {people(low)} to {people(high)} jobs by 2013. <b>It was {short(real)}, {inside ? 'inside the range' : `${real > high ? 'above' : 'below'} the range`}.</b></p>
              ) : (
                <p><b>{people(low)} to {people(high)} jobs</b> in {district.value.name} by 2033, eight times out of ten. It had {short(real)} in 2013.</p>
              )}
              <p class="small">
                {back
                  ? <>Across the {record.checked} districts we can check, {record.held} landed inside their range. That is {Math.round((100 * record.held) / record.checked)} in a hundred, where 80 were promised, so treat the edges as soft. The strengths used here come from 1990 to 1998 only.</>
                  : added > 0
                    ? <>{count(added)} lasting jobs a year would lift the middle to {people(mid + added * years)}. With no plan at all, luck would still pass that in {luck} futures out of 100.</>
                    : <>The middle line is the same for every district, because nothing we tried could tell them apart. Move the slider to see what a plan would have to do to stand out.</>}
              </p>
            </div>
            <Fan rules={rules} from={from} years={years} start={start} added={added} jobs={d.jobs} back={back} />
            <div class="act">
              <button class="btn" type="button" onClick={() => roll.value++}>{roll.value ? 'Draw another future' : 'Draw one possible future'}</button>
              <p class="small">
                Counts cover workshops and factories of every size, in the towns and villages that can be followed from 1998{d.name.toLowerCase() !== district.value.name.toLowerCase() && <>, for the district as it was in 2011, called {d.name} in the census</>}.{' '}
                {back
                  ? 'The replay is told how much the whole country grew, and nothing else from after 1998.'
                  : `The last full count was in 2013, so the twenty years start there. It assumes the country’s factory work keeps growing ${(100 * (Math.exp(record.nation) - 1)).toFixed(1)}% a year, as it did from 1998 to 2013.`}
              </p>
            </div>
          </>
        ) : <p class="answer">There is no steady count for {district.value.name}, so there is nothing to draw. Try another district.</p>}
        <p class="verdict">
          So don’t judge a plan by its district’s total. To notice a tenth more jobs after five years, you would need about {trial(record.rules as Rules, 5, 0.1)} districts with
          the plan and as many without. Count what changes in the workshops that joined, and in similar ones that didn’t. <a href="https://github.com/saptarshihalder/forge/blob/main/docs/HISTORY.md">How we tested this, and everything that failed</a>.
        </p>
      </div>
    </section>
  );
}

interface FanProps { rules: Rules; from: number; years: number; start: number; added: number; jobs: number[]; back: boolean }

function Fan({ rules, from, years, start, added, jobs, back }: FanProps) {
  const [ref, { w, h }] = useSize<HTMLDivElement>(), first = 1998, last = from + years;
  const L = 8, R = 14, T = 16, B = 30, x = (y: number) => L + ((y - first) / (last - first)) * (w - L - R);
  const whole = Array.from({ length: years + 1 }, (_, t) => t), fine = [0, 0.05, 0.15, 0.3, 0.6, ...whole.slice(1)], at = (t: number, p: number) => start * range(rules, t, record.nation, p);
  const top = Math.max(at(years, 0.9), at(years, 0.5) + added * years, ...jobs) * 1.08, y = (v: number) => T + (1 - Math.min(v, top) / top) * (h - T - B), gap = step(top);
  const line = (f: (t: number) => number, back = false, ts = fine) => (back ? ts.toReversed() : ts).map((t, i) => `${i || back ? 'L' : 'M'}${x(from + t).toFixed(1)} ${y(f(t)).toFixed(1)}`).join('');
  const band = (p: number) => `${line((t) => at(t, 1 - p))}${line((t) => at(t, p), true)}Z`;
  const drawn = roll.value ? future(rules, years, record.nation, `${district.value.id}/${from}/${roll.value}`) : null;
  const ticks = back ? COUNTED : w < 500 ? [1998, 2013, 2023, 2033] : [1998, 2005, 2013, 2023, 2033];
  return (
    <figure class="fan">
      <div class="plot" ref={ref}>
        {w > 0 && (
          <svg width={w} height={h} role="img" aria-label={`Jobs in ${district.value.name}, counted and possible. The middle of the range in ${last} is ${people(at(years, 0.5))}.`}>
            {Array.from({ length: Math.floor(top / gap) }, (_, i) => (i + 1) * gap).map((v) => (
              <><line class="grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text x={L} y={y(v) - 6}>{short(v)}</text></>
            ))}
            <path class="b80" d={band(0.1)} />
            <path class="b50" d={band(0.25)} />
            <path class="mid" d={line((t) => at(t, 0.5))} />
            {added > 0 && <path class="plan-line" d={line((t) => at(t, 0.5) + added * t)} />}
            {drawn && <path class="one" key={roll.value} pathLength={1} d={line((t) => start * drawn[t], false, whole)} />}
            <line class="axis" x1={L} x2={w - R} y1={y(0)} y2={y(0)} />
            {ticks.map((t) => <text x={x(t)} y={h - 8} text-anchor={t === first ? 'start' : t === last ? 'end' : 'middle'}>{t}</text>)}
            {!back && <path class="was" d={jobs.map((v, i) => `${i ? 'L' : 'M'}${x(COUNTED[i])} ${y(v)}`).join('')} />}
            {jobs.map((v, i) => <circle class="real" cx={x(COUNTED[i])} cy={y(v)} r="6"><title>{COUNTED[i]}: {short(v)} jobs counted</title></circle>)}
          </svg>
        )}
      </div>
      <figcaption>
        <span><i class="k-real" />Counted</span><span><i class="k-mid" />Middle</span><span><i class="k-50" />Half of futures</span><span><i class="k-80" />Eight in ten</span>
        {added > 0 && <span><i class="k-plan" />Middle with the plan</span>}{drawn && <span><i class="k-one" />One possible future</span>}
      </figcaption>
    </figure>
  );
}
