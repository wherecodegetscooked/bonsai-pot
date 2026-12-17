import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, potMesh, binaryStl } from '../public/pot.mjs';
import { airPot, flatDefaults } from '../public/flat-print.mjs';
import { flatLayout, planPlates } from '../public/flat-layout.mjs';
import { matchPot, matchTray, rimClearance } from '../public/matching.mjs';
import { solidDefaults } from '../public/solid.mjs';

const config = { ...defaults, shape: 'rectangle', flatPrint: true };
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' differs from ' + b);

// Check the actual binary STL after all rotations and float32 rounding.
function checkPrint(model) {
  const file = new DataView(binaryStl(model.vertices));
  const count = file.getUint32(80, true);
  assert.equal(file.byteLength, 84 + count * 50);
  const edges = new Map();
  let volume = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < count; i++) {
    const read = j => file.getFloat32(84 + 50 * i + 4 * j, true);
    const [normal, a, b, c] = [0, 3, 6, 9].map(j => [read(j), read(j + 1), read(j + 2)]);
    const u = b.map((x, j) => x - a[j]), v = c.map((x, j) => x - a[j]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = p => cross.reduce((sum, x, j) => sum + x * p[j], 0);
    assert.ok(dot(normal) > 0);
    volume += dot(a) / 6;
    low = Math.min(low, a[2], b[2], c[2]);
    high = Math.max(high, a[2], b[2], c[2]);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const key = p + '/' + q;
      assert.ok(!edges.has(key), 'Repeated directed edge ' + key);
      edges.set(key, q + '/' + p);
    }
  }
  for (const reverse of edges.values()) assert.ok(edges.has(reverse), 'Open edge ' + reverse);
  assert.equal(low, 0);
  near(high, model.bounds[2]);
  assert.ok(volume > 0);
  return volume;
}

// Heights where a vertical ray intersects a horizontal face.
function levels({ vertices: v }, x, y) {
  const result = new Set();
  for (let i = 0; i < v.length; i += 18) {
    if (Math.abs(v[i + 5]) !== 1) continue;
    const inside = [0, 6, 12].every(j => {
      const a = i + j, b = i + (j + 6) % 18;
      return v[i + 5] * ((v[b] - v[a]) * (y - v[a + 1]) - (v[b + 1] - v[a + 1]) * (x - v[a])) >= 0;
    });
    if (inside) result.add(v[i + 2]);
  }
  return [...result].sort((a, b) => a - b);
}

test('only an opted-in rectangular air pot takes the new path', () => {
  for (const state of [defaults, { ...config, ...flatDefaults }, { ...config, shape: 'round' }]) {
    assert.deepEqual(airPot(state), potMesh(state));
  }
  assert.deepEqual(airPot(config), airPot({ ...config, tolerance: 0.2 }));
  for (const tolerance of [-0.01, 1.01, NaN]) assert.throws(() => airPot({ ...config, tolerance }), /Tolerance/);
  assert.throws(() => airPot({ ...config, height: 15, rim: 8 }), /openings/);
});

test('six closed print-ready STLs and one separated layout preserve volume', () => {
  for (const state of [config,
    { ...config, width: 67.37, length: 94.4, wall: 3.7, rim: 8.3, base: 0.8, lip: 0, pattern: 'waves' },
    { ...config, width: 35, length: 35, height: 15, wall: 0.8, cell: 2, bar: 0.8, base: 1, tolerance: 1 },
  ]) {
    const { parts } = airPot(state);
    assert.equal(new Set(parts.map(p => p.id)).size, 6);
    const volume = parts.reduce((sum, part) => sum + checkPrint(part), 0);
    near(checkPrint(flatLayout(parts)) / volume, 1);
  }
});

test('all four joints have per-side clearance, a solid seat and open centres', () => {
  for (const tolerance of [0, 0.2, 0.55, 1]) {
    const { parts, depth } = airPot({ ...config, tolerance });
    const [base, , , , , frame] = parts;
    assert.deepEqual(levels(frame, 0, 0), []);
    assert.deepEqual(levels(base, 3, 3), []); // inside a drain for even and odd row counts
    for (const part of [base, frame]) {
      const top = part.bounds[2];
      for (const sign of [-1, 1]) {
        for (const axis of [0, 1]) {
          const side = (axis ? config.length : config.width) / 2;
          for (const [edge, outward] of [[side + tolerance, 1], [side - config.wall - tolerance, -1]]) {
            for (const step of [-0.01, 0.01]) {
              const point = [0.37, 0.37];
              point[axis] = sign * (edge + outward * step);
              const hits = levels(part, ...point);
              assert.equal(hits.length, 2);
              near(hits[0], 0);
              near(hits[1], step < 0 ? top - depth : top);
            }
          }
        }
      }
    }
  }
});

