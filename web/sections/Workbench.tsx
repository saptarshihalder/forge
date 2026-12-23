import { useSignal } from '@preact/signals';
import { chances, how, SEARCH, type Verb } from '../../engine/ladder.ts';
import { outlook, output } from '../../engine/returns.ts';
import { RUPEES_PER_DOLLAR, type Goal } from '../../engine/world.ts';
import { world } from '../data.ts';
import { count, list, lower, money, percent } from '../format.ts';
import { capIcon, productIcon } from '../icons.ts';
import { Cells } from '../iron/Cells.tsx';
import { STOPS } from '../solve.ts';
import { budget, chance, chosen, district, goal, home, problem, solution, stop } from '../state.ts';
import { LadderChart } from './LadderChart.tsx';

const states = [...Map.groupBy(world.districts, (d) => d.state)].sort((a, b) => a[0].localeCompare(b[0]));
const none = new Uint8Array(world.caps.length);
const secured = () => chosen.value?.set ?? none;
const able = () => chances(problem.value, secured());
const GOALS: [Goal, string][] = [['value', 'Income'], ['jobs', 'Jobs'], ['imports', 'Fewer imports']];
const amount = (v: number) => (goal.value === 'jobs' ? count(v) : money(v));

export function DistrictPicker(p: { id: string }) {
  return (
    <select id={p.id} value={home.value} onChange={(e) => (home.value = e.currentTarget.value)}>
      {states.map(([s, ds]) => (
        <optgroup label={s}>
          {ds.toSorted((a, b) => a.name.localeCompare(b.name)).map((d) => <option value={d.id}>{d.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Controls() {
  return (
    <form class="controls" onSubmit={(e) => e.preventDefault()}>
      <div class="field">
        <label for="where">District</label>
        <DistrictPicker id="where" />
      </div>
      <div class="field grow">
        <label for="sum">Money to spend</label>
        <div class="slide">
          <input
            id="sum" type="range" min="0" max={STOPS.length - 1} value={stop.value} aria-valuetext={money(budget.value)}
            style={`--at:${stop.value / (STOPS.length - 1)}`} onInput={(e) => (stop.value = Number(e.currentTarget.value))}
          />
          <output for="sum">{money(budget.value)}</output>
        </div>
      </div>
    </form>
  );
}

/** How many of the products a place can probably make: the sum of their chances. */
const makes = (set: Uint8Array) => Math.round(chances(problem.value, set).reduce((a, x) => a + x, 0));

function Answer() {
  const s = solution.value, p = chosen.value, d = district.value;
  if (!s || !p || s.district !== d.id) return <p class="answer">Working out {d.name}…</p>;
  const now = makes(none), then = makes(p.set), P = problem.value;
  const [low, likely, high] = outlook(output(world, chances(P, p.set)) - output(world, chances(P, none)), p.cost);
  return (
    <div class="answer" aria-live="polite">
      <p>
        {budget.value === 0
          ? <>With no money at all, {d.name} can probably make <b>{now} of these 40 products</b>.</>
          : <>{money(budget.value)} takes {d.name} from {now} of these 40 products to <b>{then}</b>.</>}
      </p>
      {budget.value > 0 && likely.fresh > 0 && (
        <p class="small">
          If it finds buyers, that should add about <b>{money(likely.fresh)}</b> a year in wages and profit, somewhere between {money(low.fresh)} and {money(high.fresh)}.
          The workshops would also need about {money(likely.plant + likely.stock)} for ordinary machines, sheds and steel.
        </p>
      )}
    </div>
  );
}

const VERBS: [Verb, string, string][] = [
  ['find', 'Find', 'Probably there already. Somebody has to go and look.'],
  ['borrow', 'Borrow', 'By the job, from a college, an institute or a bigger firm.'],
  ['build', 'Build', 'The workshops can make these themselves.'],
  ['buy', 'Buy', 'Nobody nearby can make these.'],
];

/** The plan as four short lines. */
function Orders() {
  const p = chosen.value, P = problem.value;
  if (!p) return null;
  const items = world.caps.filter((c) => p.set[c.index]).map((c) => ({ c, ...how(world, P, p.set, c.index) }));
  if (!items.length) return <p class="orders-none">Move the slider to see what to do first.</p>;
  return (
    <ol class="orders">
      {VERBS.map(([verb, name, why]) => {
        const mine = items.filter((i) => i.verb === verb).sort((a, b) => b.ifMissing - a.ifMissing), sum = mine.reduce((a, i) => a + i.cost, 0);
        if (!mine.length) return null;
        const said = mine.slice(0, 5).map((i) => i.c.thing), rest = mine.slice(5).map((i) => i.c.thing);
        return (
          <li key={verb}>
            <h3>{name} {mine.length}</h3>
            <p class="cost">{money(sum)}</p>
            <p>
              {rest.length ? said.join(', ') : list(said)}
              {rest.length > 0 && <details><summary>and {rest.length} more</summary>{list(rest)}</details>}
            </p>
            <p class="small">{why}</p>
          </li>
        );
      })}
    </ol>
  );
}

function CapDetail(i: number) {
  const c = world.caps[i], q = chance.value[i], planned = chosen.value?.set[i];
  const ways = [`buy for ${money(c.buy)}`, c.build !== undefined && `build for ${money(c.build)}`, c.borrow !== undefined && `borrow for ${money(c.borrow)} a year from ${lower(c.borrowFrom)}`].filter(Boolean) as string[];
  return <><b>{c.name.en}.</b> {c.machine}. Chance {district.value.name} has it: {percent(q)}. To get one: {ways.join(', ')}.{planned ? ' In this plan.' : ''}</>;
}
function ProductDetail(i: number) {
  const p = world.products[i], P = problem.value, now = chances(P, none)[i], then = able()[i];
  const lacking = P.products[i].req.filter((k) => !secured()[k] && P.q[k] < 0.5).sort((a, b) => P.q[a] - P.q[b]);
  return (
    <>
      <b>{p.name.en}.</b> Chance every step is covered: {percent(now)} today{budget.value > 0 ? `, ${percent(then)} with this plan` : ''}.
      {lacking.length > 0 && ` Still doubtful: ${list(lacking.slice(0, 3).map((k) => lower(world.caps[k].name.en)))}${lacking.length > 3 ? ` and ${lacking.length - 3} more` : ''}.`}
    </>
  );
}

/** For anyone who wants to check: every machine, every way of choosing, and what counts. */
function Working() {
  const s = solution.value, p = chosen.value, gap = p && p.ceiling > 0 ? 1 - p.value / p.ceiling : 0;
  return (
    <div class="working">
      <fieldset class="field">
        <legend>What the money should buy most of</legend>
        <div class="pick">
          {GOALS.map(([id, name]) => (
            <label><input type="radio" name="goal" checked={goal.value === id} onChange={() => (goal.value = id)} /><span>{name}</span></label>
          ))}
        </div>
      </fieldset>
      <div class="plates">
        <Cells
          count={64} shape="tile" grid={24} icon={(i) => capIcon(world.caps[i].id)}
          heat={() => chance.value.map((q, i) => (secured()[i] ? 1 : q))} marks={() => chosen.value?.set ?? null}
          label={(i) => world.caps[i].name.en} detail={CapDetail}
        >
          <b>64 things a workshop can do.</b> The hotter the square, the likelier someone in {district.value.name} can already do it. A chalk ring means this plan makes sure of it.
        </Cells>
        <div>
          <LadderChart />
          <p class="small">
            {s && p && budget.value > 0 && (gap < 0.002 ? 'No plan at this price can do better, and that is proven. ' : `No plan at this price can pass ${amount(p.ceiling)}. `)}
            The chart shows what a plan could add if every line ran full and sold out. The sum above the plan allows for unsold work and for sales taken from other Indian makers.
            Each price is what a step should cost on average, counting the chance that it turns out to be there already, plus {money(SEARCH)} to
            go and look. Machine prices are planning estimates, good to about 40% either way. What a district has is inferred from
            official cluster lists, not counted. A dollar is taken as ₹{RUPEES_PER_DOLLAR}.
          </p>
        </div>
      </div>
    </div>
  );
}

export function Workbench() {
  const open = useSignal(false);
  return (
    <section class="green bench" id="district">
      <div class="wrap">
        <h2>Give a district money and see what to do first</h2>
        <p class="lead">Much of it costs almost nothing. Some machines only need finding, some can be borrowed, and some the workshops can build for themselves.</p>
        <Controls />
        <Answer />
        <div class="plan">
          <Orders />
          <Cells
            count={40} shape="cover" grid={48} icon={(i) => productIcon(world.products[i].id)} heat={able}
            label={(i) => world.products[i].name.en} detail={ProductDetail}
          >
            <b>The 40 products.</b> The brighter it glows, the likelier {district.value.name} can make it with this plan.
          </Cells>
        </div>
        <details class="more" onToggle={(e) => (open.value = e.currentTarget.open)}>
          <summary>Show the working</summary>
          {open.value && <Working />}
        </details>
      </div>
    </section>
  );
}
