import { meshBuilder } from './pot.mjs';
import { triangulatePlate } from './plate.mjs';

export const screenDefaults = {
  shape: 'round', diameter: 30, height: 0.6, holeDiameter: 2.5, holeSpacing: 3, borderWidth: 1,
};

export const screenSettings = {
  diameter: ['Diameter', 5, 250, 0.5],
  height: ['Thickness', 0.2, 12, 0.1],
  holeDiameter: ['Hole diameter', 0.5, 25, 0.1],
  holeSpacing: ['Hole spacing', 0.6, 35, 0.1],
  borderWidth: ['Border width', 0.2, 50, 0.1],
};

function circle(radius, segments, x = 0, y = 0) {
  return Array.from({ length: segments }, (_, index) => {
    const angle = index * 2 * Math.PI / segments;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

function side(a, b, p) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}

function clip(polygon, border) {
  for (let edge = 0; edge < border.length && polygon.length; edge++) {
    const a = border[edge];
    const b = border[(edge + 1) % border.length];
    polygon = polygon.flatMap((p, index) => {
      const q = polygon[(index + 1) % polygon.length];
      const pSide = side(a, b, p);
      const qSide = side(a, b, q);
      if ((pSide >= 0) === (qSide >= 0)) return pSide >= 0 ? [p] : [];
      const t = pSide / (pSide - qSide);
      const intersection = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      return pSide >= 0 ? [p, intersection] : [intersection];
    });
  }
  return polygon;
}

function clean(polygon) {
  const vertices = [];
  const same = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.00005;
  for (const p of polygon) {
    const point = p.map(Math.fround);
    if (!vertices.length || !same(vertices.at(-1), point)) vertices.push(point);
  }
  if (vertices.length > 1 && same(vertices[0], vertices.at(-1))) vertices.pop();
  return vertices;
}

function polygonArea(points) {
  return points.reduce((sum, p, index) => {
    const q = points[(index + 1) % points.length];
    return sum + p[0] * q[1] - p[1] * q[0];
  }, 0) / 2;
}

export function drainageScreen(config) {
  const values = {};
  for (const [key, [label, min, max]] of Object.entries(screenSettings)) {
    const value = config[key];
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new Error(label + ' must be between ' + min + ' and ' + max + ' mm.');
    }
    values[key] = Math.round(value * 100) / 100;
  }
  const { diameter, height, holeDiameter, holeSpacing, borderWidth } = values;
  if (holeSpacing <= holeDiameter) throw new Error('Hole spacing must be greater than the hole diameter.');
  const radius = diameter / 2;
  const holeRadius = holeDiameter / 2;
  const inner = radius - borderWidth;
  if (inner <= 0) throw new Error('Reduce the border width so there is room for drainage holes.');

  const segments = Math.max(96, 4 * Math.ceil(Math.PI / (4 * Math.acos(1 - 0.02 / radius))));
  const holeSegments = Math.max(24, 4 * Math.ceil(Math.PI / (4 * Math.acos(1 - 0.012 / holeRadius))));
  const outline = clean(circle(radius, segments));
  const border = circle(inner, segments);
  const inradius = inner * Math.cos(Math.PI / segments);
  const holes = [];
  const limit = Math.floor((inner + holeRadius) / holeSpacing);

  for (let row = -limit; row <= limit; row++) {
    const y = row * holeSpacing;
    for (let col = -limit; col <= limit; col++) {
      const x = col * holeSpacing;
      const distance = Math.hypot(x, y);
      if (distance >= inner + holeRadius) continue;
      const full = circle(holeRadius, holeSegments, x, y);
      const points = clean(distance + holeRadius <= inradius ? full : clip(full, border));
      if (points.length < 3 || polygonArea(points) < 0.02) continue;
      holes.push(points);
      if (holes.length * holeSegments > 36000) throw new Error('Increase the hole spacing or reduce the screen diameter to keep the mesh editable.');
    }
  }
  if (!holes.length) throw new Error('Reduce the border width or increase the screen diameter to fit a drainage hole.');

  const { data, triangle, quad } = meshBuilder();
  const atTop = ([x, y]) => [x, y, Math.fround(height)];
  triangulatePlate(outline, holes, 0, true, (a, b, c) => {
    triangle(c, b, a);
    triangle(atTop(a), atTop(b), atTop(c));
  });

  function perimeter(loop, outside) {
    loop.forEach(([x, y], index) => {
      const [nextX, nextY] = loop[(index + 1) % loop.length];
      const a = [x, y, 0];
      const b = [nextX, nextY, 0];
      if (outside) quad(a, b, atTop(b), atTop(a));
      else quad(b, a, atTop(a), atTop(b));
    });
  }
  perimeter(outline, true);
  for (const loop of holes) perimeter(loop, false);
  return { vertices: new Float32Array(data), bounds: [diameter, diameter, height] };
}
