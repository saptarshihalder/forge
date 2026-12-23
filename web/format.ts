/** Rs lakh, written the way people say it. */
export function money(lakh: number): string {
  const r = lakh * 1e5;
  if (r < 0.5) return '₹0';
  if (r < 1000) return `₹${Math.round(r)}`;
  if (r < 99_500) return `₹${(Math.round(r / 1000) * 1000).toLocaleString('en-IN')}`;
  if (lakh < 99.95) return `₹${trim(lakh)} lakh`;
  const crore = lakh / 100;
  return crore < 1e5 ? `₹${trim(crore)} crore` : `₹${trim(crore / 1e5)} lakh crore`;
}
const trim = (x: number) => (x >= 1000 ? Math.round(x).toLocaleString('en-IN') : x >= 100 ? x.toFixed(0) : x >= 9.95 ? x.toFixed(1).replace(/\.0$/, '') : x.toFixed(2).replace(/\.?0+$/, ''));
export const rupees = (r: number) => `₹${r < 10 ? r.toFixed(1) : Math.round(r).toLocaleString('en-IN')}`;
export const percent = (x: number) => (x > 0.995 ? 'certain' : x < 0.005 ? 'under 1%' : `${Math.round(x * 100)}%`);
export const count = (n: number) => Math.round(n).toLocaleString('en-IN');
export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
export const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
