import { decorated, decorationDefaults, decorationSettings, engraveWall } from './decoration.mjs';

export const defaults = {
  ...decorationDefaults,
  shape: 'round', diameter: 150, width: 160, length: 110, height: 70,
  cell: 9, bar: 2.4, wall: 2.4, base: 2.4, rim: 4, lip: 3,
};

export const settings = {
  ...decorationSettings,
  diameter: ['Diameter', 35, 350, 1],
  width: ['Width', 35, 350, 1],
  length: ['Length', 35, 350, 1],
  height: ['Height', 15, 220, 1],
  cell: ['Cell size', 2, 30, 0.5],
  bar: ['Mesh width', 0.8, 8, 0.1],
  wall: ['Wall thickness', 0.8, 8, 0.1],
  base: ['Base thickness', 0.8, 10, 0.1],
  rim: ['Rim depth', 1, 20, 0.5],
  lip: ['Top rim width', 0, 12, 0.5],
};

// Center whole openings along each span, reserving solid material at both ends.
export function lattice(span, opening, bar, minimumEnd = bar / 2) {
  const count = Math.floor((span - 2 * minimumEnd + bar + 1e-9) / (opening + bar));
  if (count < 1) return [{ end: span, open: false }];
  const margin = (span - count * opening - (count - 1) * bar) / 2;
  const strips = [{ end: margin, open: false }];
  for (let index = 0; index < count; index++) {
    const end = margin + index * (opening + bar) + opening;
    strips.push({ end, open: true });
    strips.push({ end: index === count - 1 ? span : end + bar, open: false });
  }
  return strips;
}

function axis(span, { cell, bar, wall }) {
  // Carry a full bar through the corner, or as much wall thickness as fits
  // while still leaving room for at least one opening.
  const minimumEnd = Math.max(bar, Math.min(wall, (span - cell) / 2));
  const strips = lattice(span, cell, bar, minimumEnd);
  return {
    values: [-1, ...strips.map(({ end }) => 2 * end / span - 1)],
    openings: strips.map(({ open }) => open),
  };
}

// Clip a convex polygon to one side of an axis-aligned grid line.
function clipToLine(polygon, axis, limit, direction) {
  return polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const aInside = direction * (a[axis] - limit) >= 0;
    const bInside = direction * (b[axis] - limit) >= 0;
    if (aInside === bInside) return aInside ? [a] : [];
    const ratio = (limit - a[axis]) / (b[axis] - a[axis]);
    const hit = [];
    hit[axis] = limit;
    hit[1 - axis] = a[1 - axis] + (b[1 - axis] - a[1 - axis]) * ratio;
    return aInside ? [a, hit] : [hit];
  });
}

export function roundOpenings(radius, cell, bar) {
  const outline = Array.from({ length: 96 }, (_, index) => {
    const angle = index * Math.PI / 48;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const intervals = [];
  const pitch = Math.round((cell + bar) * 100);
  const half = Math.round(cell * 100);
  for (let index = 0; (2 * index * pitch - half) / 200 < radius; index++) {
    const near = (2 * index * pitch - half) / 200;
    const far = (2 * index * pitch + half) / 200;
    intervals.push([near, far]);
    if (index) intervals.unshift([-far, -near]);
  }

  const openings = [];
  for (const [bottom, top] of intervals) {
    const band = clipToLine(clipToLine(outline, 1, bottom, 1), 1, top, -1);
    for (const [left, right] of intervals) {
      const cut = clipToLine(clipToLine(band, 0, left, 1), 0, right, -1);
      // Snap the independently clipped cells to a common precision so the
      // floor faces and hole walls meet exactly in the exported mesh.
      const polygon = cut.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])
        .filter(([x, y], index, points) => index === 0 || x !== points[index - 1][0] || y !== points[index - 1][1]);
      const minX = Math.min(...polygon.map(([x]) => x));
      const maxX = Math.max(...polygon.map(([x]) => x));
      const minY = Math.min(...polygon.map(([, y]) => y));
      const maxY = Math.max(...polygon.map(([, y]) => y));
      // Suppress slivers where a grid cell barely touches the circle.
      if (polygon.length < 3 || maxX - minX < 0.4 || maxY - minY < 0.4) continue;
      openings.push({ polygon, bottom: minY, top: maxY });
    }
  }
  return openings;
}

