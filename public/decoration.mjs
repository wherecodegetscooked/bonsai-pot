// Recess the outside surface only. Keeping both boundary rings intact lets
// the same strip meet the existing rim, base and mesh without T-junctions.
export const decorationDefaults = {
  pattern: 'plain', spacing: 12, depth: 0.6, lettering: '', textHeight: 10,
};
export const decorationSettings = {
  spacing: ['Pattern spacing', 4, 50, 0.5],
  depth: ['Cut depth', 0.1, 3, 0.1],
  textHeight: ['Letter height', 2, 40, 0.5],
};

export function decorated(config) {
  return Boolean((config.pattern && config.pattern !== 'plain') || config.lettering?.trim());
}

export function maxCutDepth(wall) {
  return Math.min(3, Math.floor(wall * 5) / 10);
}

function letteringMask(text, maxWidth, maxHeight) {
  // Rasterize once, then use the glyph coverage as a depth map in mm.
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = 'bold 96px sans-serif';
  ctx.font = font;
  const metrics = ctx.measureText(text);
  canvas.width = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) + 4;
  canvas.height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) + 4;
  const scale = Math.min(maxWidth / canvas.width, maxHeight / canvas.height);
  if (scale * canvas.height < 1.5) throw new Error('Shorten the lettering or enlarge the front surface.');
  ctx.font = font;
  ctx.fillText(text, metrics.actualBoundingBoxLeft + 2, metrics.actualBoundingBoxAscent + 2);
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: width * scale, height: height * scale,
    sample(u, v) {
      const x = Math.floor(width / 2 + u / scale);
      const y = Math.floor(height / 2 - v / scale);
      if (x < 0 || x >= width || y < 0 || y >= height) return 0;
      return data[4 * (y * width + x) + 3] / 255;
    },
  };
}

