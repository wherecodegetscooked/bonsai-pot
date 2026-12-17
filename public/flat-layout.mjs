import { bedFit } from './print.mjs';
import { combine } from './flat-print.mjs';

const gap = 5;

// Pack bounding boxes, leaving space between parts. Never count the opening
// of the frame as spare bed space. Try both bed orientations at each corner.
function addPart(plate, part, [width, length]) {
  const [w, l] = part.bounds;
  const xs = [0, ...plate.map(p => p.x + p.w + gap)].sort((a, b) => a - b);
  const ys = [0, ...plate.map(p => p.y + p.l + gap)].sort((a, b) => a - b);
  for (const y of ys) {
    for (const x of xs) {
      for (const turn of [false, true]) {
        const [dx, dy] = turn ? [l, w] : [w, l];
        if (x + dx > width + 1e-6 || y + dy > length + 1e-6) continue;
        if (plate.some(p => x < p.x + p.w + gap && p.x < x + dx + gap &&
                            y < p.y + p.l + gap && p.y < y + dy + gap)) continue;
        plate.push({ part, x, y, w: dx, l: dy, turn });
        return true;
      }
    }
  }
  return false;
}

export function planPlates(parts, bed) {
  const plates = [], oversized = [];
  if (bed) {
    const area = p => p.bounds[0] * p.bounds[1];
    for (const part of [...parts].sort((a, b) => area(b) - area(a))) {
      if (bedFit(part.bounds, bed).startsWith('too')) {
        oversized.push(part);
      } else if (!plates.some(plate => addPart(plate, part, bed))) {
        const plate = [];
        addPart(plate, part, bed);
        plates.push(plate);
      }
    }
  }
  return { plates, oversized };
}

export function fitSummary({ plates, oversized }) {
  if (oversized.length) return oversized.length + ' of 6 parts too large';
  return '6 parts · ' + plates.length + (plates.length === 1 ? ' plate' : ' plates');
}

// The unconstrained layout groups identical panels and keeps all six shells
// separate even if some cannot be printed on the selected bed.
export function flatLayout(parts, plate) {
  if (!plate) {
    const [base, long1, long2, short1, short2, frame] = parts;
    const turn = frame.bounds[1] > frame.bounds[0];
    const width = base.bounds[turn ? 1 : 0] + gap + frame.bounds[turn ? 1 : 0];
    const length = frame.bounds[turn ? 0 : 1];
    const rise = long1.bounds[1];
    plate = [base, frame, long1, long2, short1, short2].map((part, i) => {
      const rotated = i < 2 && turn;
      const w = part.bounds[rotated ? 1 : 0], l = part.bounds[rotated ? 0 : 1];
      const row = Math.floor(i / 2);
      const inset = row === 0 ? 0 : (width - 2 * w - gap) / 2;
      const x = i % 2 ? width - inset - w : inset;
      const y = row === 0 ? 0 : length + gap + (row - 1) * (rise + gap);
      return { part, x, y, w, l, turn: rotated };
    });
  }
  const width = Math.max(...plate.map(p => p.x + p.w));
  const length = Math.max(...plate.map(p => p.y + p.l));
  const height = Math.max(...plate.map(p => p.part.bounds[2]));
  const placements = plate.map(({ part, x, y, w, l, turn }) => ({
    part, axes: turn ? [-2, 1, 3] : [1, 2, 3],
    offset: [x + (w - width) / 2, y + (l - length) / 2, 0],
  }));
  const layout = combine(placements, [width, length, height]);
  // Keep the print's origin even when the frame has no modifier or when
  // only one panel on this plate has a mesh region.
  const fields = placements.filter(p => p.part.modifier)
    .map(p => ({ ...p, part: p.part.modifier }));
  if (fields.length) {
    const spans = [0, 1].map(i => {
      const ends = fields.flatMap(({ part, axes, offset }) => {
        const half = part.bounds[Math.abs(axes[i]) - 1] / 2;
        return [offset[i] - half, offset[i] + half];
      });
      return Math.max(...ends) - Math.min(...ends);
    });
    layout.modifier = combine(fields, [...spans, Math.max(...fields.map(p => p.part.bounds[2]))]);
  }
  return layout;
}
