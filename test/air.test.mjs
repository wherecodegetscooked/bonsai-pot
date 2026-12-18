import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { buildAir, specification, opening } from '../public/air.mjs';
import { airPlan, preferences } from '../public/air-profile.mjs';
import { airProject } from '../public/bambu.mjs';
import { matchPot, matchTray, rimClearance } from '../public/matching.mjs';
import { solidDefaults } from '../public/solid.mjs';

const design = { shape: 'rectangle', width: 85, length: 70, diameter: 85, height: 50, substrate: 'medium' };
const near = (n, target) => assert.ok(Math.abs(n - target) < 0.0001, n + ' vs ' + target);

// Every edge must have two oppositely wound incident triangles. In particular
// this catches missing hub faces and seams at the alternating bar ends.
function closed({ vertices: v, bounds }) {
  const ids = new Map(),
    edges = new Map();
  const min = [Infinity, Infinity, Infinity],
    max = min.map((x) => -x);
  function vertex(i) {
    const key = v[i] + '/' + v[i + 1] + '/' + v[i + 2];
    if (!ids.has(key)) ids.set(key, ids.size);
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], v[i + k]);
      max[k] = Math.max(max[k], v[i + k]);
    }
    return ids.get(key);
  }
  for (let i = 0; i < v.length; i += 18) {
    const tri = [vertex(i), vertex(i + 6), vertex(i + 12)];
    near(Math.hypot(v[i + 3], v[i + 4], v[i + 5]), 1);
    for (let j = 0; j < 3; j++) {
      const a = tri[j],
        b = tri[(j + 1) % 3];
      assert.notEqual(a, b);
      const key = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
      const sign = a < b ? 1 : -1;
      if (edges.has(key)) assert.equal(edges.get(key), -sign);
      edges.set(key, edges.has(key) ? 0 : sign);
    }
  }
  for (const value of edges.values()) assert.equal(value, 0);
  near(min[2], 0);
  bounds.forEach((n, k) => near(max[k] - min[k], n));
}

test('all substrate grades produce closed flat parts and an upright round shell', () => {
  for (const substrate of Object.keys(opening)) {
    const mesh = buildAir({ ...design, substrate });
    assert.equal(mesh.parts.length, 6);
    for (const part of mesh.parts) {
      if (!part.id.endsWith('-2')) closed(part);
      assert.equal(Boolean(part.windows.length), part.id !== 'frame');
      for (const { x, y } of part.windows)
        for (const cuts of [x, y]) {
          for (let i = 1; i < cuts.length; i++) near(cuts[i] - cuts[i - 1], i % 2 ? opening[substrate] : 0.8);
        }
    }
    const round = buildAir({ ...design, shape: 'round', substrate });
    closed(round);
    assert.ok(round.spec.radial.some((b) => b.wire));
    assert.ok(round.spec.levels.slice(1).every((z) => Math.abs(z * 5 - Math.round(z * 5)) < 1e-6));
  }
});

test('positive shoulder retention and clearance at tier changes, small and maximum sizes', () => {
  for (const width of [70, 115, 116, 175, 176, 238]) {
    for (const height of [46, 140]) {
      const s = specification({ ...design, width, height });
      // Relative dimensional difference of 0.2% over a centred panel.
      const error = width * 0.001;
      assert.ok(s.clearance - error > 0.1);
      assert.ok(1 - s.clearance - error > 0.39);
      assert.ok(1 - s.clearance + error < 1.2);
      near(s.shoulder - s.cap, 0.32);
      near(s.air - (s.tip - s.cap), 1);
      near(s.cap + s.rootDepth, [14, 14.6, 15.2][s.tier]);
      assert.ok(s.rise - 2 * (s.rootDepth + 0.6) >= 7);
    }
  }
  assert.throws(() => buildAir({ ...design, substrate: 'dust' }), /grade/);
  assert.throws(() => buildAir({ ...design, length: 239 }), /Length/);
});

test('lightweight grids keep four alternating courses, with more material in the floor', () => {
  for (const [tier, width] of [85, 160, 230].entries()) {
    const s = specification({ ...design, width });
    const rotated = specification({ ...design, width: design.length, length: width });
    assert.equal(s.tier, tier);
    for (const [layers, frame, target] of [
      [s.sideLayers, s.wall, [0.8, 0.8, 1.2][tier]],
      [s.floorLayers, s.cap, [1, 1, 1.6][tier]],
    ]) {
      assert.equal(layers.length, 4);
      assert.ok(layers.every(n => Number.isInteger(n) && n > 0));
      near(layers.reduce((a, b) => a + b) * 0.2, target);
      assert.ok(frame > target);
    }
    assert.deepEqual(rotated.floorLayers, [...s.floorLayers].reverse());
    assert.ok(s.floorLayers[1] + s.floorLayers[3] >= s.floorLayers[0] + s.floorLayers[2]);
    const round = specification({ ...design, shape: 'round', diameter: width });
    near(round.wall, [1.2, 1.2, 1.6][tier]);
    near(round.base - round.air, [1.6, 1.8, 2][tier]);
    for (const value of [s.wall, s.cap, round.base]) near(value * 5, Math.round(value * 5));
    for (const value of [s.rib, s.footWidth, s.footDepth, round.wall]) near(value / 0.4, Math.round(value / 0.4));
  }
});

