import { checkDensity, lattice, meshBuilder, potMesh, potSizes } from './pot.mjs';
import { decorated, engraveWall } from './decoration.mjs';

export const flatDefaults = { flatPrint: false, tolerance: 0.2, slicerMesh: false, infillDensity: 25 };
export const toleranceSetting = ['Tolerance / side', 0, 1, 0.05];

const rail = 1.2;

// Keep the body dimensions. Only the rails project past the outside of the walls.
export function rimProjection(config) {
  if (config.shape !== 'rectangle' || !config.flatPrint) return config.lip;
  const cut = decorated(config) ? config.depth : 0;
  return Math.max(config.lip, (config.tolerance ?? flatDefaults.tolerance) + Math.max(rail, cut + 0.8));
}

// Each section runs counterclockwise. Walking a continuous profile around
// these loops leaves no coincident faces at the groove floor or corners.
function bridge(a, b, quad) {
  a.forEach((p, i) => {
    const next = (i + 1) % a.length;
    quad(p, a[next], b[next], b[i]);
  });
}

function solidAxis(span) {
  return { span, cuts: [] };
}

function gridAxis(span, { cell, bar }, margin) {
  const strips = lattice(span, cell, bar, margin);
  if (strips.length === 1) {
    throw new Error('Enlarge the pot or reduce the cell size, mesh width or joint depth to fit the Flat Print openings.');
  }
  return { span, cuts: strips.slice(0, -1).map(s => s.end - span / 2) };
}

// The modifier shares its part's XY centre and starts on the same bed plane.
// Only the central sheet gets slicer settings, never the rails or wall ends.
function modifier(width, length, thickness) {
  if (Math.min(width, length) < 0.4 - 1e-6) {
    throw new Error('Increase the pot size or reduce rim depth to leave room for the mesh modifier.');
  }
  return {
    bounds: [width, length, thickness],
    vertices: panel(solidAxis(width), solidAxis(length), thickness),
  };
}

// Perforate a plate between z=0 and z=thickness. Its outermost strips
// extend to different boundaries on each face of the grooved base.
function panel(x, y, thickness, profile = []) {
  const { data, quad } = meshBuilder();
  const nx = x.cuts.length + 1, ny = y.cuts.length + 1;
  checkDensity(nx * ny);
  function section(offset, z) {
    const w = x.span / 2 + offset, l = y.span / 2 + offset;
    const xs = [-w, ...x.cuts, w], ys = [-l, ...y.cuts, l];
    const point = (i, j) => [xs[i], ys[j], z];
    const loop = [];
    for (let i = 0; i < nx; i++) loop.push(point(i, 0));
    for (let j = 0; j < ny; j++) loop.push(point(nx, j));
    for (let i = nx; i > 0; i--) loop.push(point(i, ny));
    for (let j = ny; j > 0; j--) loop.push(point(0, j));
    return { point, loop };
  }
  const bottom = section(profile[0]?.[0] ?? 0, 0);
  const top = section(profile.at(-1)?.[0] ?? 0, thickness);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const a = corners.map(([u, v]) => bottom.point(u, v));
      const b = corners.map(([u, v]) => top.point(u, v));
      if (i % 2 && j % 2) {
        bridge(b, a, quad);
      } else {
        quad(a[3], a[2], a[1], a[0]);
        quad(...b);
      }
    }
  }
  let previous = bottom.loop;
  for (const [offset, z] of profile) {
    const next = section(offset, z).loop;
    bridge(previous, next, quad);
    previous = next;
  }
  bridge(previous, top.loop, quad);
  return new Float32Array(data);
}

// Signed, one-based axes specify a rigid rotation. Normals rotate with
// positions, but only positions receive the placement offset.
function place(target, start, vertices, axes, offset) {
  for (let i = 0; i < vertices.length; i += 6) {
    for (let j = 0; j < 3; j++) {
      const k = i + Math.abs(axes[j]) - 1;
      const sign = Math.sign(axes[j]);
      target[start + i + j] = sign * vertices[k] + offset[j];
      target[start + i + j + 3] = sign * vertices[k + 3];
    }
  }
}

export function combine(placements, bounds) {
  const vertices = new Float32Array(placements.reduce((sum, p) => sum + p.part.vertices.length, 0));
  let start = 0;
  for (const { part, axes, offset } of placements) {
    place(vertices, start, part.vertices, axes, offset);
    start += part.vertices.length;
  }
  return { vertices, bounds };
}

