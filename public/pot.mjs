export const defaults = {
  shape: 'round', diameter: 150, width: 160, length: 110, height: 70,
  cell: 9, bar: 2.4, wall: 2.4, base: 2.4, rim: 4, lip: 3,
};

export const settings = {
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

// Center whole openings along each span, leaving a solid bar at either end.
function lattice(span, opening, bar) {
  const count = Math.floor((span + 1e-9) / (opening + bar));
  if (!count) return [{ end: span, open: false }];
  const margin = (span - count * opening - (count - 1) * bar) / 2;
  const strips = [{ end: margin, open: false }];
  for (let index = 0; index < count; index++) {
    const end = margin + index * (opening + bar) + opening;
    strips.push({ end, open: true });
    strips.push({ end: index === count - 1 ? span : end + bar, open: false });
  }
  return strips;
}

function axis(span, config, round) {
  const values = [-1];
  const openings = [];
  let start = 0;
  for (const strip of lattice(span, config.cell, config.bar)) {
    const ends = [strip.end];
    const middle = span / 2;
    if (round && middle - start > 0.0001 && strip.end - middle > 0.0001) ends.unshift(middle);
    for (const end of ends) {
      // Refine curved edges without changing the solid/open pattern.
      const pieces = round ? Math.ceil((end - start) / span * 24) : 1;
      for (let part = 1; part <= pieces; part++) {
        const position = part === pieces ? end : start + (end - start) * part / pieces;
        values.push(2 * position / span - 1);
        openings.push(strip.open);
      }
      start = end;
    }
  }
  return { values, openings };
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

export function potMesh(config) {
  if (config.shape !== 'round' && config.shape !== 'rectangle') throw new Error('Choose a pot shape.');
  const round = config.shape === 'round';
  const fields = [...(round ? ['diameter'] : ['width', 'length']), 'height', 'cell', 'bar', 'wall', 'base', 'rim', 'lip'];
  const sizes = {};
  for (const field of fields) {
    const [label, min, max] = settings[field];
    const value = config[field];
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new Error(label + ' must be between ' + min + ' and ' + max + ' mm.');
    }
    sizes[field] = Math.round(value * 100) / 100;
  }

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
  // Approximate round wall spacing using the mid-wall arc length per quadrant.
  const x = axis(round ? Math.PI * (width - wall) / 4 : innerX, sizes, round);
  const y = axis(round ? Math.PI * (length - wall) / 4 : innerY, sizes, round);
  if (!x.openings.includes(true) || !y.openings.includes(true)) {
    throw new Error('Reduce the cell size or increase the footprint so a drainage opening fits in the base.');
  }
  const rows = lattice(upper - lower, cell, bar);
  const nx = x.openings.length;
  const ny = y.openings.length;
  if (nx * ny + (nx + ny) * 2 * rows.length > 90000) {
    throw new Error('This mesh is too dense. Increase the cell size or mesh width, or reduce the dimensions.');
  }

  function point(i, j, z, offset = 0) {
    const u = x.values[i];
    const v = y.values[j];
    const px = round ? u * Math.sqrt(1 - v * v / 2) : u;
    const py = round ? v * Math.sqrt(1 - u * u / 2) : v;
    return [Math.fround(px * (innerX / 2 + offset)), Math.fround(py * (innerY / 2 + offset)), Math.fround(z)];
  }

  const data = [];
  function triangle(a, b, c) {
    const n = normal(a, b, c);
    data.push(...a, ...n, ...b, ...n, ...c, ...n);
  }

  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(a, c, d);
  }

  // Expose the top and bottom of the perforated floor, plus the side of every
  // drainage opening. Its outer boundary meets the wall at shared vertices.
  const floorHole = (i, j) => x.openings[i] && y.openings[j];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      if (floorHole(i, j)) continue;
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const bottom = corners.map(([u, v]) => point(u, v, 0));
      const top = corners.map(([u, v]) => point(u, v, base));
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

  const levels = [0, base];
  if (lower > base) levels.push(lower);
  for (const row of rows.slice(0, -1)) levels.push(lower + row.end);
  levels.push(upper, height);
  const firstMeshRow = lower > base ? 2 : 1;
  const topBand = levels.length - 2;
  const offsets = lip > 0 ? [0, wall, wall + lip] : [0, wall];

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
        const bottom = corners.map(([[i, j], k]) => point(i, j, levels[band], offsets[k]));
        const top = corners.map(([[i, j], k]) => point(i, j, levels[band + 1], offsets[k]));
        if (!solid(layer, band - 1, edge)) quad(bottom[3], bottom[2], bottom[1], bottom[0]);
        if (!solid(layer, band + 1, edge)) quad(...top);
        if (!solid(layer, band, previous)) quad(bottom[0], bottom[1], top[1], top[0]);
        if (!solid(layer + 1, band, edge)) quad(bottom[1], bottom[2], top[2], top[1]);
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
