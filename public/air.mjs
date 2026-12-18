import { combine } from './flat-print.mjs';
import { bays, box, panel } from './air-geometry.mjs';
import { roundPot } from './round-air.mjs';

export const airSettings = {
  diameter: ['Diameter', 60, 244, 1],
  width: ['Width', 70, 238, 1],
  length: ['Length', 70, 238, 1],
  height: ['Height', 46, 140, 1],
};
export const opening = { fine: 0.92, medium: 1.5, coarse: 2.28 };
export const automatic = (c) => c?.substrate != null;
export const projection = (shape) => (shape === 'round' ? 0 : 3);

export function specification(c) {
  const { shape, height, diameter, width, length, substrate } = c;
  const round = shape === 'round';
  if (!round && shape !== 'rectangle') throw Error('Choose a pot shape.');
  if (!Object.hasOwn(opening, substrate)) throw Error('Choose a substrate grade.');
  for (const id of [...(round ? ['diameter'] : ['width', 'length']), 'height']) {
    const [name, min, max] = airSettings[id];
    if (!Number.isFinite(c[id]) || c[id] < min || c[id] > max)
      throw Error(name + ' must be ' + min + '–' + max + ' mm.');
  }
  const span = round ? diameter : Math.max(width, length);
  const load = Math.max(span, height * 1.7);
  const tier = load > 175 ? 2 : load > 115 ? 1 : 0;
  const wall = round ? [2, 2.4, 2.8][tier] : [2.8, 3.2, 3.6][tier];
  const cap = [4, 4.6, 5.2][tier],
    air = round ? 2.4 : 4;
  return {
    ...c,
    tier,
    wall,
    air,
    cap,
    lip: projection(shape),
    base: air + (round ? 2.4 + tier * 0.4 : cap),
    cell: opening[substrate],
    block: tier === 2 ? 0.6 : 0.4,
    rib: 3.2 + tier * 0.6,
    clearance: 0.22 + span * 0.0006,
    shoulder: cap + 0.32,
    tip: cap + 3,
    rise: height - air - 2 * cap - 3,
  };
}

// Opposed spring arms cut in the XY plane. Curved reliefs isolate both
// arms from the central locator and from the load-bearing wall shoulders.
const neck = 4.8,
  hook = 1,
  relief = 1.2;
function latch({ shoulder, tip, cap }) {
  const half = [];
  function slot(x) {
    for (let i = 0; i <= 8; i++) {
      const a = (Math.PI * i) / 8;
      half.push([x + (relief / 2) * (1 - Math.cos(a)), 10 + (relief / 2) * Math.sin(a)]);
    }
  }
  half.push([-neck - relief, 0]);
  slot(-neck - relief);
  half.push(
    [-neck, -shoulder],
    [-neck - hook, -shoulder],
    [-neck - hook, -shoulder - 0.65],
    [-neck + 0.45, -tip],
    [-3, -tip],
  );
  slot(-3);
  half.push([-1.8, -cap + 0.3]);
  return [
    ...half,
    ...half
      .slice()
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
}

function joints(span) {
  const count = Math.max(2, Math.ceil((span - 44) / 68) + 1);
  return Array.from({ length: count }, (_, i) => (span - 44) * (i / (count - 1) - 0.5));
}

function side(spec, span, primary) {
  const { wall, rise, tip, clearance, rib } = spec;
  const pins = joints(span);
  const bottom = [[-span / 2, 0], ...pins.flatMap((x) => latch(spec).map(([u, v]) => [x + u, v])), [span / 2, 0]];
  const steps = 2 * Math.floor(rise / 36) + 3;
  const end = [];
  for (let i = 0; i < steps; i++) {
    const full = (i % 2 === 0) === primary;
    const x = span / 2 - (full ? 0 : wall + clearance);
    // Move both ends of each horizontal shoulder together. A diagonal
    // between the two depths would intersect the opposing finger.
    const y = ((i + 1) * rise) / steps + ((full ? -1 : 1) * clearance) / 2;
    end.push([x, end.at(-1)?.[1] ?? 0], [x, i + 1 < steps ? y : rise]);
  }
  const outline = [
    ...bottom.slice(1, -1),
    ...end,
    ...bottom
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [x, rise - y]),
    ...end.reverse().map(([x, y]) => [-x, y]),
  ].map(([x, y]) => [x, y - rise / 2]);
  const gaps = [-span / 2 + wall + 3, ...pins.flatMap((x) => [x - 8, x + 8]), span / 2 - wall - 3];
  const fields = [];
  for (let i = 0; i < gaps.length; i += 2) {
    for (const x of bays(gaps[i], gaps[i + 1], 35, rib)) {
      for (const y of bays(4 - rise / 2, rise / 2 - 4, 34, rib)) fields.push([x, y]);
    }
  }
  const part = panel(outline, [], wall, spec, fields);
  const id = primary ? 'long' : 'short';
  return [1, 2].map((n) => ({
    ...part,
    id: id + '-' + n,
    label: (primary ? 'Long' : 'Short') + ' wall ' + n,
    bounds: [span, rise + 2 * tip, wall],
  }));
}

