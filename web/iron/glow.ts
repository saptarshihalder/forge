// The colour of hot metal. Planck's law through the CIE colour-matching curves, then a gentler
// brightness curve than physics uses, since a screen cannot show a range of ten thousand to one.

const bump = (x: number, mu: number, s1: number, s2: number) => Math.exp(-0.5 * ((x - mu) / (x < mu ? s1 : s2)) ** 2);

function planck(kelvin: number): [number, number, number] {
  let X = 0, Y = 0, Z = 0;
  for (let nm = 380; nm <= 780; nm += 5) {
    const m = nm * 1e-9, e = 1e-28 / (m ** 5 * (Math.exp(0.014387769 / (m * kelvin)) - 1));
    X += e * (1.056 * bump(nm, 599.8, 37.9, 31) + 0.362 * bump(nm, 442, 16, 26.7) - 0.065 * bump(nm, 501.1, 20.4, 26.2));
    Y += e * (0.821 * bump(nm, 568.8, 46.9, 40.5) + 0.286 * bump(nm, 530.9, 16.3, 31.1));
    Z += e * (1.217 * bump(nm, 437, 11.8, 36) + 0.681 * bump(nm, 459, 26, 13.8));
  }
  const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map((v) => Math.max(0, v));
  const top = Math.max(...rgb);
  return rgb.map((v) => v / top) as [number, number, number];
}

const STEPS = 256;

/** Linear light for temperature 0 (black heat, about 480 C) to 1 (pouring iron, about 1450 C). */
export const GLOW = (() => {
  const out = new Float32Array(STEPS * 4);
  for (let i = 0; i < STEPS; i++) {
    const t = i / (STEPS - 1), [r, g, b] = planck(840 + 1000 * t), e = 0.03 * (Math.exp(5.9 * t) - 1) * Math.min(1, t * 6);
    out.set([r * e, g * e, b * e, 1], i * 4);
  }
  return out;
})();

const srgb = (x: number) => Math.round(255 * Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
const film = (x: number) => (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);

/** The same scale as a CSS colour, for charts and text marks that must match the metal. */
export function heatCss(t: number, alpha = 1): string {
  const i = Math.round(Math.max(0, Math.min(1, t)) * (STEPS - 1)) * 4;
  return `rgb(${srgb(film(GLOW[i] * 1.2 + 0.02))} ${srgb(film(GLOW[i + 1] * 1.2 + 0.016))} ${srgb(film(GLOW[i + 2] * 1.2 + 0.014))} / ${alpha})`;
}
