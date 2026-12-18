import { settings } from './pot.mjs';
import { automatic, airSettings, projection } from './air.mjs';
import { rimProjection as legacyProjection } from './flat-print.mjs';
import { solidSettings } from './solid.mjs';

const rimProjection = c => automatic(c) ? projection(c.shape) : legacyProjection(c);
const mm = value => Math.round(value * 100) / 100;

function footprint(config, offset) {
  const round = config.shape === 'round';
  const width = (round ? config.diameter : config.width) + 2 * offset;
  const length = (round ? config.diameter : config.length) + 2 * offset;
  // Air-pruning rims have sharp corners. Solid parts use the same radius
  // clamp as solidMesh's profile, including the outer lip or inner wall.
  const radius = round || config.corner === undefined ? 0 : Math.max(0, Math.min(
    config.corner + offset, Math.min(width, length) / 2 - 0.01,
  ));
  return { width, length, radius };
}

export function rimClearance(pot, tray) {
  if (pot.shape !== tray.shape) return null;
  const outer = footprint(pot, rimProjection(pot));
  const inner = footprint(tray, -tray.wall);
  const x = (inner.width - outer.width) / 2;
  const y = (inner.length - outer.length) / 2;
  const r = inner.radius - outer.radius;
  // Minimum separation of the two outlines along any outward normal.
  // When both edge gaps are smaller than the radius difference, the
  // closest points lie on the corner arcs, not on a straight edge.
  return x < r && y < r ? r - Math.hypot(r - x, r - y) : Math.min(x, y);
}

function resized(target, shape, width, length) {
  return shape === 'round'
    ? { ...target, shape, diameter: mm(width) }
    : { ...target, shape, width: mm(width), length: mm(length) };
}

export function matchTray(pot, tray, gap) {
  const { width, length, radius } = footprint(pot, rimProjection(pot));
  const extra = 2 * (gap + tray.wall);
  const max = solidSettings.tray.width[2];
  if (mm(Math.max(width, length) + extra) > max) {
    throw new Error('The tray would exceed ' + max + ' mm. Reduce the gap or tray wall thickness.');
  }
  const result = resized(tray, pot.shape, width + extra, length + extra);
  if (pot.shape === 'rectangle') {
    result.corner = Math.min(solidSettings.tray.corner[2], mm(radius + gap + tray.wall));
  }
  return result;
}

export function matchPot(tray, pot, gap) {
  const inner = footprint(tray, -tray.wall);
  const [, min, max] = automatic(pot) ? airSettings[tray.shape==='round' ? 'diameter' : 'width'] : settings.width;
  const lip = rimProjection({ ...pot, shape: tray.shape });
  const available = Math.min(inner.width, inner.length) - 2 * (gap + lip);
  // Search in 0.01 mm increments for the smallest additional inset
  // that keeps even square rim corners clear of a rounded tray.
  let low = 0;
  let high = Math.floor((available - min) * 100 + 1e-7);
  let result;
  while (low <= high) {
    const step = Math.floor((low + high) / 2);
    const inset = 2 * (gap + lip) + step / 100;
    const candidate = resized(pot, tray.shape,
      Math.min(max, inner.width - inset), Math.min(max, inner.length - inset));
    if (rimClearance(candidate, tray) >= gap - 1e-7) {
      result = candidate;
      high = step - 1;
    } else {
      low = step + 1;
    }
  }
  if (!result) throw new Error('Too little room for a ' + min + ' mm pot. Reduce the gap or rim width, or enlarge the tray.');
  return result;
}