function plates(spec) {
  const { width: w, length: l, lip, cap, wall, air, clearance, rib } = spec;
  const outline = box(0, 0, w + 2 * lip, l + 2 * lip);
  const holes = [];
  for (const sign of [-1, 1]) {
    const run = 2 * (neck + clearance),
      slot = wall + 2 * clearance;
    for (const x of joints(w)) holes.push(box(x, (sign * (l - wall)) / 2, run, slot));
    for (const y of joints(l)) holes.push(box((sign * (w - wall)) / 2, y, slot, run));
  }
  const frame = {
    id: 'frame',
    label: 'Top frame',
    bounds: [w + 2 * lip, l + 2 * lip, cap],
    ...panel(outline, [...holes, box(0, 0, w - 2 * (wall + 3), l - 2 * (wall + 3))], cap, spec),
  };
  const border = wall + 7;
  const spans = (n) => bays(border - n / 2, n / 2 - border, 34, rib);
  const xs = spans(w),
    ys = spans(l);
  const fields = xs.flatMap((x) => ys.map((y) => [x, y]));
  // Feet sit under intersections and along the rim, clear of the latch tips.
  const supports = (n, list) => [
    -n / 2 + wall + 3.5,
    ...list.slice(1).map(([a]) => a - rib / 2),
    n / 2 - wall - 3.5,
  ];
  const feet = supports(w, xs).flatMap((x) => supports(l, ys).map((y) => box(x, y, rib - 0.4, rib - 0.4)));
  for (const sign of [-1, 1])
    for (const x of [xs[0], xs.at(-1)]) {
      holes.push(box((x[0] + x[1]) / 2, sign * (l / 2 - wall - 3.6), 2.8, 2.8));
    }
  const base = {
    id: 'base',
    label: 'Base plate',
    bounds: [w + 2 * lip, l + 2 * lip, cap + air],
    ...panel(outline, holes, cap, spec, fields, feet),
  };
  return { base, frame };
}

export function buildAir(config) {
  const spec = specification(config);
  if (spec.shape === 'round') return roundPot(spec);
  const { width: w, length: l, wall, rise, base: z, lip, height } = spec;
  const { base, frame } = plates(spec);
  const long = side(spec, Math.max(w, l), true),
    short = side(spec, Math.min(w, l), false);
  const [x, y] = w >= l ? [long, short] : [short, long];
  const a = w / 2 - wall,
    b = l / 2 - wall,
    center = z + rise / 2;
  const assembly = [
    { part: base, axes: [1, -2, -3], offset: [0, 0, z] },
    { part: x[0], axes: [1, -3, 2], offset: [0, -b, center] },
    { part: x[1], axes: [-1, 3, 2], offset: [0, b, center] },
    { part: y[0], axes: [3, 1, 2], offset: [a, 0, center] },
    { part: y[1], axes: [-3, -1, 2], offset: [-a, 0, center] },
    { part: frame, axes: [1, 2, 3], offset: [0, 0, z + rise] },
  ];
  return {
    ...combine(assembly, [w + 2 * lip, l + 2 * lip, height]),
    parts: [base, ...long, ...short, frame],
    spec,
    assembly,
  };
}