test('drain and wall openings follow the requested cell and bar sizes', () => {
  // An odd number of cells places the middle opening at the origin.
  for (const cell of [5, 9]) {
    const bar = 2;
    const span = 9 * (cell + bar) + 8;
    const state = { ...config, width: span, length: span, height: span + 3.6, cell, bar };
    const { parts } = airPot(state);
    for (const part of parts.slice(0, 5)) {
      for (const [x, hits] of [[cell / 2 - 0.01, 0], [cell / 2 + 0.01, 2],
        [cell / 2 + bar - 0.01, 2], [cell / 2 + bar + 0.01, 0]]) {
        assert.equal(levels(part, x, 0).length, hits, part.id);
        assert.equal(levels(part, 0, x).length, hits, part.id);
      }
    }
  }
});

test('long walls take both corners, including when length exceeds width', () => {
  for (const [width, length] of [[181, 100], [78, 150], [85, 85]]) {
    const wall = 3.25;
    const model = airPot({ ...config, width, length, wall });
    const [base, a, b, c, d, frame] = model.parts;
    assert.deepEqual(a.bounds, b.bounds);
    assert.deepEqual(c.bounds, d.bounds);
    near(a.bounds[0], Math.max(width, length));
    near(c.bounds[0] + 2 * wall, Math.min(width, length));
    near(a.bounds[2], wall);
    near(c.bounds[2], wall);
    near(base.bounds[2] + a.bounds[1] + frame.bounds[2] - 2 * model.depth, config.height);
    // Probe the assembled wall ends just inside each corner.
    const walls = { vertices: model.vertices.subarray(base.vertices.length, -frame.vertices.length) };
    for (const x of [width / 2 - wall / 2, width / 2 - wall - 0.01]) {
      for (const y of [length / 2 - wall / 2, length / 2 - wall - 0.01]) {
        const hits = levels(walls, x, y);
        assert.equal(hits.length, x < width / 2 - wall && y < length / 2 - wall ? 0 : 2);
      }
    }
  }
});

test('bed plans rotate parts, keep them apart and flag unprintable sizes', () => {
  const { parts } = airPot(config);
  for (const bed of [[256, 256, 10], [120, 170, 10], [500, 500, 10]]) {
    const { plates, oversized } = planPlates(parts, bed);
    assert.equal(oversized.length, 0);
    assert.deepEqual(new Set(plates.flat().map(p => p.part)), new Set(parts));
    assert.equal(plates.flat().length, 6);
    assert.equal(plates.length === 1, bed[0] === 500);
    for (const plate of plates) {
      const print = flatLayout(parts, plate);
      assert.ok(print.bounds.every((size, i) => size <= bed[i]));
      checkPrint(print);
      for (const a of plate) for (const b of plate) {
        if (a === b) continue;
        assert.ok(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.l < b.y || b.y + b.l < a.y);
      }
    }
  }
  assert.equal(planPlates(parts, [155, 155, 10]).oversized.length, 4);
  assert.equal(planPlates(parts, [250, 250, 3]).oversized.length, 2);
});

test('tray matching accounts for the minimum outer rail and engraving', () => {
  const pot = { ...config, lip: 0, pattern: 'diamonds', depth: 1, tolerance: 0.4 };
  const tray = matchTray(pot, solidDefaults.tray, 2);
  near(rimClearance(pot, tray), 2);
  near(airPot(pot).bounds[0] + 2 * (tray.wall + 2), tray.width);
  assert.deepEqual(matchPot(tray, pot, 2), pot);
});

