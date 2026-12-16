import { defaults, meshBuilder, roundOpenings, settings } from './pot.mjs';
import { fitsInside, triangulatePlate } from './plate.mjs';
import { decorated, engraveWall } from './decoration.mjs';

export const solidDefaults = {
  tray: {
    ...defaults, shape: 'rectangle', width: 180, length: 120, height: 15, wall: 2.4, base: 2.4,
    corner: 0, spacers: 0, spacerHeight: 4, spacerDiameter: 12, positions: [],
  },
  ceramic: {
    ...defaults, shape: 'rectangle', width: 170, length: 120, height: 48, wall: 3.2, base: 3.5,
    taper: 8, curve: 65, corner: 13, rim: 5, lip: 3, drain: 20,
    drainCell: 4, drainBar: 1.6, wireDiameter: 3, wireMargin: 5, finish: 'terracotta',
  },
};

export const solidSettings = {
  tray: {
    ...settings,
    diameter: ['Diameter', 35, 450, 1],
    width: ['Width', 35, 450, 1],
    length: ['Length', 35, 450, 1],
    height: ['Wall height', 3, 65, 0.5],
    corner: ['Corner radius', 0, 60, 0.5],
    spacers: ['Spacer count', 0, 12, 1, ''],
    spacerHeight: ['Spacer height', 0.8, 30, 0.1],
    spacerDiameter: ['Spacer diameter', 3, 45, 0.5],
  },
  ceramic: {
    ...settings,
    taper: ['Wall flare', 0, 40, 0.5],
    curve: ['Wall curve', 0, 100, 5, '%'],
    corner: ['Corner radius', 0, 40, 0.5],
    wireDiameter: ['Wire hole diameter', 1, 10, 0.5],
    wireMargin: ['Wire hole margin', 1, 60, 0.5],
    drain: ['Drain diameter', 0, 65, 0.5],
    drainCell: ['Drain mesh opening', 1.5, 20, 0.5],
    drainBar: ['Drain mesh width', 0.8, 6, 0.1],
  },
};

const segmentCount = 96;
const directions = Array.from({ length: segmentCount }, (_, index) => {
  const angle = index * 2 * Math.PI / segmentCount;
  return [Math.cos(angle), Math.sin(angle)].map(value => Math.abs(value) < 1e-10 ? 0 : value);
});

function ring(round, halfX, halfY, corner, z, cornerSegments) {
  const height = Math.fround(z);
  if (round) {
    return directions.map(([u, v]) => [Math.fround(halfX * u), Math.fround(halfY * v), height]);
  }

  // Sample each corner directly over its quarter circle. Rays cast from
  // the center undersample small corners and make long trays look faceted.
  const points = [];
  const centers = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  centers.forEach(([signX, signY], quadrant) => {
    const cx = signX * (halfX - corner);
    const cy = signY * (halfY - corner);
    for (let step = 0; step <= cornerSegments; step++) {
      const angle = (quadrant + step / cornerSegments) * Math.PI / 2;
      const x = cx + corner * Math.cos(angle);
      const y = cy + corner * Math.sin(angle);
      points.push([Math.fround(x), Math.fround(y), height]);
    }
  });
  return points;
}