function topFrame(config, { width, length }, { lip, cap, depth, outer, inner }) {
  const { data, quad, triangle } = meshBuilder();
  const h = cap + depth;
  function loop(offset, z) {
    const x = width / 2 + offset, y = length / 2 + offset;
    return [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  }
  const bottom = loop(lip, 0), top = loop(lip, h);
  if (decorated(config)) engraveWall([bottom, top], config, triangle);
  else bridge(bottom, top, quad);
  const profile = [
    top, loop(inner - rail, h), loop(inner - rail, 0),
    loop(inner, 0), loop(inner, depth), loop(outer, depth), loop(outer, 0), bottom,
  ];
  for (let i = 1; i < profile.length; i++) bridge(profile[i - 1], profile[i], quad);

  // Print face down, so even the groove has no ceiling to bridge.
  const vertices = new Float32Array(data.length);
  place(vertices, 0, data, [1, -2, -3], [0, 0, h]);
  return { id: 'frame', label: 'Top frame', vertices, bounds: [width + 2 * lip, length + 2 * lip, h] };
}

export function airPot(config) {
  if (config.shape !== 'rectangle' || !config.flatPrint) return potMesh(config);
  const slicer = config.slicerMesh;
  const sizes = potSizes(config, !slicer);
  const { width, length, height, wall, base, rim, bar } = sizes;
  const tolerance = config.tolerance ?? flatDefaults.tolerance;
  if (!(Number.isFinite(tolerance) && tolerance >= 0 && tolerance <= 1)) {
    throw new Error('Tolerance per side must be between 0 and 1 mm.');
  }
  const outer = tolerance, inner = -wall - tolerance;
  const lip = rimProjection(config);
  const cap = Math.min(2.4, Math.max(1.2, wall / 2));
  const depth = Math.max(3, rim - cap);
  const rise = height - base - cap;
  const rows = slicer ? solidAxis(rise) : gridAxis(rise, sizes, depth + bar / 2);
  // Retain the original drainage pitch and centring. Reserve a solid
  // ledge inside the inner rail, even with a very fine grid.
  const drain = span => {
    if (slicer) return solidAxis(span);
    const corner = Math.min(wall, (span - 2 * wall - sizes.cell) / 2);
    return gridAxis(span, sizes, wall + Math.max(bar, corner, tolerance + rail + 0.8));
  };
  const edge = outer + rail;
  const plate = {
    id: 'base', label: 'Base plate',
    bounds: [width + 2 * edge, length + 2 * edge, base + depth],
    vertices: panel(drain(width), drain(length), base, [
      [edge, base + depth], [outer, base + depth], [outer, base],
      [inner, base], [inner, base + depth], [inner - rail, base + depth],
    ]),
  };
  if (slicer) {
    const inset = wall + tolerance + rail + 0.8;
    plate.modifier = modifier(width - 2 * inset, length - 2 * inset, base);
  }
  const frame = topFrame(config, sizes, { lip, cap, depth, outer, inner });

  // Longer panels own both corners. The other pair fits between their
  // inner faces. Clearance belongs to the grooves, not the butt joints.
  function walls(span, long) {
    const run = long ? span : span - 2 * wall;
    const corner = long ? wall : 0;
    const columns = slicer ? solidAxis(run) : gridAxis(run, sizes, bar + corner);
    const vertices = panel(columns, rows, wall);
    const field = slicer ? modifier(run - 2 * (corner + rail), rise - 2 * (depth + rail), wall) : null;
    return [1, 2].map(n => ({
      id: (long ? 'long-' : 'short-') + n, label: (long ? 'Long' : 'Short') + ' wall ' + n,
      vertices, bounds: [run, rise, wall],
      ...(field && { modifier: field }),
    }));
  }
  const long = walls(Math.max(width, length), true);
  const short = walls(Math.min(width, length), false);
  const [x, y] = width >= length ? [long, short] : [short, long];
  const dx = width / 2 - wall, dy = length / 2 - wall, z = base + rise / 2;
  const assembled = combine([
    { part: plate, axes: [1, 2, 3], offset: [0, 0, 0] },
    { part: x[0], axes: [1, -3, 2], offset: [0, -dy, z] },
    { part: x[1], axes: [-1, 3, 2], offset: [0, dy, z] },
    { part: y[0], axes: [3, 1, 2], offset: [dx, 0, z] },
    { part: y[1], axes: [-3, -1, 2], offset: [-dx, 0, z] },
    { part: frame, axes: [1, -2, -3], offset: [0, 0, height] },
  ], [frame.bounds[0], frame.bounds[1], height]);
  return { ...assembled, parts: [plate, ...long, ...short, frame], depth, lip };
}
