// Shared 3MF package writer. The modifier path is only for saved v1 designs.
import { planPlates } from './flat-layout.mjs';
import { zipFiles } from './print.mjs';

const size = 256;
const version = '02.09.02.65';
const printer = 'Bambu Lab A1 0.4 nozzle';
const extruder = ['Direct Drive Standard'];
// Bambu serializes Rectilinear as "zig-zag". "zigzag" is a different pattern.
const solid = {
  sparse_infill_pattern: 'zig-zag', sparse_infill_density: '100%', wall_loops: '3', infill_combination: '0',
};
const process = { ...solid, brim_type: 'no_brim' };

// Refer to Studio's system presets for machine commands and material handling.
// Keep the single-extruder mapping and slicing geometry in the project too.
const settings = {
  name: 'project_settings', from: 'project', version,
  printer_settings_id: printer, printer_model: 'Bambu Lab A1', printer_variant: '0.4',
  printer_technology: 'FFF', printer_structure: 'i3', print_compatible_printers: [printer],
  printable_area: ['0x0', '256x0', '256x256', '0x256'], printable_height: String(size),
  bed_exclude_area: [], curr_bed_type: 'Textured PEI Plate',
  print_settings_id: '0.20mm Standard @BBL A1', filament_settings_id: ['Bambu PLA Basic @BBL A1'],
  inherits_group: ['', '', ''], different_settings_to_system: [Object.keys(process).join(';'), '', ''],
  nozzle_diameter: ['0.4'], nozzle_volume: ['92'], extruder_type: ['Direct Drive'],
  extruder_variant_list: extruder, printer_extruder_variant: extruder, print_extruder_variant: extruder,
  filament_extruder_variant: extruder, printer_extruder_id: ['1'], print_extruder_id: ['1'],
  filament_self_index: ['1'], filament_map: ['1'], filament_nozzle_map: ['1'],
  filament_type: ['PLA'], filament_vendor: ['Bambu Lab'], filament_colour: ['#508261'],
  filament_ids: ['GFA00'], filament_diameter: ['1.75'], filament_density: ['1.26'],
  filament_flow_ratio: ['0.98'], filament_max_volumetric_speed: ['21'],
  filament_is_support: ['0'], filament_soluble: ['0'],
  nozzle_temperature: ['220'], nozzle_temperature_initial_layer: ['220'],
  nozzle_temperature_range_low: ['190'], nozzle_temperature_range_high: ['240'],
  textured_plate_temp: ['65'], textured_plate_temp_initial_layer: ['65'],
  initial_layer_print_height: '0.2', layer_height: '0.2', initial_layer_line_width: '0.5',
  initial_layer_infill_line_width: '0.5', line_width: '0.42', outer_wall_line_width: '0.42',
  inner_wall_line_width: '0.45', sparse_infill_line_width: '0.45', wall_generator: 'classic',
  skirt_loops: '0', initial_layer_speed: ['50'], initial_layer_infill_speed: ['105'],
  outer_wall_speed: ['200'], inner_wall_speed: ['300'], sparse_infill_speed: ['270'],
  internal_solid_infill_speed: ['250'], gap_infill_speed: ['250'], top_surface_speed: ['200'],
  travel_speed: ['700'], default_acceleration: ['6000'], initial_layer_acceleration: ['500'],
  outer_wall_acceleration: ['5000'], travel_acceleration: ['10000'],
  top_shell_layers: '5', bottom_shell_layers: '3', top_shell_thickness: '1', bottom_shell_thickness: '0',
  ...process,
};

export function bambuPlan(parts, bed, density) {
  if (parts?.length !== 6 || parts.filter(p => p.modifier).length !== 5) {
    throw new Error('Enable Flat Print and Slicer-generated Mesh for the rectangular air-pruning pot.');
  }
  if (!Number.isFinite(density) || density < 1 || density > 99) {
    throw new Error('Set infill density between 1% and 99% for an open mesh.');
  }
  const usable = bed ? bed.map(n => Math.min(n, size)) : [size, size, size];
  const { plates, oversized } = planPlates(parts, usable);
  if (oversized.length) {
    throw new Error('Too large for the usable A1 volume (' + usable.join(' × ') + ' mm). Reduce the size of ' +
      oversized.map(p => p.label).join(', ') + '.');
  }
  return { plates, oversized, density };
}

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
const model = xml + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" ' +
  'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">';
const identity = '1 0 0 0 1 0 0 0 1';

function relationships(paths) {
  return xml + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    paths.map((path, i) => '<Relationship Target="/' + path + '" Id="rel-' + (i + 1) +
      '" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>').join('') + '</Relationships>';
}

function metadata(values) {
  return Object.entries(values).map(([key, value]) => {
    const escaped = String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    return '<metadata key="' + key + '" value="' + escaped + '"/>';
  }).join('');
}

// Share the exact float32 positions of the printable STL, including engraving.
function indexedMesh(data) {
  const indices = new Map(), vertices = [], faces = [];
  function index(i) {
    const x = data[i], y = data[i + 1], z = data[i + 2];
    const key = x + ' ' + y + ' ' + z;
    if (!indices.has(key)) {
      indices.set(key, vertices.length);
      vertices.push(`<vertex x="${x}" y="${y}" z="${z}"/>`);
    }
    return indices.get(key);
  }
  for (let i = 0; i < data.length; i += 18) {
    faces.push(`<triangle v1="${index(i)}" v2="${index(i + 6)}" v3="${index(i + 12)}"/>`);
  }
  return '<mesh><vertices>' + vertices.join('') + '</vertices><triangles>' + faces.join('') + '</triangles></mesh>';
}

