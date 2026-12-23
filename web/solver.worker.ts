import { solve } from './solve.ts';

let latest = 0;
onmessage = async ({ data }: MessageEvent<{ id: number; district: string; goal: 'value' | 'jobs' | 'imports' }>) => {
  latest = data.id;
  for (const m of solve(data.district, data.goal)) {
    postMessage({ id: data.id, ...m });
    // Let a newer request in between steps.
    await new Promise((r) => setTimeout(r));
    if (latest !== data.id) return;
  }
};