function samePoint(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function distinctOutline(points) {
  return points.filter((point, index) => !samePoint(point, points[(index + points.length - 1) % points.length]));
}

function circle(x, y, radius, segments = 24) {
  return Array.from({ length: segments }, (_, index) => {
    const angle = index * 2 * Math.PI / segments;
    return [Math.fround(x + radius * Math.cos(angle)), Math.fround(y + radius * Math.sin(angle))];
  });
}

export function traySpacerPositions(config) {
  const width = config.shape === 'round' ? config.diameter : config.width;
  const length = config.shape === 'round' ? config.diameter : config.length;
  const radius = config.spacerDiameter / 2;
  const factor = config.spacers === 1 ? 0 : 0.64;
  const xSpan = factor * Math.max(0, width / 2 - config.wall - radius - 1);
  const ySpan = factor * Math.max(0, length / 2 - config.wall - radius - 1);
  return Array.from({ length: config.spacers }, (_, index) => {
    const angle = 2 * Math.PI * index / config.spacers;
    const rounded = value => Math.round(value * 100) / 100;
    return {
      x: config.positions[index]?.x ?? rounded(xSpan * Math.cos(angle)),
      y: config.positions[index]?.y ?? rounded(ySpan * Math.sin(angle)),
    };
  });
}

export function solidMesh(type, config) {
  const ceramic = type === 'ceramic';
  const round = config.shape === 'round';
  const keys = [...(round ? ['diameter'] : ['width', 'length', 'corner']), 'height', 'wall', 'base'];
  if (ceramic) {
    keys.push('taper', 'curve', 'rim', 'lip', 'drain', 'wireMargin', 'wireDiameter');
    if (config.drain > 0) keys.push('drainCell', 'drainBar');
  } else {
    keys.push('spacers');
    if (config.spacers > 0) keys.push('spacerHeight', 'spacerDiameter');
  }
  const values = {};
  for (const key of keys) {
    const [label, min, max, , unit = 'mm'] = solidSettings[type][key];
    const value = config[key];
    if (!Number.isFinite(value) || value < min || value > max) {
      const suffix = unit ? ' ' + unit : '';
      throw new Error(label + ' must be between ' + min + ' and ' + max + suffix + '.');
    }
    values[key] = Math.round(value * 100) / 100;
  }

  const {
    height, wall, base, taper = 0, curve = 0, rim = 0, lip = 0, corner = 0,
    drain = 0, wireDiameter, wireMargin, drainCell, drainBar, spacers = 0, spacerHeight, spacerDiameter,
  } = values;
  const width = round ? values.diameter : values.width;
  const length = round ? values.diameter : values.length;
  const bodyTop = height - rim;
  const bottomHalf = Math.min(width, length) / 2 - taper;
  if (height - base < 0.5 || bodyTop < 0.5) {
    throw new Error('Increase the height or reduce the base thickness or rim depth.');
  }
  if (bottomHalf - wall < 1) throw new Error('Increase the footprint or reduce wall thickness or flare.');
  if (!Number.isInteger(spacers)) throw new Error('Spacer count must be a whole number.');

  const largestCorner = corner + lip;
  // Use an even segment count so each arc has an exact midpoint.
  const halfStep = Math.acos(1 - 0.015 / Math.max(0.015, largestCorner));
  const accurateSegments = 2 * Math.ceil(Math.PI / (8 * halfStep));
  const minimumSegments = largestCorner < 0.25 ? 8 : 32;
  const cornerSegments = !round && largestCorner > 0 ? Math.max(minimumSegments, accurateSegments) : 1;

  function profile(z, inset = 0, extension = 0) {
    const t = Math.min(1, z / bodyTop);
    const offset = -taper * (1 - t - curve / 100 * t * (1 - t)) - inset + extension;
    const a = width / 2 + offset;
    const b = length / 2 + offset;
    const radius = Math.max(0, Math.min(corner - inset + extension, a - 0.01, b - 0.01));
    return ring(round, a, b, radius, z, cornerSegments);
  }

  const { data, triangle } = meshBuilder();
  function at([x, y], z) { return [x, y, Math.fround(z)]; }

  function surfaceQuad(a, b, c, d) {
    // A profile can end at a sharp inner corner while the outer profile
    // still has a radius. Collapse each zero-length edge without holes.
    if (!samePoint(a, b) && !samePoint(b, c) && !samePoint(a, c)) triangle(a, b, c);
    if (!samePoint(a, c) && !samePoint(c, d) && !samePoint(a, d)) triangle(a, c, d);
  }

  function wallStrip(lower, upper, outside) {
    lower.forEach((a, i) => {
      const next = (i + 1) % lower.length;
      if (outside) surfaceQuad(a, lower[next], upper[next], upper[i]);
      else surfaceQuad(lower[next], a, upper[i], upper[next]);
    });
  }

  const outerBottom = profile(0);
  const innerBottom = profile(base, wall);
  const floorHoles = [];
  const supports = [];

  if (ceramic) {
    if (drain / 2 + 0.5 >= bottomHalf - wall) {
      throw new Error('Reduce the drain diameter or increase the footprint.');
    }
    if (drain > 0) {
      // The base itself is the mesh. Both faces share the same cutouts, so
      // the grid is printed flat together with the rest of the bottom.
      const openings = roundOpenings(drain / 2, drainCell, drainBar);
      for (const { polygon } of openings) {
        const points = polygon.map(([x, y]) => [Math.fround(x), Math.fround(y)]);
        const [firstX, firstY] = points[0];
        const [lastX, lastY] = points.at(-1);
        if (firstX === lastX && firstY === lastY) points.pop();
        floorHoles.push(points);
      }
    }

    const wireRadius = wireDiameter / 2;
    const inset = wall + wireMargin + wireRadius;
    if (inset >= bottomHalf) throw new Error('Reduce the wire hole margin or increase the footprint.');
    const diagonalIndex = round ? segmentCount / 8 : Math.floor(cornerSegments / 2);
    const diagonal = profile(0, inset)[diagonalIndex];
    const [x, y] = diagonal;
    if (Math.min(x, y) < wireRadius + 0.25 || Math.hypot(x, y) < drain / 2 + wireRadius + 0.5) {
      throw new Error('Give the wire holes more room by reducing their margin, diameter or the drain diameter.');
    }
    for (const dx of [-x, x]) {
      for (const dy of [-y, y]) floorHoles.push(circle(dx, dy, wireRadius));
    }
  } else if (spacers) {
    const radius = spacerDiameter / 2;
    const positions = traySpacerPositions({ ...config, ...values });
    for (const [index, point] of positions.entries()) {
      const { x, y } = point;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !fitsInside(innerBottom, [x, y], radius + 0.5)) {
        throw new Error('Spacer ' + (index + 1) + ' must fit inside the tray walls.');
      }
      if (positions.slice(0, index).some(other => Math.hypot(x - other.x, y - other.y) < spacerDiameter + 0.5)) {
        throw new Error('Separate the spacers or reduce their diameter.');
      }
      supports.push(circle(x, y, radius));
    }
  }

  triangulatePlate(distinctOutline(outerBottom), floorHoles, 0, false, triangle);
  triangulatePlate(distinctOutline(innerBottom), [...floorHoles, ...supports], base, true, triangle);
  for (const hole of floorHoles) wallStrip(hole.map(p => at(p, 0)), hole.map(p => at(p, base)), false);
  for (const support of supports) {
    const top = base + spacerHeight;
    wallStrip(support.map(p => at(p, base)), support.map(p => at(p, top)), true);
    triangulatePlate(support, [], top, true, triangle);
  }

  const sections = ceramic
    ? [...Array.from({ length: 13 }, (_, index) => [bodyTop * index / 12, 0]),
        [bodyTop + rim * 0.3, lip * 0.7], [bodyTop + rim * 0.6, lip],
        [bodyTop + rim * 0.8, lip * 0.93], [height, lip * 0.65]]
    : [[0, 0], [height, 0]];
  let outside = outerBottom;
  let inside = innerBottom;
  const carveBody = decorated(config);
  const rings = [distinctOutline(outerBottom)];
  for (const [z, extension] of sections.slice(1)) {
    const outerNext = profile(z, 0, extension);
    if (carveBody && z <= bodyTop) rings.push(distinctOutline(outerNext));
    else wallStrip(outside, outerNext, true);
    outside = outerNext;
    if (z <= base) continue;
    const innerNext = profile(z, wall);
    wallStrip(inside, innerNext, false);
    inside = innerNext;
  }
  if (carveBody) engraveWall(rings, config, triangle);

  for (let i = 0; i < inside.length; i++) {
    const next = (i + 1) % inside.length;
    surfaceQuad(inside[i], outside[i], outside[next], inside[next]);
  }

  return {
    vertices: new Float32Array(data),
    bounds: [width + 2 * lip, length + 2 * lip, Math.max(height, base + (spacerHeight ?? 0))],
  };
}
