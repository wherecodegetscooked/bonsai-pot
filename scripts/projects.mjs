import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAir, opening } from '../public/air.mjs';
import { airPlan } from '../public/air-profile.mjs';
import { airProject } from '../public/bambu.mjs';

const [, , dir, filter = ''] = process.argv;
const sizes = { small: [85, 70, 50], medium: [160, 110, 70], large: [230, 180, 95] };
for (const shape of ['rectangle', 'round'])
  for (const [size, [width, length, height]] of Object.entries(sizes)) {
    for (const substrate of Object.keys(opening)) {
      const name = [shape, size, substrate].join('-');
      if (!new RegExp(filter).test(name)) continue;
      const mesh = buildAir({ shape, width, length, height, diameter: width, substrate });
      const project = airPlan(mesh);
      const path = join(dir, name);
      mkdirSync(path, { recursive: true });
      const file = await airProject(project);
      writeFileSync(path + '.3mf', new Uint8Array(await file.arrayBuffer()));
      const plates = project.plates.map((plate) =>
        plate.map(({ part, ...p }) => ({
          ...p,
          id: part.id,
          windows: part.windows,
          bounds: part.bounds,
        })),
      );
      writeFileSync(
        join(path, 'layout.json'),
        JSON.stringify({
          plates,
          spec: mesh.spec,
          assembly: mesh.assembly?.map(({ part, axes, offset }) => ({ id: part.id, axes, offset })),
        }),
      );
      console.log(name, plates.length, Math.round(file.size / 1e6) + ' MB');
    }
  }
