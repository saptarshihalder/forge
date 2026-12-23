import { iconSpec } from './icons.ts';

export function Icon({ kind = 'cap', id, size = 24 }: { kind?: 'cap' | 'product'; id: string; size?: number }) {
  const { grid, paths } = iconSpec(kind, id);
  return (
    <svg class="icon" width={size} height={size} viewBox={`0 0 ${grid} ${grid}`} aria-hidden="true">
      {paths.flatMap(({ d, turns }) => Array.from({ length: turns }, (_, i) => <path d={d} transform={i ? `rotate(${(360 / turns) * i} ${grid / 2} ${grid / 2})` : undefined} />))}
    </svg>
  );
}