test('small walls omit intermediate ribs while tall walls and floors stay subdivided', () => {
  const config = { ...design, width: 110, length: 90, height: 60 };
  const small = buildAir(config);
  assert.equal(small.parts[0].windows.length, 6);
  for (const wall of small.parts.slice(1, 5)) assert.equal(wall.windows.length, 3);
  const tall = buildAir({ ...config, height: 110 });
  assert.equal(tall.spec.tier, 2);
  assert.ok(tall.parts[1].windows.length > small.parts[1].windows.length);
  for (const mesh of [small, tall])
    for (const part of mesh.parts) {
      const limit = part.id === 'base' ? mesh.spec.floorBay : mesh.spec.wallBay;
      for (const { x, y } of part.windows)
        for (const cuts of [x, y]) assert.ok(cuts.at(-1) - cuts[0] <= limit + 1e-6);
    }
});

test('the automatic footprint round-trips through tray matching, including rotated rectangles', () => {
  for (const shape of ['rectangle', 'round']) {
    const pot = { ...design, shape, width: 92.5, length: 155, lip: 11, flatPrint: true };
    const tray = matchTray(pot, solidDefaults.tray, 3);
    near(rimClearance(pot, tray), 3);
    assert.deepEqual(matchPot(tray, pot, 3), pot);
    const model = buildAir(pot);
    near(model.bounds[0], shape === 'round' ? pot.diameter : pot.width + 6);
    near(model.bounds[1], shape === 'round' ? pot.diameter : pot.length + 6);
  }
});

async function unpack(file) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const entries = new Map();
  for (let pos = 0; bytes.readUInt32LE(pos) === 0x04034b50; ) {
    const length = bytes.readUInt32LE(pos + 18);
    const start = pos + 30 + bytes.readUInt16LE(pos + 26);
    const name = bytes.toString('utf8', pos + 30, start);
    const data = bytes.subarray(start, start + length);
    const decoded = bytes.readUInt16LE(pos + 8) === 8 ? inflateRawSync(data) : data;
    assert.equal(decoded.length, bytes.readUInt32LE(pos + 22));
    entries.set(name, decoded.toString());
    pos = start + length;
  }
  return entries;
}

test('native project has actual PETG machine commands, fixed process and no modifier', async () => {
  const mesh = buildAir({ ...design, width: 160, length: 110, height: 70 });
  const plan = airPlan(mesh);
  const files = await unpack(await airProject(plan));
  const cfg = JSON.parse(files.get('Metadata/project_settings.config'));
  assert.equal(cfg.printer_settings_id, 'Bambu Lab A1 0.4 nozzle');
  assert.equal(cfg.print_settings_id, '0.20mm Standard @BBL A1');
  assert.deepEqual(cfg.print_compatible_printers, [cfg.printer_settings_id]);
  assert.equal(cfg.curr_bed_type, 'Textured PEI Plate');
  assert.match(cfg.machine_start_gcode, /machine: A1 /);
  assert.match(cfg.filament_settings_id[0], /eSUN PETG\+HS/);
  assert.equal(cfg.filament_type[0], 'PETG');
  assert.equal(cfg.filament_max_volumetric_speed[0], '20');
  assert.equal(cfg.nozzle_temperature[0], '260');
  assert.equal(cfg.nozzle_temperature_initial_layer[0], '260');
  assert.equal(cfg.textured_plate_temp[0], '75');
  assert.equal(cfg.initial_layer_print_height, '0.2');
  assert.equal(cfg.layer_height, '0.2');
  assert.equal(cfg.adaptive_layer_height, '0');
  assert.equal(cfg.enable_support, '0');
  assert.equal(cfg.top_one_wall_type, 'not apply');
  assert.ok(!Object.hasOwn(cfg, 'only_one_wall_top'));
  assert.ok(cfg.different_settings_to_system[0].split(';').includes('top_one_wall_type'));
  assert.equal(cfg.sparse_infill_density, '100%');
  const objects = files.get('Metadata/model_settings.config');
  assert.doesNotMatch(objects, /modifier_part/);
  assert.equal(objects.match(/normal_part/g).length, 6);
  assert.equal(objects.match(/<plate>/g).length, 2);
  assert.equal(files.get('3D/3dmodel.model').match(/<item /g).length, 6);
  assert.deepEqual(preferences({ machine: 'A1M', material: 'esun' }), { machine: 'A1M', material: 'generic' });
  for (const machine of ['A1', 'A1M']) {
    const { plates, usable, settings } = airPlan(mesh, { machine, material: 'generic' });
    assert.match(settings.filament_settings_id[0], /^Generic PETG/);
    assert.equal(plates.flat().length, 6);
    for (const plate of plates)
      for (const a of plate) {
        assert.ok(a.x + a.w <= usable && a.y + a.l <= usable);
        for (const b of plate)
          if (a !== b) {
            assert.ok(
              a.x + a.w + 5 <= b.x || b.x + b.w + 5 <= a.x || a.y + a.l + 5 <= b.y || b.y + b.l + 5 <= a.y,
            );
          }
      }
  }
  const tooBig = airPlan(buildAir({ ...design, width: 163 }), { machine: 'A1M' });
  assert.ok(tooBig.oversized.length);
  await assert.rejects(airProject(tooBig), /Reduce/);
});
