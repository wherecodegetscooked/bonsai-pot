import earcut from './vendor/earcut.mjs';

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

// Earcut can omit collinear vertices on a straight boundary. Reinsert them
// so the plate and adjacent wall surfaces share exactly the same STL edges.
function bound(points, axis, value, upper = false) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const coordinate = points[middle][axis];
    if (coordinate < value || (upper && coordinate === value)) low = middle + 1;
    else high = middle;
  }
  return low;
}

function splitEdge(a, b, pointsByAxis) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const onEdge = [];
  const collinearTolerance = Math.min(1e-8, Math.sqrt(lengthSquared) * 1e-7);
  // Search the smaller coordinate range. Dense perforation plates contain
  // thousands of vertices, most of which cannot lie on a given edge.
  const ranges = pointsByAxis.map((points, axis) => [
    bound(points, axis, Math.min(a[axis], b[axis])),
    bound(points, axis, Math.max(a[axis], b[axis]), true),
  ]);
  const axis = ranges[0][1] - ranges[0][0] <= ranges[1][1] - ranges[1][0] ? 0 : 1;
  const [start, end] = ranges[axis];
  for (let i = start; i < end; i++) {
    const p = pointsByAxis[axis][i];
    if (p === a || p === b) continue;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared;
    if (t <= 0 || t >= 1) continue;
    if (Math.abs(cross(a, b, p)) > collinearTolerance) continue;
    onEdge.push({ t, p });
  }
  onEdge.sort((a, b) => a.t - b.t);
  return onEdge.map(({ p }) => p);
}

export function triangulatePlate(outline, cutouts, z, upwards, triangle) {
  const loops = [outline, ...cutouts];
  const offsets = [];
  const points = [];
  for (const loop of loops) {
    if (points.length) offsets.push(points.length);
    for (const [x, y] of loop) points.push([Math.fround(x), Math.fround(y), Math.fround(z)]);
  }
  const indices = earcut(points.flatMap(([x, y]) => [x, y]), offsets);
  const pointsByAxis = [0, 1].map(axis => [...points].sort((a, b) => a[axis] - b[axis]));
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3).map(index => points[index]);
    const area = cross(a, b, c);
    if (area === 0) continue;
    const faces = [...splitEdge(a, b, pointsByAxis), b, ...splitEdge(b, c, pointsByAxis), c, ...splitEdge(c, a, pointsByAxis)];
    const forward = (area > 0) === upwards;
    if (faces.length === 2) {
      if (forward) triangle(a, b, c);
      else triangle(a, c, b);
      continue;
    }
    const center = [Math.fround((a[0] + b[0] + c[0]) / 3), Math.fround((a[1] + b[1] + c[1]) / 3), a[2]];
    const boundary = [a, ...faces];
    boundary.forEach((p, j) => {
      const next = boundary[(j + 1) % boundary.length];
      if (forward) triangle(center, p, next);
      else triangle(center, next, p);
    });
  }
}

export function fitsInside(outline, point, clearance) {
  return outline.every((a, i) => {
    const b = outline[(i + 1) % outline.length];
    return cross(a, b, point) >= clearance * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
}