function horizontalRange(polygon, y) {
  const xs = [];
  polygon.forEach(([ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length];
    if (y === ay) xs.push(ax);
    if ((ay < y && y < by) || (by < y && y < ay)) {
      xs.push(ax + (bx - ax) * ((y - ay) / (by - ay)));
    }
  });
  return { left: Math.fround(Math.min(...xs)), right: Math.fround(Math.max(...xs)) };
}

function floorSlabs(openings, radius) {
  const start = new Map();
  const end = new Map();
  const heights = new Set([-radius, radius]);
  for (const hole of openings) {
    for (const [, y] of hole.polygon) heights.add(y);
    for (const [height, events] of [[hole.bottom, start], [hole.top, end]]) {
      if (!events.has(height)) events.set(height, []);
      events.get(height).push(hole);
    }
  }

  const levels = [...heights].sort((a, b) => a - b);
  const active = new Set();
  function seam(holes, omitted, y) {
    const values = [...holes, ...omitted].flatMap(hole => {
      const { left, right } = horizontalRange(hole.polygon, y);
      return [left, right];
    });
    return [...new Set(values)].sort((a, b) => a - b);
  }

  return levels.slice(0, -1).map((bottom, index) => {
    const top = levels[index + 1];
    const ended = end.get(bottom) ?? [];
    for (const hole of ended) active.delete(hole);
    for (const hole of start.get(bottom) ?? []) active.add(hole);
    const holes = [...active].map(hole => ({
      low: horizontalRange(hole.polygon, bottom),
      high: horizontalRange(hole.polygon, top),
      starts: hole.bottom === bottom,
      ends: hole.top === top,
    })).sort((a, b) => a.low.left - b.low.left);
    return {
      bottom, top, holes,
      bottomCuts: seam(active, ended, bottom),
      topCuts: seam(active, start.get(top) ?? [], top),
    };
  });
}