function projectFiles({ plates, density, size = 256, settings: profile, oversized }) {
  if (!plates.length || oversized?.length) throw Error('Reduce dimensions to fit the printer.');
  const modifier = {
    ...solid, sparse_infill_density: density + '%', infill_direction: '0',
    top_shell_layers: '0', bottom_shell_layers: '0', top_shell_thickness: '0', bottom_shell_thickness: '0',
  };
  const files = [], paths = [], objects = [], items = [], configs = [], plateConfigs = [];
  const add = (name, text) => files.push({ name, data: new TextEncoder().encode(text) });
  let nextId = 1;
  // The production extension requires distinct UUIDs within the package.
  let sequence = 0;
  const uuid = () => '00000000-0000-4000-8000-' + String(++sequence).padStart(12, '0');
  const columns = Math.ceil(Math.sqrt(plates.length));
  plates.forEach((plate, i) => {
    // Bambu arranges plates in a square grid with a 20% gap, growing downwards.
    const left = (i % columns) * 1.2 * size + (size - Math.max(...plate.map(p => p.x + p.w))) / 2;
    const bottom = -Math.floor(i / columns) * 1.2 * size + (size - Math.max(...plate.map(p => p.y + p.l))) / 2;
    const instances = [];
    for (const { part, x, y, w, l, turn } of plate) {
      const path = '3D/Objects/object_' + (paths.length + 1) + '.model';
      paths.push(path);
      const meshes = [], components = [], volumes = [];
      function volume(geometry, type, name, overrides) {
        const id = nextId++;
        meshes.push(`<object id="${id}" p:UUID="${uuid()}" type="model">${indexedMesh(geometry.vertices)}</object>`);
        components.push(`<component p:path="/${path}" objectid="${id}" p:UUID="${uuid()}" transform="${identity} 0 0 0"/>`);
        volumes.push(`<part id="${id}" subtype="${type}" uuid="${uuid()}">` + metadata({ name, ...overrides }) +
          `<mesh_stat face_count="${geometry.vertices.length / 18}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>`);
      }
      volume(part, 'normal_part', part.label);
      if (part.modifier) volume(part.modifier, 'modifier_part', part.label + ' mesh', modifier);
      add(path, model + '<resources>' + meshes.join('') + '</resources><build/></model>');
      // Apply one transform to the complete object. Both volumes start at
      // Z=0 even though the base rails extend higher than the mesh sheet.
      const id = nextId++;
      const rotation = turn ? '0 1 0 -1 0 0 0 0 1' : identity;
      const transform = rotation + ' ' + (left + x + w / 2) + ' ' + (bottom + y + l / 2) + ' 0';
      objects.push(`<object id="${id}" p:UUID="${uuid()}" type="model"><components>${components.join('')}</components></object>`);
      items.push(`<item objectid="${id}" p:UUID="${uuid()}" transform="${transform}" printable="1"/>`);
      configs.push(`<object id="${id}">` + metadata({ name: part.label, extruder: 1, ...(profile ? {} : solid) }) + volumes.join('') + '</object>');
      instances.push('<model_instance>' + metadata({ object_id: id, instance_id: 0, identify_id: id }) + '</model_instance>');
    }
    plateConfigs.push('<plate>' + metadata({ plater_id: i + 1, plater_name: (profile ? 'Air pot ' : 'Flat Print ') + (i + 1), locked: 'false',
      filament_map_mode: 'Auto For Flush', filament_maps: 1, filament_volume_maps: 0 }) + instances.join('') + '</plate>');
  });
  add('[Content_Types].xml', xml + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
    '<Default Extension="config" ContentType="application/octet-stream"/></Types>');
  add('_rels/.rels', relationships(['3D/3dmodel.model']));
  add('3D/_rels/3dmodel.model.rels', relationships(paths));
  add('3D/3dmodel.model', model + `<metadata name="Application">BambuStudio-${version}</metadata>` +
    '<metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Designer">Bonsai Pot Studio</metadata>' +
    `<resources>${objects.join('')}</resources><build p:UUID="${uuid()}">${items.join('')}</build></model>`);
  add('Metadata/model_settings.config', xml + '<config>' + configs.join('') + plateConfigs.join('') + '<assemble/></config>');
  add('Metadata/project_settings.config', JSON.stringify(profile ?? settings));
  return files;
}

export function bambuProject(plan) {
  return zipFiles(projectFiles(plan)).slice(0, undefined, 'model/3mf');
}

// Older browsers can still open and save the same package without DEFLATE.
export async function airProject(plan) {
  const files = projectFiles(plan);
  for (const file of files) {
    if (file.data.length < 4096) continue;
    let deflate;
    try {
      deflate = new CompressionStream('deflate-raw');
    } catch {
      break;
    }
    const stream = new Blob([file.data]).stream().pipeThrough(deflate);
    file.compressed = await new Response(stream).arrayBuffer();
  }
  return zipFiles(files).slice(0, undefined, 'model/3mf');
}
