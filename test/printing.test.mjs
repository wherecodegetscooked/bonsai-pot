import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, potMesh } from '../public/pot.mjs';
import { solidDefaults, solidMesh } from '../public/solid.mjs';
import { bedFit, soilLitres, zipFiles } from '../public/print.mjs';

test('print volume checks both flat orientations and the full part height', () => {
  const bed = [180, 250, 100];
  assert.equal(bedFit([180, 250, 100], bed), 'fits');
  assert.equal(bedFit([210, 150, 90], bed), 'fits turned 90°');
  assert.equal(bedFit([190, 190, 90], bed), 'too large for bed');
  assert.equal(bedFit([120, 120, 101], bed), 'too tall');
});

test('soil volume equals known cylinder, cuboid and frustum volumes', () => {
  const config = { ...defaults, height: 102, wall: 2, base: 2, diameter: 104 };
  assert.ok(Math.abs(soilLitres(config) - Math.PI / 4) < 1e-9);
  assert.equal(soilLitres({ ...config, shape: 'rectangle', width: 104, length: 154 }), 1.5);
  const tapered = { ...config, taper: 10, curve: 0, rim: 2 };
  const bottom = 40.2;
  const expected = Math.PI * (98 / 3 * (bottom ** 2 + bottom * 50 + 50 ** 2) + 2 * 50 ** 2);
  assert.ok(Math.abs(soilLitres(tapered) * 1e6 - expected) < 1e-6);
});

test('ZIP includes two files, valid directory offsets and standard CRC32', async () => {
  const data = new TextEncoder().encode('123456789').buffer;
  const zip = zipFiles([{ name: 'pot.stl', data }, { name: 'tray.stl', data }]);
  const bytes = new DataView(await zip.arrayBuffer());
  const end = bytes.byteLength - 22;
  assert.equal(bytes.getUint32(14, true), 0xcbf43926);
  assert.equal(bytes.getUint32(end, true), 0x06054b50);
  assert.equal(bytes.getUint16(end + 10, true), 2);
  let offset = bytes.getUint32(end + 16, true);
  for (const length of [7, 8]) {
    assert.equal(bytes.getUint32(offset, true), 0x02014b50);
    const local = bytes.getUint32(offset + 42, true);
    assert.equal(bytes.getUint32(local, true), 0x04034b50);
    assert.equal(bytes.getUint16(local + 26, true), length);
    offset += 46 + length;
  }
  assert.equal(offset, end);
});

function checkClosed(vertices) {
  const edges = new Set();
  for (let i = 0; i < vertices.length; i += 18) {
    const points = [];
    for (let j = i; j < i + 18; j += 6) {
      assert.ok(Number.isFinite(vertices[j + 3]));
      points.push(vertices.subarray(j, j + 3).join(','));
    }
    for (let j = 0; j < 3; j++) {
      const a = points[j], b = points[(j + 1) % 3];
      if (!edges.delete(b + '/' + a)) {
        assert.ok(!edges.has(a + '/' + b));
        edges.add(a + '/' + b);
      }
    }
  }
  assert.equal(edges.size, 0);
}

for (const shape of ['rectangle', 'round']) {
  for (const [type, pattern] of [['ceramic', 'waves'], ['tray', 'diamonds'], ['air-pruning', 'flutes']]) {
    test(shape + ' ' + type + ' engraving is closed, with unchanged print bounds', () => {
      const config = { ...(solidDefaults[type] || defaults), shape, spacing: 20 };
      const build = type === 'air-pruning' ? potMesh : config => solidMesh(type, config);
      const plain = build(config);
      const carved = build({ ...config, pattern });
      assert.deepEqual(carved.bounds, plain.bounds);
      assert.ok(carved.vertices.length > plain.vertices.length);
      checkClosed(carved.vertices);
      assert.throws(() => build({ ...config, pattern, depth: 3 }), /Cut depth/);
    });
  }
}