// Clip one regular drainage grid to the inside edge of the solid floor border.
function roundFloor({ diameter, wall, cell, bar, base }, triangle, quad) {
  const radius = diameter / 2 - wall;
  const mid = radius + wall / 2;
  const holeAngle = 2 * Math.asin(Math.min(1, cell / (2 * mid)));
  const barAngle = bar / mid;
  const perQuarter = Math.max(1, Math.floor((Math.PI / 2) / (holeAngle + barAngle)));
  const pitch = Math.PI / (2 * perQuarter);
  if (holeAngle >= pitch) throw new Error('Reduce the cell size or increase the diameter so wall openings fit.');
  const gap = pitch - holeAngle;
  const ring = [];

  function addArc(from, to, open) {
    const steps = open ? 1 : Math.ceil((to - from) / (Math.PI / 48));
    for (let i = 0; i < steps; i++) {
      const angle = from + (to - from) * i / steps;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      ring.push({ x: Math.abs(x) < 1e-9 ? 0 : x, y: Math.abs(y) < 1e-9 ? 0 : y, open });
    }
  }

  // A single chord per opening gives it four straight edges. Refine the
  // material between openings and include all four cardinal points.
  for (let i = 0; i < 4 * perQuarter; i++) {
    const from = i * pitch;
    const middle = from + pitch / 2;
    addArc(from, from + gap / 2, false);
    addArc(from + gap / 2, middle + holeAngle / 2, true);
    addArc(middle + holeAngle / 2, from + pitch, false);
  }

  const inradius = radius * Math.cos(Math.max(holeAngle, Math.PI / 48) / 2);
  const openings = roundOpenings(inradius - bar, cell, bar);
  if (!openings.length) throw new Error('Reduce the cell size, wall thickness or mesh width, or increase the diameter to fit an opening inside the solid base border.');

  const slabs = floorSlabs(openings, radius);
  const cuts = slabs.slice(1).map(slab => slab.bottom);
  // A cut very close to a ring vertex is the same seam at STL precision.
  for (const vertex of ring) {
    const cut = cuts.find(y => Math.abs(vertex.y - y) < 0.00005);
    if (cut !== undefined) vertex.y = cut;
  }

  const boundary = ring.flatMap((start, i) => {
    const end = ring[(i + 1) % ring.length];
    const ascending = end.y > start.y;
    const between = cuts.filter(y => y > Math.min(start.y, end.y) && y < Math.max(start.y, end.y));
    if (!ascending) between.reverse();
    return [start, ...between.map(y => ({
      x: start.x + (end.x - start.x) * (y - start.y) / (end.y - start.y),
      y,
      open: start.open,
    }))];
  });

  function atHeight(x, y, z) {
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  }

  function plate(polygon) {
    const center = polygon.reduce(([x, y], p) => [x + p.x / polygon.length, y + p.y / polygon.length], [0, 0]);
    const bottom = atHeight(...center, 0);
    const top = atHeight(...center, base);
    polygon.forEach((a, index) => {
      const b = polygon[(index + 1) % polygon.length];
      if (a.x === b.x && a.y === b.y) return;
      triangle(bottom, atHeight(b.x, b.y, 0), atHeight(a.x, a.y, 0));
      triangle(top, atHeight(a.x, a.y, base), atHeight(b.x, b.y, base));
    });
  }

  const left = boundary.filter(p => p.x <= 0).sort((a, b) => a.y - b.y);
  const right = boundary.filter(p => p.x >= 0).sort((a, b) => a.y - b.y);
  // Adjacent slabs share seam vertices even where partial openings start or end.
  for (const { bottom, top, holes, bottomCuts, topCuts } of slabs) {
    const leftSide = left.filter(p => p.y >= bottom && p.y <= top);
    const rightSide = right.filter(p => p.y >= bottom && p.y <= top);

    for (let section = 0; section <= holes.length; section++) {
      const start = holes[section - 1];
      const end = holes[section];
      const startBottom = start?.low.right ?? leftSide[0].x;
      const startTop = start?.high.right ?? leftSide.at(-1).x;
      const endBottom = end?.low.left ?? rightSide[0].x;
      const endTop = end?.high.left ?? rightSide.at(-1).x;
      const bottomXs = [startBottom, ...bottomCuts.filter(x => x > startBottom && x < endBottom), endBottom];
      const topXs = [endTop, ...topCuts.filter(x => x > startTop && x < endTop).reverse(), startTop];
      plate([
        ...bottomXs.map(x => ({ x, y: bottom })),
        ...(end === undefined ? rightSide.slice(1, -1) : []),
        ...topXs.map(x => ({ x, y: top })),
        ...(start === undefined ? leftSide.slice(1, -1).reverse() : []),
      ]);
    }

    function holeWall(x, y, nextX, nextY) {
      if (x === nextX && y === nextY) return;
      quad(atHeight(x, y, 0), atHeight(nextX, nextY, 0), atHeight(nextX, nextY, base), atHeight(x, y, base));
    }

    for (const hole of holes) {
      holeWall(hole.low.left, bottom, hole.high.left, top);
      holeWall(hole.high.right, top, hole.low.right, bottom);
      if (hole.starts) holeWall(hole.low.right, bottom, hole.low.left, bottom);
      if (hole.ends) holeWall(hole.high.left, top, hole.high.right, top);
    }
  }

  return boundary.map(({ x, y, open }, i) => {
    const next = boundary[(i + 1) % boundary.length];
    return [[x, y], [next.x, next.y], open];
  });
}

