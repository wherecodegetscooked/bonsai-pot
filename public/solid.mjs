import { defaults, meshBuilder, settings } from './pot.mjs';

export const solidDefaults = {
  tray: { ...defaults, shape: 'rectangle', width: 180, length: 120, height: 15, wall: 2.4, base: 2.4 },
  ceramic: {
    ...defaults, shape: 'rectangle', width: 170, length: 120, height: 48, wall: 3.2, base: 3.5,
    taper: 8, curve: 65, corner: 13, rim: 5, lip: 3, feet: 4, drain: 12, finish: 'terracotta',
  },
};

export const solidSettings = {
  tray: { ...settings, height: ['Wall height', 3, 65, 0.5] },
  ceramic: {
    ...settings,
    taper: ['Wall flare', 0, 40, 0.5],
    curve: ['Wall curve', 0, 100, 5, '%'],
    corner: ['Corner radius', 0, 40, 0.5],
    feet: ['Foot height', 0, 20, 0.5],
    drain: ['Drain hole diameter', 0, 65, 0.5],
  },
};

const segmentCount = 96;
const directions = Array.from({ length: segmentCount }, (_, index) => {
  const angle = index * 2 * Math.PI / segmentCount;
  return [Math.cos(angle), Math.sin(angle)].map(value => Math.abs(value) < 1e-10 ? 0 : value);
});

function ring(round, halfX, halfY, corner, z) {
  return directions.map(([u, v]) => {
    if (round) return [Math.fround(halfX * u), Math.fround(halfY * v), Math.fround(z)];

    const divisor = Math.max(Math.abs(u), Math.abs(v));
    let x = halfX * u / divisor;
    let y = halfY * v / divisor;
    if (corner > 0 && Math.abs(x) > halfX - corner && Math.abs(y) > halfY - corner) {
      // Intersect the ray with the rounded corner's circular arc.
      const cx = halfX - corner;
      const cy = halfY - corner;
      const length = Math.hypot(halfX * u, halfY * v);
      const dx = Math.abs(halfX * u) / length;
      const dy = Math.abs(halfY * v) / length;
      const projected = dx * cx + dy * cy;
      const distance = projected + Math.sqrt(Math.max(0, projected ** 2 - cx ** 2 - cy ** 2 + corner ** 2));
      x = Math.sign(u) * dx * distance;
      y = Math.sign(v) * dy * distance;
    }
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  });
}

