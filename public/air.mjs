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
  // Z dimensions are whole 0.20 mm layers. Planar ribs use the 0.40 mm
  // effective pitch of the paired tracks. Keep the 3 mm outside footprint.
  const wall = round ? [1.2, 1.2, 1.6][tier] : [2, 2.2, 2.6][tier];
  const cap = [2.8, 3.2, 3.6][tier],
    air = round ? 2.4 : 4;
  return {
    ...c,
    tier,
    wall,
    air,
    cap,
    lip: projection(shape),
    base: air + (round ? [1.6, 1.8, 2][tier] : cap),
    cell: opening[substrate],
    // Layer counts in X, Y, X, Y order. Put the fifth floor layer
    // along the shorter dimension. Large floors keep paired courses.
    sideLayers: tier === 2 ? [2, 1, 1, 2] : [1, 1, 1, 1],
    floorLayers: tier === 2 ? [2, 2, 2, 2] : width <= length ? [2, 1, 1, 1] : [1, 1, 1, 2],
    rib: [2.4, 2.8, 3.2][tier],
    // Entire paired perimeter loops close these pads without a narrow core.
    footWidth: [3.2, 2.4, 3.2][tier],
    footDepth: [1.6, 2.4, 2.4][tier],
    wallBay: [52, 44, 36.4][tier],
    floorBay: [38, 36, 35.2][tier],
    // Recover lost through-slot length inside the solid latch lands.
    rootDepth: [11.2, 11.4, 11.6][tier],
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
function latch({ shoulder, tip, cap, rootDepth }) {
  const half = [];
  function slot(x) {
    for (let i = 0; i <= 8; i++) {
      const a = (Math.PI * i) / 8;
      half.push([x + (relief / 2) * (1 - Math.cos(a)), rootDepth + (relief / 2) * Math.sin(a)]);
    }
  }
  half.push([-neck - relief, 0]);
  slot(-neck - relief);
  half.push(
    [-neck, -shoulder],
    [-neck - hook, -shoulder],
    [-neck - hook, -shoulder - 0.8],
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
  const { wall, rise, tip, clearance, rib, wallBay, sideLayers } = spec;
  const pins = joints(span);
  const bottom = pins.flatMap((x) => latch(spec).map(([u, v]) => [x + u, v]));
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
    ...bottom,
    ...end,
    ...bottom
      .slice()
      .reverse()
      .map(([x, y]) => [x, rise - y]),
    ...end.reverse().map(([x, y]) => [-x, y]),
  ].map(([x, y]) => [x, y - rise / 2]);
  const gaps = [-span / 2 + wall + 2.4, ...pins.flatMap((x) => [x - 7.6, x + 7.6]), span / 2 - wall - 2.4];
  const fields = [];
  for (let i = 0; i < gaps.length; i += 2) {
    for (const x of bays(gaps[i], gaps[i + 1], wallBay, rib)) {
      for (const y of bays(2.8 - rise / 2, rise / 2 - 2.8, wallBay, rib)) fields.push([x, y]);
    }
  }
  const part = panel(outline, [], wall, { cell: spec.cell, fields, layers: sideLayers });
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
    ...panel(outline, [...holes, box(0, 0, w - 2 * (wall + 2), l - 2 * (wall + 2))], cap),
  };
  const border = wall + 5.6;
  const spans = (n) => bays(border - n / 2, n / 2 - border, spec.floorBay, rib);
  const xs = spans(w),
    ys = spans(l);
  const fields = xs.flatMap((x) => ys.map((y) => [x, y]));
  // Feet sit under intersections and along the rim, clear of the latch tips.
  const supports = (n, list) => [
    -n / 2 + wall + 2.8,
    ...list.slice(1).map(([a]) => a - rib / 2),
    n / 2 - wall - 2.8,
  ];
  const feet = supports(w, xs).flatMap((x) => supports(l, ys).map((y) => box(x, y, spec.footWidth, spec.footDepth)));
  for (const sign of [-1, 1])
    for (const x of [xs[0], xs.at(-1)]) {
      holes.push(box((x[0] + x[1]) / 2, sign * (l / 2 - wall - 2.8), 2.8, 2.8));
    }
  const base = {
    id: 'base',
    label: 'Base plate',
    bounds: [w + 2 * lip, l + 2 * lip, cap + air],
    ...panel(outline, holes, cap, { cell: spec.cell, air, fields, feet, layers: spec.floorLayers }),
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
