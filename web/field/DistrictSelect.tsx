import { world } from '../data.ts';
import { place, t } from './store.ts';

const states = [...Map.groupBy(world.districts, (d) => d.state)].sort((a, b) => a[0].localeCompare(b[0]));

export const DistrictSelect = () => (
  <select aria-label={t('District', 'ज़िला', 'জেলা')} value={place.value} onChange={(e) => (place.value = e.currentTarget.value)}>
    {states.map(([s, ds]) => <optgroup label={s}>{ds.toSorted((a, b) => a.name.localeCompare(b.name)).map((d) => <option value={d.id}>{d.name}</option>)}</optgroup>)}
  </select>
);