export function checkDensity(cells) {
  if (cells > 90000) throw new Error('This mesh is too dense. Increase the cell size or mesh width, or reduce the dimensions.');
}

function normal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  const magnitude = Math.hypot(x, y, z);
  return [x / magnitude, y / magnitude, z / magnitude];
}

export function meshBuilder() {
  const data = [];
  function triangle(a, b, c) {
    const n = normal(a, b, c);
    data.push(...a, ...n, ...b, ...n, ...c, ...n);
  }

  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(a, c, d);
  }
  return { data, triangle, quad };
}

export function potSizes(config, includeGrid = true) {
  if (config.shape !== 'round' && config.shape !== 'rectangle') throw new Error('Choose a pot shape.');
  const round = config.shape === 'round';
  const fields = [...(round ? ['diameter'] : ['width', 'length']), 'height',
    ...(includeGrid ? ['cell', 'bar'] : []), 'wall', 'base', 'rim', 'lip'];
  const sizes = {};
  for (const field of fields) {
    const [label, min, max] = settings[field];
    const value = config[field];
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new Error(label + ' must be between ' + min + ' and ' + max + ' mm.');
    }
    sizes[field] = Math.round(value * 100) / 100;
  }

  return sizes;
}

export function potMesh(config) {
  const sizes = potSizes(config);
  const round = config.shape === 'round';
  const { height, wall, base, rim, lip, cell, bar } = sizes;
  const width = round ? sizes.diameter : sizes.width;
  const length = round ? sizes.diameter : sizes.length;
  const lower = Math.max(base, rim);
  const upper = height - rim;
  if (Math.round((upper - lower) * 100) < Math.round((cell + bar) * 100)) {
    throw new Error('Increase height or reduce the rim depth, base thickness or mesh size to fit a row of openings.');
  }

  const innerX = width - 2 * wall;
  const innerY = length - 2 * wall;
  const rows = lattice(upper - lower, cell, bar);

  function rectangularPoint([u, v], z, offset = 0) {
    // Move the outside face perpendicular to the side. Only the footprint
    // extremes move along each axis, so the two solid sides meet at the corner.
    const x = u * (innerX / 2 + (Math.abs(u) === 1 ? offset : 0));
    const y = v * (innerY / 2 + (Math.abs(v) === 1 ? offset : 0));
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  }

  function roundPoint([x, y], z, offset = 0) {
    const scale = 1 + offset / (innerX / 2);
    return [Math.fround(x * scale), Math.fround(y * scale), Math.fround(z)];
  }

  const { data, triangle, quad } = meshBuilder();

  function rectangularFloor() {
    const x = axis(innerX, sizes);
    const y = axis(innerY, sizes);
    if (!x.openings.includes(true) || !y.openings.includes(true)) {
      throw new Error('Reduce the cell size, wall thickness or mesh width, or increase the footprint to fit an opening between the solid corners.');
    }
    const nx = x.openings.length;
    const ny = y.openings.length;
    checkDensity(nx * ny + (nx + ny) * 2 * rows.length);
    // Expose the top and bottom of the perforated floor, plus the side of every
    // drainage opening. Its outer boundary meets the wall at shared vertices.
    const floorHole = (i, j) => x.openings[i] && y.openings[j];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        if (floorHole(i, j)) continue;
        const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const bottom = corners.map(([u, v]) => rectangularPoint([x.values[u], y.values[v]], 0));
        const top = corners.map(([u, v]) => rectangularPoint([x.values[u], y.values[v]], base));
        quad(bottom[3], bottom[2], bottom[1], bottom[0]);
        quad(...top);
        const holes = [floorHole(i, j - 1), floorHole(i + 1, j), floorHole(i, j + 1), floorHole(i - 1, j)];
        holes.forEach((isHole, side) => {
          if (!isHole) return;
          const next = (side + 1) % 4;
          quad(bottom[side], bottom[next], top[next], top[side]);
        });
      }
    }

    const edges = [];
    for (let i = 0; i < nx; i++) edges.push([[i, 0], [i + 1, 0], x.openings[i]]);
    for (let j = 0; j < ny; j++) edges.push([[nx, j], [nx, j + 1], y.openings[j]]);
    for (let i = nx - 1; i >= 0; i--) edges.push([[i + 1, ny], [i, ny], x.openings[i]]);
    for (let j = ny - 1; j >= 0; j--) edges.push([[0, j + 1], [0, j], y.openings[j]]);

    return edges.map(([[a, b], [c, d], open]) => [[x.values[a], y.values[b]], [x.values[c], y.values[d]], open]);
  }

  const edges = round ? roundFloor(sizes, triangle, quad) : rectangularFloor();
  checkDensity(data.length / 72 + edges.length * rows.length);
  const point = round ? roundPoint : rectangularPoint;

  const levels = [0, base];
  if (lower > base) levels.push(lower);
  for (const row of rows.slice(0, -1)) levels.push(lower + row.end);
  levels.push(upper, height);
  const firstMeshRow = lower > base ? 2 : 1;
  const topBand = levels.length - 2;
  const offsets = lip > 0 ? [0, wall, wall + lip] : [0, wall];
  const carveRim = decorated(config);
  if (carveRim) {
    const rings = [upper, height].map(z => edges.map(([a]) => point(a, z, wall + lip)));
    engraveWall(rings, config, triangle);
  }

  function solid(layer, band, edge) {
    if (layer < 0 || layer >= offsets.length - 1 || band < 0 || band > topBand) return false;
    if (layer === 1) return band === topBand;
    return !(rows[band - firstMeshRow]?.open && edges[edge][2]);
  }

  // Walk wall and rim cells counterclockwise, emitting only exposed faces.
  for (let layer = 0; layer < offsets.length - 1; layer++) {
    for (let band = 0; band <= topBand; band++) {
      edges.forEach(([a, b], edge) => {
        if (!solid(layer, band, edge)) return;
        const previous = (edge + edges.length - 1) % edges.length;
        const next = (edge + 1) % edges.length;
        const corners = [[a, layer], [a, layer + 1], [b, layer + 1], [b, layer]];
        const bottom = corners.map(([position, k]) => point(position, levels[band], offsets[k]));
        const top = corners.map(([position, k]) => point(position, levels[band + 1], offsets[k]));
        if (!solid(layer, band - 1, edge)) quad(bottom[3], bottom[2], bottom[1], bottom[0]);
        if (!solid(layer, band + 1, edge)) quad(...top);
        if (!solid(layer, band, previous)) quad(bottom[0], bottom[1], top[1], top[0]);
        if (!solid(layer + 1, band, edge) && !(carveRim && band === topBand)) {
          quad(bottom[1], bottom[2], top[2], top[1]);
        }
        if (!solid(layer, band, next)) quad(bottom[2], bottom[3], top[3], top[2]);
        if (band > 0 && !solid(layer - 1, band, edge)) quad(bottom[3], bottom[0], top[0], top[3]);
      });
    }
  }

  return { vertices: new Float32Array(data), bounds: [width + 2 * lip, length + 2 * lip, height] };
}

export function binaryStl(vertices) {
  const triangles = vertices.length / 18;
  const file = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(file);
  const title = 'Bonsai Pot Studio | millimeters';
  for (let index = 0; index < title.length; index++) view.setUint8(index, title.charCodeAt(index));
  view.setUint32(80, triangles, true);

  for (let face = 0; face < triangles; face++) {
    const offset = 84 + face * 50;
    const start = face * 18;
    for (let axis = 0; axis < 3; axis++) {
      view.setFloat32(offset + axis * 4, vertices[start + 3 + axis], true);
      for (let vertex = 0; vertex < 3; vertex++) {
        view.setFloat32(offset + 12 + vertex * 12 + axis * 4, vertices[start + vertex * 6 + axis], true);
      }
    }
  }
  return file;
}
