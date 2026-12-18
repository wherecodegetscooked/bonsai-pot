import { writeFileSync } from 'node:fs';
import { defaults, lattice, meshBuilder } from '../public/pot.mjs';
import { panel, box } from '../public/air-geometry.mjs';
import { airPot } from '../public/flat-print.mjs';
import { airPlan } from '../public/air-profile.mjs';
import { bambuProject } from '../public/bambu.mjs';

function coupon(style, opening = 1.5, bar = 0.8) {
  if (style === 'grouped') {
    const mesh = panel(box(0, 0, 80, 50), [], 2, {
      cell: opening,
      fields: [[[-35, 35], [-20, 20]]],
      layers: [2, 2, 2, 2],
    });
    return { ...mesh, bounds: [80, 50, 2] };
  }
  const { data, quad } = meshBuilder();
  const axis = (span) => [-span / 2, ...lattice(span, opening, bar, 5).map((s) => s.end - span / 2)];
  const x = axis(80),
    y = axis(50),
    layers = style === 'woven' ? 10 : 1;
  function full(i, j, k) {
    if (i < 0 || j < 0 || i >= x.length - 1 || j >= y.length - 1 || k < 0 || k >= layers) return false;
    if (!i || !j || i === x.length - 2 || j === y.length - 2) return true;
    if (style === 'woven') return !(k % 2 ? i % 2 : j % 2);
    return style === 'infill' || !(i % 2 && j % 2);
  }
  for (let k = 0; k < layers; k++)
    for (let i = 0; i < x.length - 1; i++)
      for (let j = 0; j < y.length - 1; j++) {
        if (!full(i, j, k)) continue;
        const ring = (z) => [
          [x[i], y[j], z],
          [x[i + 1], y[j], z],
          [x[i + 1], y[j + 1], z],
          [x[i], y[j + 1], z],
        ];
        const a = ring((k * 2) / layers),
          b = ring(((k + 1) * 2) / layers);
        if (!full(i, j, k - 1)) quad(...a.slice().reverse());
        if (!full(i, j, k + 1)) quad(...b);
        [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ].forEach(([u, v], n) => {
          const m = (n + 1) % 4;
          if (!full(i + u, j + v, k)) quad(a[n], a[m], b[m], b[n]);
        });
      }
  return { bounds: [80, 50, 2], vertices: new Float32Array(data) };
}
for (const style of ['grouped', 'woven', 'grid', 'infill', 'modifier']) {
  const mesh =
    style === 'modifier'
      ? airPot({
          ...defaults,
          shape: 'rectangle',
          width: 80,
          length: 50,
          height: 53.6,
          flatPrint: true,
          slicerMesh: true,
          wall: 2,
        }).parts[1]
      : coupon(style);
  const plan = airPlan(mesh);
  if (style === 'modifier') plan.density = 22;
  if (style === 'infill')
    Object.assign(plan.settings, {
      wall_loops: '12',
      sparse_infill_density: '22%',
      infill_direction: '0',
      top_shell_layers: '0',
      bottom_shell_layers: '0',
      top_shell_thickness: '0',
      bottom_shell_thickness: '0',
    });
  writeFileSync(process.argv[2] + '/' + style + '.3mf', new Uint8Array(await bambuProject(plan).arrayBuffer()));
}

// Same PETG, first layer and bed as the new pots. Use the original dimensions,
// 9 mm cells and 25% modifier preset for the full-size baseline.
for (const style of ['old-flat', 'old-modifier', 'old-round']) {
  const mesh = airPot({
    ...defaults,
    shape: style === 'old-round' ? 'round' : 'rectangle',
    diameter: 160,
    flatPrint: true,
    slicerMesh: style === 'old-modifier',
  });
  const plan = airPlan(mesh);
  if (style === 'old-modifier') plan.density = 25;
  writeFileSync(process.argv[2] + '/' + style + '.3mf', new Uint8Array(await bambuProject(plan).arrayBuffer()));
}