test('slicer mesh is opt-in and ignores hidden grid settings only in rectangular Flat Print', () => {
  assert.equal(flatDefaults.slicerMesh, false);
  for (const state of [defaults, { ...config, flatPrint: false }, { ...config, shape: 'round' }]) {
    assert.deepEqual(airPot({ ...state, slicerMesh: true }), potMesh(state));
  }
  const solid = airPot({ ...config, slicerMesh: true });
  assert.deepEqual(airPot({ ...config, slicerMesh: true, cell: NaN, bar: null }), solid);
  assert.deepEqual(airPot(config), airPot({ ...config, slicerMesh: false }));
  assert.throws(() => airPot({ ...config, slicerMesh: true, height: 15, rim: 8 }), /modifier/);
});

test('five solid sheets and their modifiers preserve the frame, seats and corner clearances', () => {
  for (const state of [config,
    { ...config, width: 75.3, length: 125, tolerance: 0.65, wall: 3.4, base: 1.6, rim: 9, lip: 0, pattern: 'waves' },
    { ...config, width: 35, length: 35, height: 15, cell: 2, wall: 0.8, bar: 0.8, base: 1 },
  ]) {
    const original = airPot(state);
    const solid = airPot({ ...state, slicerMesh: true });
    assert.deepEqual(solid.bounds, original.bounds);
    assert.equal(solid.depth, original.depth);
    assert.deepEqual(solid.parts.at(-1), original.parts.at(-1));
    assert.equal(solid.parts.filter(p => p.modifier).length, 5);
    for (const [i, part] of solid.parts.entries()) {
      const old = original.parts[i];
      assert.deepEqual(part.bounds, old.bounds);
      assert.equal(old.modifier, undefined);
      if (part.id === 'frame') continue;
      const volume = checkPrint(part);
      const field = part.modifier;
      const [w, l, z] = field.bounds;
      near(checkPrint(field) / (w * l * z), 1);
      near(z, i === 0 ? state.base : state.wall);
      for (const x of [0, -w / 2, w / 2]) for (const y of [0, -l / 2, l / 2]) {
        const hits = levels(part, x, y);
        assert.equal(hits.length, 2);
        near(hits[0], 0);
        near(hits[1], z);
      }
      if (i === 0) {
        const inset = state.wall + (state.tolerance ?? 0.2) + 1.2 + 0.8;
        near(w, state.width - 2 * inset);
        near(l, state.length - 2 * inset);
        for (const side of [-1, 1]) {
          for (const d of [-state.wall - 0.8, -state.wall / 2, 0.8]) {
            const x = side * (state.width / 2 + d), y = side * (state.length / 2 + d);
            assert.deepEqual(levels(part, x, 0), levels(old, x, 0));
            assert.deepEqual(levels(part, 0, y), levels(old, 0, y));
          }
        }
      } else {
        near(volume / (part.bounds[0] * part.bounds[1] * z), 1);
        assert.ok((part.bounds[1] - l) / 2 > solid.depth);
        assert.ok((part.bounds[0] - w) / 2 > (i <= 2 ? state.wall : 0));
      }
    }
  }
});

test('plate modifiers follow rotated panel centres and never include the frame', () => {
  const { parts } = airPot({ ...config, slicerMesh: true, base: 1.6 });
  const fields = parts.filter(p => p.modifier).map(p => p.modifier);
  const volume = fields.reduce((sum, f) => sum + checkPrint(f), 0);
  near(checkPrint(flatLayout(parts).modifier) / volume, 1);
  for (const bed of [[256, 256, 10], [120, 170, 10]]) {
    const { plates } = planPlates(parts, bed);
    let sum = 0;
    for (const plate of plates) {
      const { bounds, modifier } = flatLayout(parts, plate);
      if (plate.every(p => !p.part.modifier)) {
        assert.equal(modifier, undefined);
        continue;
      }
      sum += checkPrint(modifier);
      for (const { part, x, y, w, l, turn } of plate) {
        const cx = x + (w - bounds[0]) / 2, cy = y + (l - bounds[1]) / 2;
        if (!part.modifier) {
          assert.deepEqual(levels(modifier, cx, cy), []);
          continue;
        }
        const [a, b, z] = part.modifier.bounds;
        const [dx, dy] = turn ? [b / 2, a / 2] : [a / 2, b / 2];
        near(levels(modifier, cx + dx - 0.01, cy + dy - 0.01)[1], z);
        assert.deepEqual(levels(modifier, cx - dx - 0.01, cy), []);
        assert.deepEqual(levels(modifier, cx, cy - dy - 0.01), []);
      }
    }
    near(sum / volume, 1);
  }
});