export function solidMesh(type, config) {
  const ceramic = type === 'ceramic';
  const round = config.shape === 'round';
  const keys = [...(round ? ['diameter'] : ['width', 'length']), 'height', 'wall', 'base'];
  if (ceramic) keys.push('taper', 'curve', 'rim', 'lip', 'feet', 'drain', ...(!round ? ['corner'] : []));
  const values = {};
  for (const key of keys) {
    const [label, min, max, , unit = 'mm'] = solidSettings[type][key];
    const value = config[key];
    if (!Number.isFinite(value) || value < min || value > max) throw new Error(label + ' must be between ' + min + ' and ' + max + ' ' + unit + '.');
    values[key] = Math.round(value * 100) / 100;
  }

  const {
    height, wall, base, taper = 0, curve = 0, rim = 0, lip = 0, feet = 0, drain = 0, corner = 0,
  } = values;
  const width = round ? values.diameter : values.width;
  const length = round ? values.diameter : values.length;
  const bodyTop = height - rim;
  const baseTop = feet + base;
  const bottomHalf = Math.min(width, length) / 2 - taper;
  if (height - baseTop < 0.5 || (ceramic && bodyTop - feet < 0.5)) {
    throw new Error('Increase the height or reduce the base thickness, rim depth, or foot height.');
  }
  if (bottomHalf - wall < 1) throw new Error('Increase the footprint or reduce wall thickness or flare.');
  if (drain / 2 + 0.5 >= Math.min(bottomHalf * (feet ? 0.67 : 1), bottomHalf - wall)) {
    throw new Error('Reduce the drain hole diameter or increase the size of the base.');
  }

  function profile(z, inset = 0, extension = 0) {
    const t = Math.min(1, (z - feet) / (bodyTop - feet));
    const offset = -taper * (1 - t - curve / 100 * t * (1 - t)) - inset + extension;
    const a = width / 2 + offset;
    const b = length / 2 + offset;
    const radius = Math.max(0, Math.min(corner - inset + extension, a - 0.01, b - 0.01));
    return ring(round, a, b, radius, z);
  }

  const { data, triangle, quad } = meshBuilder();
  function bandFace(inner, outer, i, upwards) {
    const next = (i + 1) % segmentCount;
    if (upwards) quad(inner[i], outer[i], outer[next], inner[next]);
    else quad(inner[next], outer[next], outer[i], inner[i]);
  }

  function wallFace(lower, upper, i, outside) {
    const next = (i + 1) % segmentCount;
    if (outside) quad(lower[i], lower[next], upper[next], upper[i]);
    else quad(lower[next], lower[i], upper[i], upper[next]);
  }

  function wallStrip(lower, upper, outside) {
    for (let i = 0; i < segmentCount; i++) wallFace(lower, upper, i, outside);
  }

  function plate(outer, z, hole, upwards) {
    const center = [0, 0, Math.fround(z)];
    for (let i = 0; i < segmentCount; i++) {
      const next = (i + 1) % segmentCount;
      if (hole) bandFace(hole, outer, i, upwards);
      else if (upwards) triangle(center, outer[i], outer[next]);
      else triangle(center, outer[next], outer[i]);
    }
  }

  const outerBottom = profile(feet);
  const innerBottom = profile(baseTop, wall);
  const drainTop = drain ? ring(true, drain / 2, drain / 2, 0, baseTop) : null;
  const drainBottom = drain ? ring(true, drain / 2, drain / 2, 0, feet) : null;
  plate(innerBottom, baseTop, drainTop, true);
  if (drain) wallStrip(drainBottom, drainTop, false);

  if (feet) {
    const scaled = (scale, z) => outerBottom.map(([x, y]) => [Math.fround(x * scale), Math.fround(y * scale), Math.fround(z)]);
    const inner = scaled(0.67, feet);
    const outer = scaled(0.92, feet);
    const footInner = scaled(0.67, 0);
    const footOuter = scaled(0.92, 0);
    const hasFoot = index => index % 24 >= 7 && index % 24 < 17;
    plate(inner, feet, drainBottom, false);
    for (let i = 0; i < segmentCount; i++) {
      bandFace(outer, outerBottom, i, false);
      if (!hasFoot(i)) {
        bandFace(inner, outer, i, false);
        continue;
      }
      bandFace(footInner, footOuter, i, false);
      wallFace(footInner, inner, i, false);
      wallFace(footOuter, outer, i, true);
      const next = (i + 1) % segmentCount;
      const previous = (i + segmentCount - 1) % segmentCount;
      if (!hasFoot(previous)) quad(footInner[i], footOuter[i], outer[i], inner[i]);
      if (!hasFoot(next)) quad(footOuter[next], footInner[next], inner[next], outer[next]);
    }
  } else {
    plate(outerBottom, 0, drainBottom, false);
  }

  const sections = ceramic
    ? [...Array.from({ length: 13 }, (_, index) => [feet + (bodyTop - feet) * index / 12, 0]),
        [bodyTop + rim * 0.3, lip * 0.7], [bodyTop + rim * 0.6, lip],
        [bodyTop + rim * 0.8, lip * 0.93], [height, lip * 0.65]]
    : [[0, 0], [height, 0]];
  let outside = outerBottom;
  let inside = innerBottom;
  for (const [z, extension] of sections.slice(1)) {
    const outerNext = profile(z, 0, extension);
    wallStrip(outside, outerNext, true);
    outside = outerNext;
    if (z <= baseTop) continue;
    const innerNext = profile(z, wall);
    wallStrip(inside, innerNext, false);
    inside = innerNext;
  }

  for (let i = 0; i < segmentCount; i++) bandFace(inside, outside, i, true);

  return { vertices: new Float32Array(data), bounds: [width + 2 * lip, length + 2 * lip, height] };
}
