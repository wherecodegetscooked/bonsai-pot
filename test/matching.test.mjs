import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, potMesh, binaryStl } from '../public/pot.mjs';
import { solidDefaults, solidMesh } from '../public/solid.mjs';
import { drainageScreen, screenDefaults } from '../public/drainage.mjs';
import { matchPot, matchTray, rimClearance } from '../public/matching.mjs';
import { styles, presetConfig } from '../public/presets.mjs';

const { tray, ceramic } = solidDefaults;
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' differs from ' + b);

test('round match includes both rim and wall, without editing either input', () => {
  const pot = Object.freeze({ ...defaults, diameter: 162.27, lip: 4.1 });
  const start = Object.freeze({ ...tray, wall: 3.75, height: 20 });
  const result = matchTray(pot, start, 5);
  assert.equal(result.diameter, 187.97);
  assert.equal(result.shape, 'round');
  assert.equal(result.height, 20);
  near(rimClearance(pot, result), 5);
  assert.deepEqual(matchPot(result, pot, 5), pot);
});

test('each pot shape can round-trip through a tray with custom dimensions', () => {
  for (const start of [defaults, ceramic]) {
    for (const shape of ['round', 'rectangle']) {
      const pot = { ...start, shape, width: 183.49, length: 108.36, diameter: 152.75 };
      for (const gap of [0, 3, 7.25, 70]) {
        const result = matchTray(pot, tray, gap);
        near(rimClearance(pot, result), gap);
        assert.deepEqual(matchPot(result, pot, gap), pot);
        solidMesh('tray', result);
      }
    }
  }
});

test('a square pot fits the curved corners of a tray, including in the exported mesh', () => {
  const rounded = { ...tray, corner: 40, wall: 3 };
  const pot = matchPot(rounded, defaults, 3);
  const gap = rimClearance(pot, rounded);
  assert.ok(gap >= 3 && gap < 3.01);
  const vertices = new DataView(binaryStl(potMesh(pot).vertices));
  const triangles = vertices.getUint32(80, true);
  assert.equal(vertices.byteLength, 84 + 50 * triangles);
  let closest = Infinity;
  for (let i = 0; i < triangles; i++) {
    for (let j = 0; j < 3; j++) {
      const offset = 84 + i * 50 + 12 + j * 12;
      const x = Math.abs(vertices.getFloat32(offset, true));
      const y = Math.abs(vertices.getFloat32(offset + 4, true));
      const dx = Math.max(0, x - (rounded.width / 2 - rounded.corner));
      const dy = Math.max(0, y - (rounded.length / 2 - rounded.corner));
      closest = Math.min(closest, rounded.corner - rounded.wall - Math.hypot(dx, dy));
    }
  }
  near(closest, gap);
});

test('changing the matched tray can increase the gap or cause overhang', () => {
  const result = matchTray(ceramic, tray, 3);
  result.width += 40;
  result.length += 40;
  near(rimClearance(ceramic, result), 23);
  result.width = ceramic.width;
  assert.ok(rimClearance(ceramic, result) < 0);
  assert.equal(rimClearance(defaults, result), null);
});

test('design limits support the largest pot and reject impossible matches', () => {
  const big = matchTray({ ...defaults, diameter: 350, lip: 12 }, { ...tray, wall: 8 }, 3);
  assert.equal(big.diameter, 396);
  solidMesh('tray', big);
  const pot = matchPot({ ...tray, width: 450, length: 420 }, ceramic, 3);
  assert.equal(pot.width, 350);
  assert.equal(pot.length, 350);
  assert.throws(() => matchPot({ ...tray, width: 35 }, defaults, 3), /Too little room/);
  assert.throws(() => matchTray(defaults, tray, 180), /exceed 450 mm/);
});

test('built-in styles preserve the footprint and generate printable geometry', () => {
  const designs = {
    'air-pruning': [defaults, potMesh],
    ceramic: [ceramic, config => solidMesh('ceramic', config)],
    tray: [tray, config => solidMesh('tray', config)],
    drainage: [screenDefaults, drainageScreen],
  };
  for (const [id, [initial, build]] of Object.entries(designs)) {
    for (const key of Object.keys(styles[id])) {
      const styled = presetConfig(id, 'style:' + key, initial, initial);
      for (const dimension of ['shape', 'width', 'length', 'diameter']) {
        assert.equal(styled[dimension], initial[dimension]);
      }
      assert.ok(build(styled).vertices.length > 0);
    }
  }
  const straight = presetConfig('ceramic', 'style:Straight walls', ceramic, ceramic);
  assert.deepEqual([straight.taper, straight.curve, straight.lip], [0, 0, 0]);
});
