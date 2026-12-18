import presets from './vendor/bambu-profiles.mjs';
import { planPlates } from './flat-layout.mjs';

export const machines = { A1: 256, A1M: 180 };
export function preferences({ machine, material } = {}) {
  if (!Object.hasOwn(machines, machine)) machine = 'A1';
  return { machine, material: machine === 'A1M' || material === 'generic' ? 'generic' : 'esun' };
}

const print = {
  layer_height: '0.2',
  initial_layer_print_height: '0.2',
  adaptive_layer_height: '0',
  initial_layer_line_width: '0.42',
  initial_layer_infill_line_width: '0.42',
  wall_loops: '4',
  wall_generator: 'classic',
  sparse_infill_density: '100%',
  sparse_infill_pattern: 'zig-zag',
  infill_combination: '0',
  brim_type: 'no_brim',
  skirt_loops: '0',
  enable_support: '0',
  enable_arc_fitting: '0',
  initial_layer_speed: ['25'],
  initial_layer_infill_speed: ['45'],
  bridge_speed: ['25'],
  outer_wall_speed: ['80'],
  inner_wall_speed: ['130'],
  internal_solid_infill_speed: ['125'],
  top_surface_speed: ['80'],
  gap_infill_speed: ['70'],
  elefant_foot_compensation: '0',
};

export function airPlan(mesh, prefs) {
  const { machine, material } = preferences(prefs);
  const size = machines[machine];
  const { generic, esun, ...profile } = presets[machine];
  const { inherits = '', filament_id, ...filament } = material === 'esun' ? esun : generic;
  // Keep the supplier's A1 overrides. Use the lower end of the PETG+HS
  // data sheet's bed range on textured PEI, and the published resin density.
  const changes =
    material === 'esun'
      ? {
          filament_vendor: ['eSUN'],
          filament_density: ['1.26'],
          // Keep these marked as modified relative to the inherited system PETG.
          nozzle_temperature: esun.nozzle_temperature,
          nozzle_temperature_initial_layer: esun.nozzle_temperature_initial_layer,
          filament_max_volumetric_speed: esun.filament_max_volumetric_speed,
          slow_down_for_layer_cooling: esun.slow_down_for_layer_cooling,
          textured_plate_temp: ['75'],
          textured_plate_temp_initial_layer: ['75'],
        }
      : {};
  // Studio treats an exposed one-layer bar as a top surface. Keep the
  // perimeter tracks into the ribs instead of switching to diagonal fill.
  const process = mesh.spec?.shape === 'rectangle' ? { ...print, top_one_wall_type: 'not apply' } : print;
  if (process.top_one_wall_type) delete profile.only_one_wall_top;
  const settings = {
    ...profile,
    ...filament,
    ...process,
    ...changes,
    name: 'project_settings',
    from: 'project',
    version: '02.09.02.65',
    curr_bed_type: 'Textured PEI Plate',
    print_compatible_printers: [profile.printer_settings_id],
    inherits_group: ['', inherits, ''],
    different_settings_to_system: [Object.keys(process).join(';'), Object.keys(changes).join(';'), ''],
    printer_extruder_variant: profile.extruder_variant_list,
    print_extruder_variant: profile.extruder_variant_list,
    filament_extruder_variant: profile.extruder_variant_list,
    printer_extruder_id: ['1'],
    print_extruder_id: ['1'],
    filament_self_index: ['1'],
    filament_map: ['1'],
    filament_nozzle_map: ['1'],
    filament_ids: [filament_id],
    filament_colour: ['#508261'],
  };
  const parts = mesh.parts ?? [{ ...mesh, label: 'Round pot', id: 'round' }];
  const usable = size - 12;
  const plan = planPlates(parts, [usable, usable, size]);
  return { ...plan, size, settings, usable };
}
