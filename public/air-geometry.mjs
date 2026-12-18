import { triangulatePlate } from './plate.mjs';

// Emit the boundary only, directly into interleaved WebGL/STL storage.
// Alternating layers contain many crossings. Avoid millions of boxed numbers.
export function surface() {
  let data = new Float32Array(18 * 4096),
    used = 0;
  function triangle(a, b, c) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const i = c[0] - a[0],
      j = c[1] - a[1],
      k = c[2] - a[2];
    const x = v * k - w * j,
      y = w * i - u * k,
      z = u * j - v * i;
    const length = Math.sqrt(x * x + y * y + z * z);
    if (!length) throw Error('Degenerate air pot face.');
    if (used === data.length) {
      const grown = new Float32Array(used * 2);
      grown.set(data);
      data = grown;
    }
    for (const p of [a, b, c]) {
      data[used++] = p[0];
      data[used++] = p[1];
      data[used++] = p[2];
      data[used++] = x / length;
      data[used++] = y / length;
      data[used++] = z / length;
    }
  }
  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(a, c, d);
  }
  function sides(loop, low, high, inside = false) {
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length];
      const a = inside ? q : p,
        b = inside ? p : q;
      quad([...a, low], [...b, low], [...b, high], [...a, high]);
    });
  }
  function cap(loop, holes, z, up) {
    triangulatePlate(loop, holes, z, up, triangle);
  }
  return { quad, triangle, sides, cap, finish: () => data.subarray(0, used) };
}

export function box(x, y, w, h) {
  return [
    [x - w / 2, y - h / 2],
    [x + w / 2, y - h / 2],
    [x + w / 2, y + h / 2],
    [x - w / 2, y + h / 2],
  ];
}

// 2 adjacent 0.42 mm tracks at 0.20 mm layer height (rounded bead edges).
export const bar = 0.8;

export function bays(start, end, limit, rib) {
  const count = Math.ceil((end - start + rib) / (limit + rib));
  const pitch = (end - start + rib) / count;
  return Array.from({ length: count }, (_, i) => [start + i * pitch, start + (i + 1) * pitch - rib]);
}

function cuts([a, b], cell) {
  const count = Math.floor((b - a + bar + 1e-8) / (cell + bar));
  if (count < 2) return;
  const left = (a + b - count * (cell + bar) + bar) / 2;
  return Array.from({ length: 2 * count }, (_, i) => left + Math.floor(i / 2) * (cell + bar) + (i % 2) * cell);
}

// The outermost cells abut a solid member. Inside, a crossing has no
// internal cap. Only exposed ledges get faces at a change of direction.
function weave({ quad, sides }, x, y, heights, thickness) {
  const nx = x.length - 1,
    ny = y.length - 1;
  const loop = [
    ...x.slice(0, -1).map((u) => [u, y[0]]),
    ...y.slice(0, -1).map((v) => [x[nx], v]),
    ...x
      .slice(1)
      .reverse()
      .map((u) => [u, y[ny]]),
    ...y
      .slice(1)
      .reverse()
      .map((v) => [x[0], v]),
  ];
  const top = heights.at(-1);
  sides(loop, top, thickness, true);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const ring = (z) => [
        [x[i], y[j], z],
        [x[i + 1], y[j], z],
        [x[i + 1], y[j + 1], z],
        [x[i], y[j + 1], z],
      ];
      let lower = ring(0);
      for (let k = 0; k < 4; k++) {
        const upper = ring(heights[k]);
        const full = k % 2 ? i % 2 : j % 2;
        const cross = k % 2 ? j % 2 : i % 2;
        if (full && (!k || !cross)) quad(lower[3], lower[2], lower[1], lower[0]);
        if (full && (k === 3 || !cross)) quad(...upper);
        // Along each void edge, its neighbour is either a strip or the frame.
        if (!full)
          for (const n of k % 2 ? [1, 3] : [0, 2]) {
            const m = (n + 1) % 4;
            quad(lower[m], lower[n], upper[n], upper[m]);
          }
        if (!full && k % 2 === 0 && i === 0) quad(lower[0], lower[3], upper[3], upper[0]);
        if (!full && k % 2 === 0 && i === nx - 1) quad(lower[2], lower[1], upper[1], upper[2]);
        if (!full && k % 2 === 1 && j === 0) quad(lower[1], lower[0], upper[0], upper[1]);
        if (!full && k % 2 === 1 && j === ny - 1) quad(lower[3], lower[2], upper[2], upper[3]);
        lower = upper;
      }
    }
  return loop;
}

export function panel(outline, holes, thickness, { cell, air, fields = [], feet = [], layers = [] } = {}) {
  const s = surface();
  let count = 0;
  const heights = layers.map((n) => (count += n) / 5);
  if (fields.length && (layers.length !== 4 || heights.at(-1) >= thickness)) {
    throw Error('Expected four grid courses below the solid frame.');
  }
  const bottom = [...holes],
    top = [...holes, ...feet],
    windows = [];
  for (const [u, v] of fields) {
    const x = cuts(u, cell),
      y = cuts(v, cell);
    if (!x || !y) continue;
    const loop = weave(s, x, y, heights, thickness);
    bottom.push(loop);
    top.push(loop);
    windows.push({ x, y });
  }
  s.cap(outline, bottom, 0, false);
  s.cap(outline, top, thickness, true);
  s.sides(outline, 0, thickness);
  for (const hole of holes) s.sides(hole, 0, thickness, true);
  for (const foot of feet) {
    s.sides(foot, thickness, thickness + air);
    s.cap(foot, [], thickness + air, true);
  }
  return { vertices: s.finish(), windows };
}