function texture(pattern, x, y) {
  const phase = 2 * Math.PI;
  const groove = t => (0.5 + 0.5 * Math.cos(t * phase)) ** 3;
  if (pattern === 'flutes') return 0.5 + 0.5 * Math.cos(x * phase);
  if (pattern === 'waves') return groove(y + 0.32 * Math.cos(x * phase));
  if (pattern === 'diamonds') return Math.max(groove(x + y), groove(x - y));
  return 0;
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp = value => Math.max(0, Math.min(1, value));

export function engraveWall(rings, config, triangle) {
  const { pattern, depth, wall, textHeight, lettering } = config;
  const spacing = pattern === 'plain' ? 16 : config.spacing;
  const round = config.shape === 'round';
  const text = lettering.trim();
  const limit = maxCutDepth(wall);
  if (!(depth >= 0.1 && depth <= limit)) throw new Error('Cut depth must be between 0.1 and ' + limit + ' mm for this wall.');
  if (!(spacing >= 4 && spacing <= 50)) throw new Error('Pattern spacing must be between 4 and 50 mm.');
  if (text && !(textHeight >= 2 && textHeight <= 40)) throw new Error('Letter height must be between 2 and 40 mm.');
  const first = rings[0], last = rings.at(-1);
  const height = last[0][2] - first[0][2];
  const mid = rings[Math.floor(rings.length / 2)];
  const radius = Math.max(...mid.map(p => p[0]));
  const halfLength = Math.max(...mid.map(p => p[1]));
  const front = round ? radius * 1.05 : radius - (config.corner || 0);
  if (!round && Math.max(radius, halfLength) - (config.corner || 0) < 1) {
    throw new Error('Reduce the corner radius to leave a flat wall for engraving.');
  }
  const label = text ? letteringMask(text, front * 1.7, Math.min(textHeight, height * 0.72)) : null;
  const pitch = round ? 2 * Math.PI * radius / Math.round(2 * Math.PI * radius / spacing) : spacing;
  const perimeter = round ? 2 * Math.PI * radius : 4 * (radius + halfLength);
  const step = Math.max(perimeter / 1050, Math.min(pitch / 16, 1.5));
  const vertical = pattern === 'waves' || pattern === 'diamonds';
  const bands = Math.max(rings.length - 1, vertical ? Math.min(120, Math.ceil(height / step)) : 6);

  // Add denser samples across the lettering without refining the entire pot.
  function samples(start, end, count, extent) {
    const values = Array.from({ length: count }, (_, i) => i / count);
    if (label && end > start) {
      const n = Math.ceil(extent / label.height * 32);
      for (let i = 0; i <= n; i++) {
        const t = ((i / n - 0.5) * extent - start) / (end - start);
        if (t > 0.0001 && t < 0.9999 && Math.abs(t * count - Math.round(t * count)) > 0.0001) values.push(t);
      }
      values.sort((a, b) => a - b);
    }
    return values;
  }
  const columns = [];
  const starts = [];
  mid.forEach(([x, y], i) => {
    const j = (i + 1) % mid.length;
    const [nx, ny] = mid[j];
    const frontSide = y < 0 && ny < 0 && nx > x;
    const u = round ? radius * Math.atan2(x, -y) : x;
    const v = round ? radius * Math.atan2(nx, -ny) : nx;
    const count = Math.max(1, Math.ceil(Math.hypot(nx - x, ny - y) / step));
    starts.push(columns.length);
    for (const t of samples(u, frontSide ? v : u, count, label?.width)) {
      const a = mix(x, nx, t), b = mix(y, ny, t);
      const sideX = Math.abs(a) === radius;
      const sideY = Math.abs(b) === halfLength;
      const horizontal = round ? mix(u, v < u ? v + 2 * Math.PI * radius : v, t) : sideY ? a : b;
      const edge = (sideY ? radius : halfLength) - (config.corner || 0) - Math.abs(horizontal);
      const fade = round ? 1 : sideX || sideY ? clamp(edge / (depth * 2)) : 0;
      columns.push({ i, j, t, horizontal, fade, sideY, frontSide });
    }
  });
  const rows = samples(-height / 2, height / 2, bands, label?.height).slice(1);
  // Leave a smooth strip at each boundary. Triangles that fan out from a
  // long flat edge should never extend across a groove or a letter.
  const border = Math.min(0.4 / height, 0.5 / bands);
  rows.unshift(border);
  rows.push(1 - border);
  if (columns.length * rows.length > 250000) throw new Error('Increase the pattern spacing or shorten the lettering.');
  let previous;
  for (const f of rows) {
    const index = f * (rings.length - 1);
    const lower = rings[Math.floor(index)], upper = rings[Math.floor(index) + 1];
    const z = Math.fround(first[0][2] + f * height);
    const yOffset = (f - 0.5) * height;
    const ring = columns.map(({ i, j, t, horizontal, fade, sideY, frontSide }) => {
      function coordinate(k) {
        return mix(mix(lower[i][k], lower[j][k], t), mix(upper[i][k], upper[j][k], t), index % 1);
      }
      let x = coordinate(0), y = coordinate(1);
      let amount = texture(pattern, horizontal / pitch, yOffset / pitch);
      if (label && frontSide && Math.abs(horizontal) < label.width / 2 + 2 && Math.abs(yOffset) < label.height / 2 + 1) {
        amount = label.sample(horizontal, yOffset);
      }
      const cut = amount * depth * fade * clamp((Math.min(f, 1 - f) - border) * 10);
      if (round) {
        const factor = 1 - cut / Math.hypot(x, y);
        x *= factor;
        y *= factor;
      } else if (sideY) y -= Math.sign(y) * cut;
      else x -= Math.sign(x) * cut;
      return [Math.fround(x), Math.fround(y), z];
    });
    if (!previous) bridge(first, ring, true);
    else previous.forEach((a, i) => {
      const j = (i + 1) % ring.length;
      triangle(a, previous[j], ring[j]);
      triangle(a, ring[j], ring[i]);
    });
    previous = ring;
  }
  bridge(last, previous, false);

  function bridge(boundary, ring, bottom) {
    const face = bottom ? triangle : (a, b, c) => triangle(c, b, a);
    boundary.forEach((a, i) => {
      const next = (i + 1) % boundary.length;
      const end = starts[i + 1] ?? ring.length;
      face(a, boundary[next], ring[end % ring.length]);
      for (let k = starts[i]; k < end; k++) face(a, ring[(k + 1) % ring.length], ring[k]);
    });
  }
}
