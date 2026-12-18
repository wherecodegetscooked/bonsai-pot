import { surface } from './air-geometry.mjs';

// A single upright shell. The clear dimension is radial in the floor
// and vertical in the wall. Short chords bridge between continuous posts.
export function roundPot(spec) {
  const { diameter, height, wall, base, air, tier, cell } = spec;
  const radius = diameter / 2,
    inner = radius - wall;
  const count = Math.ceil((2 * Math.PI * radius) / 64) * 8;
  const n = count * 5,
    hub = Math.max(7, radius / 12);
  const s = surface();
  const radial = [];
  // Two solid fifths per sector, three open. Merge spokes inward so
  // the webs stay printable. The odd subdivision avoids edge-only contact.
  function band(to, hole = false, wire = false, group = 1) {
    radial.push({ to, hole, wire, group });
  }
  const limit = inner - 1.6;
  const pitch = cell + 1.2;
  const rows = Math.floor((limit - hub - 3) / pitch);
  const tie = Math.floor(rows / 2);
  // Avoid a coincident hub seam at exact pitch multiples.
  let r = hub + Math.max(0.1, (limit - hub - 3 - rows * pitch) / 2);
  for (let i = 0; i <= rows; i++) {
    const group = [1, 2, 4, 8].find((g) => g * r >= radius * 0.48) ?? 8;
    band(r, false, false, group);
    if (i === tie) {
      band((r += 2.8), true, true, group);
      r += 0.2;
    } else {
      band((r += cell), true, false, group);
    }
    r += 1.2;
  }
  band(inner);
  band(radius);
  const gap = Math.round(cell * 5) / 5;
  const rim = [2.8, 3.6, 4.2][tier];
  const step = Math.round((gap + 2.4 + tier * 0.4) * 5) / 5;
  const levels = [0, air, base];
  for (let i = 0; ; i++) {
    const start = Math.round((base + 2.2 + i * step) * 5) / 5;
    if (start + gap > height - rim) break;
    levels.push(start, start + gap);
  }
  levels.push(height);
  const dirs = Array.from({ length: n }, (_, i) => [
    Math.cos((i * 2 * Math.PI) / n),
    Math.sin((i * 2 * Math.PI) / n),
  ]);
  const point = (r, i, z) => [dirs[i % n][0] * r, dirs[i % n][1] * r, z];
  const last = radial.length - 1;
  function material(j, i, k) {
    if (k < 0 || k >= levels.length - 1 || j > last) return false;
    if (j < 0) return k < 2;
    const { group, hole, wire } = radial[j];
    const spoke = i % (5 * group) < 2 * group;
    if (k === 0) return spoke;
    if (k === 1) return !hole || spoke || (wire && Math.floor(i / (5 * group)) % (count / (4 * group)) !== 0);
    return j === last && (k % 2 === 0 || spoke);
  }
  for (let i = 0; i < n; i++) {
    for (const z of [0, base]) {
      const a = point(hub, i, z),
        b = point(hub, i + 1, z);
      if (z) s.triangle([0, 0, z], a, b);
      else s.triangle([0, 0, z], b, a);
    }
    if (!material(0, i, 0)) {
      s.quad(point(hub, i, 0), point(hub, i + 1, 0), point(hub, i + 1, air), point(hub, i, air));
    }
    for (let j = 0; j <= last; j++) {
      const a = j === 0 ? hub : radial[j - 1].to,
        b = radial[j].to;
      const ring = (z) => [point(a, i, z), point(b, i, z), point(b, i + 1, z), point(a, i + 1, z)];
      for (let k = 0; k < (j === last ? levels.length - 1 : 2); k++) {
        if (!material(j, i, k)) continue;
        const lo = ring(levels[k]),
          hi = ring(levels[k + 1]);
        if (!material(j, i, k - 1)) s.quad(lo[3], lo[2], lo[1], lo[0]);
        if (!material(j, i, k + 1)) s.quad(...hi);
        if (!material(j, (i + n - 1) % n, k)) s.quad(lo[0], lo[1], hi[1], hi[0]);
        if (!material(j + 1, i, k)) s.quad(lo[1], lo[2], hi[2], hi[1]);
        if (!material(j, i + 1, k)) s.quad(lo[2], lo[3], hi[3], hi[2]);
        if (!material(j - 1, i, k)) s.quad(lo[3], lo[0], hi[0], hi[3]);
      }
    }
  }
  return { spec: { ...spec, radial, levels, count }, vertices: s.finish(), bounds: [diameter, diameter, height] };
}
