import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../public/pot.mjs';
import { flatDefaults, airPot } from '../public/flat-print.mjs';
import { bambuPlan, bambuProject } from '../public/bambu.mjs';

const config = { ...defaults, ...flatDefaults, shape: 'rectangle', flatPrint: true, slicerMesh: true };
const { parts } = airPot(config);

// Read the stored ZIP entries from the same Blob the browser downloads.
async function unpack(file) {
  assert.equal(file.type, 'model/3mf');
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  const read = (start, size) => decoder.decode(new Uint8Array(buffer, start, size));
  const files = new Map();
  let pos = 0;
  while (view.getUint32(pos, true) === 0x04034b50) {
    assert.equal(view.getUint16(pos + 8, true), 0);
    const length = view.getUint32(pos + 18, true);
    const nameSize = view.getUint16(pos + 26, true);
    const name = read(pos + 30, nameSize);
    pos += 30 + nameSize + view.getUint16(pos + 28, true);
    files.set(name, read(pos, length));
    pos += length;
  }
  assert.equal(view.getUint16(buffer.byteLength - 12, true), files.size);
  return files;
}

function metadata(xml) {
  return Object.fromEntries([...xml.matchAll(/<metadata key="([^"]+)" value="([^"]*)"/g)].map(m => [m[1], m[2]]));
}

test('Bambu project is limited to complete slicer panel sets and the usable printer volume', () => {
  for (const mode of [{ shape: 'round' }, { flatPrint: false }, { slicerMesh: false }]) {
    assert.throws(() => bambuPlan(airPot({ ...config, ...mode }).parts, undefined, 25), /Flat Print/);
  }
  for (const value of [NaN, 0, 100]) assert.throws(() => bambuPlan(parts, undefined, value), /density/);
  assert.throws(() => bambuPlan(parts, [150, 150, 50], 25), /Too large/);
  const large = airPot({ ...config, width: 255 }).parts;
  assert.throws(() => bambuPlan(large, [350, 350, 350], 25), /Top frame/);
});

test('native 3MF connects six independent build items to five aligned modifier volumes', async () => {
  assert.equal(config.infillDensity, 25);
  const plan = bambuPlan(parts, undefined, config.infillDensity);
  const files = await unpack(bambuProject(plan));
  const project = JSON.parse(files.get('Metadata/project_settings.config'));
  assert.equal(project.printer_settings_id, 'Bambu Lab A1 0.4 nozzle');
  assert.equal(project.filament_settings_id[0], 'Bambu PLA Basic @BBL A1');
  assert.equal(project.print_settings_id, '0.20mm Standard @BBL A1');
  const model = files.get('3D/3dmodel.model');
  const settings = files.get('Metadata/model_settings.config');
  const objects = [...settings.matchAll(/<object id="(\d+)">([\s\S]*?)<\/object>/g)];
  assert.equal(objects.length, 6);
  assert.equal(model.match(/<item /g).length, 6);
  assert.equal(settings.match(/subtype="modifier_part"/g).length, 5);
  assert.equal(settings.match(/<plate>/g).length, 2);
  for (const [, id, body] of objects) {
    const obj = metadata(body.split('<part ')[0]);
    const part = parts.find(p => p.label === obj.name);
    assert.ok(part);
    assert.equal(obj.wall_loops, '3');
    assert.equal(obj.sparse_infill_density, '100%');
    assert.ok(model.includes('<item objectid="' + id + '"'));
    assert.equal(settings.split('key="object_id" value="' + id + '"').length, 2);
    const group = model.split('<object id="' + id + '"')[1].split('</object>')[0];
    const volumes = [...body.matchAll(/<part id="(\d+)" subtype="([^"]+)"[^>]*>(.*?)<\/part>/g)];
    assert.equal(volumes.length, part.modifier ? 2 : 1);
    for (const [i, [, volume, type, info]] of volumes.entries()) {
      assert.equal(type, i ? 'modifier_part' : 'normal_part');
      const component = group.split('<component ').find(c => c.includes('objectid="' + volume + '"'));
      assert.ok(component.includes('transform="1 0 0 0 1 0 0 0 1 0 0 0"'));
      const path = component.match(/p:path="\/([^"]+)"/)[1];
      assert.ok(files.get('3D/_rels/3dmodel.model.rels').includes('/' + path));
      const mesh = files.get(path).split('<object id="' + volume + '"')[1].split('</object>')[0];
      assert.equal(mesh.match(/<triangle /g).length, (i ? part.modifier : part).vertices.length / 18);
      if (i) assert.deepEqual(metadata(info), {
        name: obj.name + ' mesh', sparse_infill_pattern: 'zig-zag', sparse_infill_density: '25%',
        infill_direction: '0', infill_combination: '0', wall_loops: '3', top_shell_layers: '0',
        bottom_shell_layers: '0', top_shell_thickness: '0', bottom_shell_thickness: '0',
      });
    }
  }
});

test('changing mesh density preserves the geometry and Bambu plate placement', async () => {
  const bed = [180, 180, 180];
  const a = await unpack(bambuProject(bambuPlan(parts, bed, 25)));
  const b = await unpack(bambuProject(bambuPlan(parts, bed, 37)));
  const settings = 'Metadata/model_settings.config';
  assert.equal(b.get(settings).match(/<plate>/g).length, 4);
  assert.equal(b.get(settings).match(/value="37%"/g).length, 5);
  b.set(settings, b.get(settings).replaceAll('37%', '25%'));
  assert.deepEqual(a, b);
  const positions = [...a.get('3D/3dmodel.model').matchAll(/<item .*?transform="(.*?)"/g)]
    .map(m => m[1].split(' ').slice(-3).map(Number));
  assert.ok(positions.every(([, , z]) => z === 0));
  assert.ok(positions.some(([x, y]) => x > 307 && y < 0));
});
