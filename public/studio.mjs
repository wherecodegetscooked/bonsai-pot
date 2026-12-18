import { binaryStl, defaults, settings } from './pot.mjs';
import { airPot, flatDefaults, toleranceSetting } from './flat-print.mjs';
import { fitSummary, flatLayout, planPlates } from './flat-layout.mjs';
import { airSettings, automatic, buildAir } from './air.mjs';
import { preferences, airPlan } from './air-profile.mjs';
import { airProject, bambuPlan, bambuProject } from './bambu.mjs';
import { solidDefaults, solidMesh, solidSettings, traySpacerPositions } from './solid.mjs';
import { drainageScreen, screenDefaults, screenSettings } from './drainage.mjs';
import { createPreview } from './preview.mjs';
import { matchPot, matchTray, rimClearance } from './matching.mjs';
import { setupPresets, presetOptions, presetConfig } from './presets.mjs';
import { bedFit, soilLitres, zipFiles } from './print.mjs';
import { setupLibrary, outlineThumbnail } from './projects.mjs';
import { maxCutDepth } from './decoration.mjs';

const menu = document.querySelector('#menu');
const editor = document.querySelector('#editor');
const title = document.querySelector('#editor-title');
const form = document.querySelector('#settings');
const parameters = document.querySelector('#parameter-groups');
const shapeOptions = document.querySelector('#shape-options');
const spacerFieldset = document.querySelector('#spacer-positions');
const spacerInputs = document.querySelector('#spacer-inputs');
const finish = document.querySelector('#finish');
const finishOptions = document.querySelector('#finish-options');
const download = document.querySelector('#download');
const validation = document.querySelector('#validation');
const dimensions = document.querySelector('#dimensions');
const message = document.querySelector('#preview-message');
const cameraButtons = document.querySelectorAll('[data-view]');
const zoomButtons = document.querySelectorAll('.zoom-controls button');
const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const match = document.querySelector('#match');
const pair = document.querySelector('#pair');
const together = document.querySelector('#together');
const clearance = document.querySelector('#clearance');
const switchPart = document.querySelector('#switch-part');
const settingsPanel = document.querySelector('.settings-panel');
const presets = setupPresets(loadControls);
const zip = document.querySelector('#zip');
const soil = document.querySelector('#soil');
const printer = document.querySelector('#printer');
const pattern = document.querySelector('#pattern');
const lettering = document.querySelector('#lettering');
const flatPrint = document.querySelector('#flat-print');
const slicerMesh = document.querySelector('#slicer-mesh');
const bambuDownload = document.querySelector('#bambu-download');
const bambuInfo = document.querySelector('#bambu-info');
let projectPlan;
let exporting = false;
const exportParts = document.querySelector('#export-parts');
const exportModifiers = document.querySelector('#export-modifiers');
const flatViews = document.querySelector('#flat-views');
const assembled = document.querySelector('#assembled');
const laidOut = document.querySelector('#laid-out');
const plateView = document.querySelector('#plate-view');
const flatExport = document.querySelector('#flat-export');
let flatView = false;
let plan;

const dimensionKeys = ['diameter', 'width', 'length', 'height'];
const editors = {
  'air-pruning': {
    title: 'Air-pruning pot', name: 'air-pruning-pot', defaults: { ...defaults, ...flatDefaults, substrate: 'medium' }, settings,
    build: config => automatic(config) ? buildAir(config) : airPot(config),
    groups: { Dimensions: dimensionKeys, Mesh: ['cell', 'bar', 'wall', 'base'], Rim: ['rim', 'lip'] },
  },
  tray: {
    title: 'Solid tray', name: 'solid-tray',
    defaults: solidDefaults.tray, settings: solidSettings.tray, build: config => solidMesh('tray', config),
    groups: {
      Dimensions: [...dimensionKeys, 'corner'], Thickness: ['wall', 'base'],
      Spacers: ['spacers', 'spacerHeight', 'spacerDiameter'],
    },
  },
  ceramic: {
    title: 'Ceramic-style pot', name: 'ceramic-style-pot',
    defaults: solidDefaults.ceramic, settings: solidSettings.ceramic, build: config => solidMesh('ceramic', config),
    groups: {
      Dimensions: dimensionKeys, Walls: ['wall', 'base', 'taper', 'curve', 'corner'],
      Rim: ['rim', 'lip'], Drainage: ['drain', 'drainCell', 'drainBar'],
      'Wire holes': ['wireDiameter', 'wireMargin'],
    },
  },
  drainage: {
    title: 'Drainage mesh', name: 'drainage-mesh', view: 'top', roundOnly: true,
    defaults: screenDefaults, settings: screenSettings, build: drainageScreen,
    groups: { Dimensions: ['diameter', 'height'], Perforations: ['holeDiameter', 'holeSpacing', 'borderWidth'] },
  },
};

const finishes = {
  terracotta: { color: [0.62, 0.36, 0.27], sheen: 0.025 },
  celadon: { color: [0.42, 0.63, 0.55], sheen: 0.1 },
  ink: { color: [0.22, 0.36, 0.47], sheen: 0.13 },
  sand: { color: [0.72, 0.61, 0.47], sheen: 0.04 },
};
const states = new Map(Object.entries(editors).map(([id, type]) => [id, { ...type.defaults }]));
const controls = new Map();
let mode;
let config;
let mesh;
let preview;
let frame;
let positionInputs = [];
let pairedPot;
let companion;

try {
  preview = createPreview(document.querySelector('#viewport'), view => {
    for (const button of cameraButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
} catch {
  for (const button of [...cameraButtons, ...zoomButtons]) button.disabled = true;
}

function part(id, mesh, lift) {
  const style = id === 'ceramic' ? finishes[states.get(id).finish] : {
    color: id === 'tray' ? [0.42, 0.52, 0.56] : [0.36, 0.48, 0.37], sheen: 0,
  };
  return { mesh, lift: id === 'tray' ? 0 : lift, ...style };
}

function updatePreview(showBoth = together.checked, layout = flatView) {
  const flat = mesh?.parts && layout;
  const shown = flat ? flatLayout(mesh.parts, plan.plates[plateView.value]) : mesh;
  if (mesh?.parts) {
    dimensions.textContent = (flat ? plateView.selectedOptions[0].text + ' · ' : '') + sizeLabel(shown.bounds);
    dimensions.title = flat ? 'Flat print dimensions' : 'Assembled dimensions';
  }
  const both = companion?.mesh && mesh && showBoth && !flat;
  const tray = states.get('tray');
  const lift = both ? tray.base + (tray.spacers ? tray.spacerHeight : 0) : 0;
  preview?.setParts(shown && part(mode, shown, lift), both && part(companion.id, companion.mesh, lift));
  if (!companion) return;
  together.disabled = !companion.mesh || !preview || Boolean(flat);
  const gap = rimClearance(states.get(pairedPot), tray);
  clearance.classList.toggle('warning', !mesh || !companion.mesh || gap === null || gap < -1e-7);
  if (!mesh || !companion.mesh) clearance.textContent = 'Check both designs';
  else if (gap === null) clearance.textContent = 'Different shapes';
  else if (gap < -1e-7) clearance.textContent = 'Rim overhangs by ' + numberFormat.format(-gap) + ' mm';
  else clearance.textContent = numberFormat.format(Math.max(0, gap)) + ' mm minimum rim gap';
}

const expert = document.querySelector('#expert');
const machine = document.querySelector('#machine');
const material = document.querySelector('#material');
const airStl = document.querySelector('#air-stl');
const profileKey = 'bonsai-pot-studio.air-printer.v1';
let prefs = preferences();
let savedProfile = true;
try {
  prefs = preferences(JSON.parse(localStorage.getItem(profileKey) || '{}'));
} catch {
  // Use the defaults if storage is unavailable.
}

function changeProfile() {
  prefs = preferences({ machine: machine.value, material: material.value });
  try {
    localStorage.setItem(profileKey, JSON.stringify(prefs));
    savedProfile = true;
  } catch {
    savedProfile = false;
  }
  updatePlates();
  updatePreview();
  download.disabled = exporting || !projectPlan;
}
machine.addEventListener('change', changeProfile);
material.addEventListener('change', changeProfile);

function updateAirPlan() {
  machine.value = prefs.machine;
  material.value = prefs.material;
  material.options[0].disabled = prefs.machine !== 'A1';
  const mini = prefs.machine === 'A1M';
  const label = mini ? 'A1 mini' : 'A1';
  const filament = material.selectedOptions[0].text;
  const info = document.querySelector('#air-summary');
  document.querySelector('#profile-info').textContent = 'Textured PEI · 0.20 mm. ' +
    (mini ? 'The eSUN profile is specific to the A1. ' : '') +
    (savedProfile ? 'Preferences are stored in this browser.' : 'Browser storage unavailable.');
  document.querySelector('#assembly').textContent = mesh ? (mesh.parts
    ? 'Print all plates. Stand the walls with flat faces inward, interlace the corners and press into the base, feet down. Press the top frame over the hooks. Check every catch and lift under the base.'
    : 'Print upright in one piece. Keep the channels under the floor clear.') : '';
  info.textContent = '';
  info.classList.remove('warning');
  if (!mesh) return;
  plan = airPlan(mesh, prefs);
  if (plan.oversized.length) {
    info.classList.add('warning');
    info.textContent = label + ' · Reduce the ' + (mesh.parts ? 'body to ' + (plan.usable-6) : 'diameter to ' + plan.usable) + ' mm or less.';
    return;
  }
  projectPlan = plan;
  info.textContent = 'Bambu Studio · ' + label + ' · ' + filament + ' · ' + (mesh.parts ? fitSummary(plan) : '1 plate');
}

function updateFlatControls() {
  const auto = automatic(config);
  const available = mode === 'air-pruning' && !auto && config.shape === 'rectangle';
  const enabled = auto ? config.shape === 'rectangle' : available && config.flatPrint;
  document.querySelector('#flat-settings').hidden = !available;
  document.querySelector('#joint-controls').hidden = !enabled;
  flatPrint.checked = !auto && Boolean(enabled);
  slicerMesh.checked = Boolean(flatPrint.checked && config.slicerMesh);
  document.querySelector('#bambu-controls').hidden = !slicerMesh.checked;
  if (mode === 'air-pruning' && !auto) {
    for (const key of ['cell', 'bar']) controls.get(key).row.hidden = slicerMesh.checked;
  }
  if (!enabled && flatView) {
    flatView = false;
    preview?.setView('orbit');
  }
  flatViews.hidden = !enabled;
  document.querySelector('#preview-title').hidden = Boolean(enabled);
  document.querySelector('#joint-info').textContent = !auto && mesh?.parts
    ? 'Groove ' + numberFormat.format(config.wall + 2 * config.tolerance) + ' mm wide × ' +
      numberFormat.format(mesh.depth) + ' mm deep.' + (mesh.lip > config.lip + 1e-6 ?
        ' Rim widened to ' + numberFormat.format(mesh.lip) + ' mm to enclose the groove.' : '')
    : '';
  updatePlates();
}

function updatePlates() {
  plan = !automatic(config) && mesh?.parts ? planPlates(mesh.parts, bed) : undefined;
  projectPlan = undefined;
  bambuDownload.disabled = true;
  if (automatic(config)) updateAirPlan();
  else if (slicerMesh.checked) {
    bambuInfo.textContent = '';
    if (mesh?.parts) {
      try {
        projectPlan = bambuPlan(mesh.parts, bed, config.infillDensity);
        bambuInfo.textContent = 'A1 · 0.4 mm nozzle · PLA Basic · ' + fitSummary(projectPlan);
        bambuDownload.disabled = false;
      } catch (error) {
        bambuInfo.textContent = error.message;
      }
    }
    bambuInfo.classList.toggle('warning', !projectPlan);
  }
  const selected = plateView.value;
  plateView.replaceChildren(new Option('All parts', 'all'));
  if (plan && !plan.oversized.length) {
    plan.plates.forEach((_, i) => plateView.add(new Option('Plate ' + (i + 1), String(i))));
  }
  if (plan?.plates[selected] && !plan.oversized.length) plateView.value = selected;
  assembled.setAttribute('aria-pressed', String(!flatView));
  laidOut.setAttribute('aria-pressed', String(flatView));
  plateView.hidden = !flatView || plateView.options.length <= 1;
}

function changeLayout(flat) {
  flatView = flat;
  updatePlates();
  preview?.setView(flat ? 'top' : 'orbit');
  updatePreview();
}

assembled.addEventListener('click', () => changeLayout(false));
laidOut.addEventListener('click', () => changeLayout(true));
plateView.addEventListener('change', () => updatePreview());
flatPrint.addEventListener('change', () => {
  config.flatPrint = flatPrint.checked;
  scheduleRefresh();
});
slicerMesh.addEventListener('change', () => {
  config.slicerMesh = slicerMesh.checked;
  scheduleRefresh();
});

function sizeLabel(bounds, round) {
  const [width, length, height] = bounds.map(value => numberFormat.format(value));
  return round
    ? 'Ø ' + width + ' × ' + height + ' mm'
    : width + ' × ' + length + ' × ' + height + ' mm';
}

function refresh() {
  if (!mode) return;
  const round = config.shape === 'round';
  for (const key of ['diameter', 'width', 'length', 'corner']) {
    const control = controls.get(key);
    if (control) control.row.hidden = round ? key !== 'diameter' : key === 'diameter';
  }

  if (mode === 'ceramic') {
    for (const key of ['drainCell', 'drainBar']) controls.get(key).row.hidden = config.drain === 0;
  }
  if (mode === 'tray') updateSpacers();
  if (mode !== 'drainage' && !automatic(config)) {
    const plain = config.pattern === 'plain';
    const text = config.lettering.trim();
    const cut = controls.get('depth');
    cut.row.hidden = plain && !text;
    if (Number.isFinite(config.wall)) {
      cut.slider.max = cut.number.max = maxCutDepth(config.wall);
      if (Number.isFinite(config.depth)) cut.slider.value = config.depth;
    }
    controls.get('spacing').row.hidden = plain;
    controls.get('textHeight').row.hidden = !text;
  }

  try {
    mesh = editors[mode].build(config);
    validation.hidden = true;
  } catch (error) {
    mesh = undefined;
    validation.textContent = error.message;
    validation.hidden = false;
  }

  updateFlatControls();
  updatePreview();
  download.disabled = !mesh || (automatic(config) && (exporting || !projectPlan));
  airStl.disabled = match.disabled = !mesh;
  zip.disabled = !mesh || !companion?.mesh;
  updatePrintInfo();
  presets.setValid(Boolean(mesh));
  message.textContent = mesh ? '3D preview requires WebGL. Downloads are still available.' : validation.textContent;
  message.hidden = Boolean(preview && mesh);
  if (!mesh) {
    dimensions.textContent = '';
    return;
  }
  if (mesh.parts) return;
  dimensions.textContent = (companion ? editors[mode].title + ' · ' : '') + sizeLabel(mesh.bounds, round);
  dimensions.title = 'Overall dimensions';
}

function scheduleRefresh() {
  bambuDownload.disabled = true;
  airStl.disabled = download.disabled = match.disabled = zip.disabled = true;
  presets.setValid(false);
  presets.edited();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(refresh);
}

function updateSpacers() {
  const count = Number.isInteger(config.spacers) && config.spacers > 0 && config.spacers <= 12 ? config.spacers : 0;
  spacerFieldset.hidden = !count;
  for (const key of ['spacerHeight', 'spacerDiameter']) controls.get(key).row.hidden = !count;
  if (!count) {
    spacerInputs.replaceChildren();
    positionInputs = [];
    return;
  }

  if (positionInputs.length !== count) {
    spacerInputs.replaceChildren();
    positionInputs = Array.from({ length: count }, (_, index) => {
      const row = document.createElement('div');
      row.className = 'spacer-position';
      const name = document.createElement('span');
      name.textContent = 'Spacer ' + (index + 1);
      row.append(name);

      const inputs = {};
      for (const axis of ['x', 'y']) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        label.className = 'value coordinate';
        label.textContent = axis.toUpperCase();
        input.type = 'number';
        input.step = 'any';
        input.inputMode = 'decimal';
        input.setAttribute('aria-label', name.textContent + ' ' + axis.toUpperCase() + ' position in millimeters');
        input.addEventListener('input', () => {
          const positions = config.positions.slice();
          positions[index] = { ...positions[index], [axis]: input.valueAsNumber };
          config.positions = positions;
          scheduleRefresh();
        });
        label.append(input);
        row.append(label);
        inputs[axis] = input;
      }
      spacerInputs.append(row);
      return inputs;
    });
  }

  traySpacerPositions(config).forEach((point, index) => {
    for (const axis of ['x', 'y']) {
      const input = positionInputs[index][axis];
      if (document.activeElement !== input) input.value = Number.isFinite(point[axis]) ? point[axis] : '';
    }
  });
}

function makeControl(key, definition) {
  const [label, min, max, step, unit = 'mm'] = definition;
  const row = document.createElement('div');
  row.className = 'control';
  row.innerHTML = `
    <label for="${key}">${label}</label>
    <input type="range" min="${min}" max="${max}" step="${step}"
      aria-label="${label} slider${unit ? " (" + unit + ")" : ""}">
    <span class="value">
      <input id="${key}" type="number" min="${min}" max="${max}" step="any"
        inputmode="decimal" aria-describedby="${key}-unit">
      <span class="unit" id="${key}-unit">${unit}</span>
    </span>`;
  const slider = row.querySelector('input[type="range"]');
  const number = row.querySelector('input[type="number"]');
  slider.value = number.value = config[key];
  controls.set(key, { row, slider, number });

  slider.addEventListener('input', () => {
    number.value = slider.value;
    config[key] = slider.valueAsNumber;
    scheduleRefresh();
  });
  number.addEventListener('input', () => {
    config[key] = Math.round(number.valueAsNumber * 100) / 100;
    if (Number.isFinite(config[key])) slider.value = config[key];
    scheduleRefresh();
  });
  number.addEventListener('change', () => {
    if (Number.isFinite(config[key])) number.value = config[key];
  });
  return row;
}

function showDesign(moveFocus = true) {
  cancelAnimationFrame(frame);
  flatView = false;
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  const requested = location.hash.slice(1);
  mode = Object.hasOwn(editors, requested) ? requested : undefined;
  menu.hidden = Boolean(mode);
  editor.hidden = download.hidden = !mode;
  if (!mode) {
    mesh = undefined;
    if (moveFocus) document.querySelector('#menu-title').focus();
    return;
  }

  const type = editors[mode];
  config = states.get(mode);
  title.textContent = type.title;
  match.hidden = mode === 'drainage';
  match.textContent = mode === 'tray' ? 'Match a pot' : 'Match a tray';
  companion = undefined;
  if (pairedPot && (mode === pairedPot || mode === 'tray')) {
    const id = mode === 'tray' ? pairedPot : 'tray';
    companion = { id };
    try {
      companion.mesh = editors[id].build(states.get(id));
    } catch {
      // An unfinished edit in the other part must not block this one.
    }
    switchPart.href = '#' + id;
    switchPart.textContent = 'Edit ' + editors[id].title.toLowerCase() + ' →';
    together.disabled = !companion.mesh || !preview;
  }
  pair.hidden = !companion;
  document.querySelector('#download-part').textContent = companion ? (mode === 'tray' ? 'tray ' : 'pot ') : '';
  expert.open = false;
  presets.load(mode, config, type.defaults);
  settingsPanel.scrollTop = 0;
  preview?.setView(type.view ?? 'orbit');
  loadControls();
  if (moveFocus) title.focus();
}

function loadControls() {
  const type = editors[mode];
  form.elements.shape.value = config.shape;
  shapeOptions.hidden = Boolean(type.roundOnly);
  controls.clear();
  parameters.replaceChildren();
  const air = mode === 'air-pruning';
  const auto = automatic(config);
  const legacy = document.querySelector('#legacy-controls');
  const flatSettings = document.querySelector('#flat-settings');
  const preset = document.querySelector('#presets');
  const decor = document.querySelector('#decoration');
  legacy.replaceChildren(flatSettings);
  if (auto) {
    expert.append(zip);
    zip.hidden = !companion;
  } else {
    pair.append(zip);
    zip.hidden = false;
  }
  if (air) expert.append(preset);
  else form.prepend(preset);
  parameters.after(decor);
  expert.hidden = !air;
  document.querySelector('#substrate-options').hidden = !auto;
  document.querySelector('#air-print').hidden = !auto;
  document.querySelector('#legacy-note').hidden = !air || auto;
  document.querySelector('#format').textContent = auto ? '3MF' : 'STL';
  printer.hidden = auto;
  if (auto) form.elements.grade.value = config.substrate;
  if (air && !auto) {
    config.tolerance ??= flatDefaults.tolerance;
    config.infillDensity ??= flatDefaults.infillDensity;
    document.querySelector('#tolerance-control').replaceChildren(makeControl('tolerance', toleranceSetting));
    document.querySelector('#infill-control').replaceChildren(makeControl('infillDensity', ['Infill density', 1, 99, 1, '%']));
  }
  for (const [name, keys] of Object.entries(type.groups)) {
    if (auto && keys !== dimensionKeys) continue;
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    const container = document.createElement('div');
    container.className = 'controls';
    legend.textContent = name;
    if (keys.includes('holeSpacing')) {
      const hint = document.createElement('p');
      hint.className = 'setting-hint';
      hint.textContent = 'Hole spacing is measured centre to centre.';
      container.append(hint);
    }
    for (const key of keys) container.append(makeControl(key, auto ? airSettings[key] : type.settings[key]));
    fieldset.append(legend, container);
    (air && keys !== dimensionKeys ? legacy : parameters).append(fieldset);
  }
  positionInputs = [];
  spacerInputs.replaceChildren();
  spacerFieldset.hidden = true;
  finishOptions.hidden = mode !== 'ceramic';
  if (mode === 'ceramic') finish.value = config.finish;
  decor.hidden = mode === 'drainage' || auto;
  if (air && !auto) legacy.append(decor);
  if (mode !== 'drainage' && !auto) {
    pattern.value = config.pattern;
    lettering.value = config.lettering;
    document.querySelector('#engraving-hint').textContent = (mode === 'air-pruning'
      ? 'Carved into the top rim. Increase rim depth for larger letters.'
      : 'Carved into the outer wall.') + ' Use Front view to check the lettering.';
    document.querySelector('#engraving-controls').replaceChildren(
      ...['spacing', 'textHeight', 'depth'].map(key => makeControl(key, type.settings[key])),
    );
  }
  refresh();
}

pattern.addEventListener('change', () => {
  config.pattern = pattern.value;
  scheduleRefresh();
});
lettering.addEventListener('input', () => {
  config.lettering = lettering.value;
  scheduleRefresh();
});
form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('change', event => {
  if (event.target.name === 'shape') config.shape = event.target.value;
  else if (event.target.name === 'grade') config.substrate = event.target.value;
  else if (event.target.name === 'finish') config.finish = event.target.value;
  else return;
  scheduleRefresh();
});

document.querySelector('#convert').addEventListener('click', () => {
  config.substrate = 'medium';
  expert.open = false;
  presets.edited();
  loadControls();
});

document.querySelector('#reset').addEventListener('click', () => {
  Object.assign(config, editors[mode].defaults);
  presets.edited();
  preview?.setView(editors[mode].view ?? 'orbit');
  loadControls();
});

for (const button of cameraButtons) {
  button.addEventListener('click', () => preview?.setView(button.dataset.view));
}
document.querySelector('#zoom-in').addEventListener('click', () => preview?.zoomBy(1.16));
document.querySelector('#zoom-out').addEventListener('click', () => preview?.zoomBy(1 / 1.16));

const matchDialog = document.querySelector('#match-dialog');
const potType = document.querySelector('#pot-type');
const matchPreset = document.querySelector('#match-preset');
const gapInput = document.querySelector('#gap');
const result = document.querySelector('#match-result');
const matchFit = document.querySelector('#match-fit');
const applyMatch = document.querySelector('#apply-match');
let target;
let candidate;
let lastGap = 3;

function calculateMatch() {
  applyMatch.disabled = true;
  matchFit.hidden = true;
  result.classList.add('warning');
  const gap = gapInput.valueAsNumber;
  if (!gapInput.validity.valid) {
    result.textContent = 'Enter a gap from 0 to 200 mm with up to two decimals.';
    return;
  }
  try {
    const type = editors[target];
    const start = matchPreset.value
      ? presetConfig(target, matchPreset.value, type.defaults, type.defaults)
      : states.get(target);
    candidate = target === 'tray' ? matchTray(config, start, gap) : matchPot(config, start, gap);
    const built = type.build(candidate);
    if (automatic(candidate)) {
      const project = airPlan(built, prefs);
      const large = Boolean(project.oversized.length);
      matchFit.classList.toggle('warning', large);
      matchFit.textContent = large ? 'Too large for this printer' : built.parts ? fitSummary(project) : '1 plate';
      matchFit.hidden = false;
    } else if (bed) {
      const fit = built.parts ? fitSummary(planPlates(built.parts, bed)) : bedFit(built.bounds, bed);
      matchFit.classList.toggle('warning', fit.includes('too '));
      matchFit.textContent = (target === 'tray' ? 'Tray ' : 'Pot ') + fit + ' · ' + bed.join(' × ') + ' mm printer';
      matchFit.hidden = false;
    }
    result.textContent = type.title + ' · ' + sizeLabel(built.bounds, candidate.shape === 'round');
    result.classList.remove('warning');
    applyMatch.disabled = false;
  } catch (error) {
    result.textContent = error.message;
  }
}

function selectTarget() {
  target = mode === 'tray' ? potType.value : 'tray';
  presetOptions(matchPreset, target, true);
  calculateMatch();
  // Only choose a fallback when opening the dialog or changing pot type.
  // Keep explicit preset and gap edits intact, even if they cannot fit.
  if (applyMatch.disabled && gapInput.validity.valid) {
    matchPreset.value = 'defaults';
    calculateMatch();
    if (applyMatch.disabled && target !== 'tray') {
      matchPreset.value = target === 'ceramic' ? 'style:Small straight pot' : 'style:Flush rim';
      calculateMatch();
    }
  }
}

match.addEventListener('click', () => {
  gapInput.value = lastGap;
  document.querySelector('#match-title').textContent = match.textContent;
  document.querySelector('#pot-kind').hidden = mode !== 'tray';
  if (pairedPot) potType.value = pairedPot;
  applyMatch.textContent = mode === 'tray' ? 'Open pot' : 'Open tray';
  document.querySelector('#match-note').textContent = mode === 'tray'
    ? 'Opening the pot replaces its current design. You can resize it without changing the tray.'
    : 'Opening the tray replaces its current design. You can resize it without changing the pot.';
  selectTarget();
  matchDialog.showModal();
});
potType.addEventListener('change', selectTarget);
matchPreset.addEventListener('change', calculateMatch);
gapInput.addEventListener('input', calculateMatch);
document.querySelector('#match-form').addEventListener('submit', event => {
  event.preventDefault();
  if (applyMatch.disabled) return;
  lastGap = gapInput.valueAsNumber;
  states.set(target, candidate);
  pairedPot = mode === 'tray' ? target : mode;
  together.checked = true;
  matchDialog.close();
  location.hash = target;
});
together.addEventListener('change', () => updatePreview());
for (const cancel of document.querySelectorAll('[data-cancel]')) {
  cancel.addEventListener('click', () => cancel.closest('dialog').close());
}

function stlFile(id, model, suffix = '') {
  const state = states.get(id);
  const footprint = state.shape === 'round' ? 'd' + state.diameter : state.width + 'x' + state.length;
  if (automatic(state)) suffix = '-' + state.substrate + suffix;
  else if (id === 'air-pruning' && state.shape === 'rectangle' && state.flatPrint && state.slicerMesh) {
    suffix = '-slicer' + suffix;
  }
  const name = editors[id].name + '-' + footprint + 'x' + state.height + 'mm' + suffix + '.stl';
  return { name, data: binaryStl(model.vertices) };
}

function downloadFile(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function stlFiles(id, model) {
  return model.parts ? model.parts.map(p => stlFile(id, p, '-' + p.id)) : [stlFile(id, model)];
}

function downloadStl(model, suffix) {
  const { name, data } = stlFile(mode, model, suffix);
  downloadFile(name, new Blob([data], { type: 'model/stl' }));
}

async function exportAutomatic(name) {
  if (exporting) return;
  exporting = true;
  download.disabled = true;
  download.setAttribute('aria-busy', 'true');
  const format = document.querySelector('#format');
  format.textContent = '3MF…';
  const snapshot = projectPlan;
  let worker;
  try {
    let file;
    try {
      file = await new Promise((resolve, reject) => {
        worker = new Worker(new URL('./air-export.mjs', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.file);
        worker.onerror = reject;
        worker.postMessage({ config, prefs });
      });
    } catch {
      // Some static hosts disallow module workers.
      file = await airProject(snapshot);
    }
    downloadFile(name, file);
  } catch (error) {
    validation.textContent = 'Could not create the print project. ' + error.message;
    validation.hidden = false;
  } finally {
    worker?.terminate();
    exporting = false;
    download.removeAttribute('aria-busy');
    if (automatic(config)) {
      format.textContent = '3MF';
      download.disabled = !projectPlan || !mesh;
    }
  }
}

function downloadProject() {
  if (!projectPlan) return;
  if (automatic(config)) {
    const span = mesh.parts ? config.width + 'x' + config.length : 'd' + config.diameter;
    const name = ['air-pot',span+'x'+config.height+'mm',config.substrate,prefs.machine,prefs.material].join('-');
    exportAutomatic(name + '.3mf');
    return;
  }
  const { width, length, height } = config;
  downloadFile(`air-pruning-pot-${width}x${length}x${height}mm-A1-${projectPlan.density}pct.3mf`, bambuProject(projectPlan));
}
bambuDownload.addEventListener('click', downloadProject);

function showFlatExport(modifiers = false) {
  const files = document.querySelector('#flat-files');
  const note = document.querySelector('#flat-note');
  const { plates, oversized } = plan;
  const fields = mesh.parts.filter(p => p.modifier);
  document.querySelector('#export-kind').hidden = !fields.length;
  document.querySelector('#modifier-hint').hidden = !modifiers;
  exportParts.setAttribute('aria-pressed', String(!modifiers));
  exportModifiers.setAttribute('aria-pressed', String(modifiers));
  files.replaceChildren();
  note.classList.toggle('warning', Boolean(oversized.length));
  note.textContent = oversized.length
    ? 'Too large for this printer: ' + oversized.map(p => p.label).join(', ') + '.'
    : bed || automatic(config) ? fitSummary(plan) + ' with 5 mm between parts. Check brim space in your slicer.'
      : 'Set printer size below the preview to group parts onto plates. All parts lie flat with grooves facing up.';
  function entry(title, detail, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = title;
    const info = document.createElement('span');
    info.textContent = detail;
    button.append(info);
    button.addEventListener('click', action);
    files.append(button);
  }
  if (modifiers) {
    entry('All modifiers · ZIP', '5 separate STLs', () => downloadFile('flat-print-modifiers.zip',
      zipFiles(fields.map(p => stlFile(mode, p.modifier, '-' + p.id + '-modifier')))));
  } else {
    if (projectPlan && !automatic(config)) entry('Bambu Studio · 3MF', 'A1 · ' + projectPlan.density + '% mesh · ' + fitSummary(projectPlan), downloadProject);
    entry('All parts · ZIP', '6 separate STLs', () =>
      downloadFile(fields.length ? 'flat-print-slicer.zip' : 'flat-print.zip', zipFiles(stlFiles(mode, mesh))));
  }
  const target = part => modifiers ? part.modifier : part;
  function stlEntry(title, suffix, detail, build) {
    entry(title + (modifiers ? ' modifier · STL' : ' · STL'), detail,
      () => downloadStl(target(build()), suffix + (modifiers ? '-modifier' : '')));
  }
  const all = flatLayout(mesh.parts);
  stlEntry(modifiers ? 'Flat layout' : 'All parts', '-flat', sizeLabel(target(all).bounds), () => all);
  if (!oversized.length) plates.forEach((plate, i) => {
    const labels = plate.filter(p => target(p.part)).map(p => p.part.label);
    if (!labels.length) return;
    stlEntry('Plate ' + (i + 1), '-plate-' + (i + 1), labels.join(', '), () => flatLayout(mesh.parts, plate));
  });
  for (const p of modifiers ? fields : mesh.parts) {
    stlEntry(p.label, '-' + p.id, sizeLabel(target(p).bounds), () => p);
  }
  if (!flatExport.open) flatExport.showModal();
}

exportParts.addEventListener('click', () => showFlatExport());
exportModifiers.addEventListener('click', () => showFlatExport(true));

function exportStl() {
  if (!mesh) return;
  if (mesh.parts) showFlatExport();
  else downloadStl(mesh);
}
airStl.addEventListener('click', exportStl);
download.addEventListener('click', () => automatic(config) ? downloadProject() : exportStl());
zip.addEventListener('click', () => {
  if (!mesh || !companion?.mesh) return;
  downloadFile('bonsai-set.zip', zipFiles([...stlFiles(mode, mesh), ...stlFiles(companion.id, companion.mesh)]));
});

const printerDialog = document.querySelector('#printer-dialog');
const printerForm = document.querySelector('#printer-form');
const printerInputs = [...printerForm.querySelectorAll('input')];
const printerKey = 'bonsai-pot-studio.printer.v1';
let bed;
try {
  const saved = JSON.parse(localStorage.getItem(printerKey));
  if (Array.isArray(saved) && saved.length === 3 && saved.every(n => Number.isFinite(n) && n > 0)) bed = saved;
} catch {
  // Printer checks can still run in memory.
}

function activeParts() {
  return companion ? [{ id: mode, mesh }, companion] : [{ id: mode, mesh }];
}

function updatePrintInfo() {
  const parts = activeParts().filter(item => item.mesh);
  const pot = parts.find(({ id }) => id === 'ceramic' || id === 'air-pruning');
  soil.hidden = !pot;
  if (pot) {
    const spec = pot.mesh.spec;
    const litres = soilLitres(spec ? { ...spec, height: spec.height - (pot.mesh.parts ? 3 : 0) } : states.get(pot.id));
    soil.textContent = 'Soil ≈ ' + (litres < 1 ? Math.round(litres * 1000) + ' ml' : numberFormat.format(litres) + ' L');
  }
  const checks = bed ? parts.map(({ id, mesh }) => {
    if (mesh.parts) return fitSummary(id === mode && !mesh.spec ? plan : planPlates(mesh.parts, bed));
    const label = id === 'tray' ? 'Tray' : id === 'drainage' ? 'Screen' : 'Pot';
    return label + ' ' + bedFit(mesh.bounds, bed);
  }) : [];
  printer.classList.toggle('warning', checks.some(check => check.includes('too ')));
  printer.textContent = checks.length ? checks.join(' · ') : bed ? 'Printer size' : 'Set printer size';
  printer.title = bed ? 'Build volume ' + bed.join(' × ') + ' mm · Change printer size' : 'Set printer size';
}

function setBed(value) {
  bed = value;
  try {
    if (bed) localStorage.setItem(printerKey, JSON.stringify(bed));
    else localStorage.removeItem(printerKey);
  } catch {
    // This browser may disallow storage.
  }
  printerDialog.close();
  if (mesh?.parts) {
    updatePlates();
    updatePreview();
  }
  updatePrintInfo();
}

printer.addEventListener('click', () => {
  printerInputs.forEach((input, i) => input.value = bed?.[i] ?? '');
  document.querySelector('#forget-printer').hidden = !bed;
  printerDialog.showModal();
});
printerForm.addEventListener('submit', event => {
  event.preventDefault();
  setBed(printerInputs.map(input => input.valueAsNumber));
});
document.querySelector('#forget-printer').addEventListener('click', () => setBed(undefined));

setupLibrary({
  current() {
    if (!mode || !mesh || (companion && !companion.mesh)) return '';
    return companion ? 'Save this pot and tray together.' : 'Save the current design.';
  },
  capture() {
    const parts = activeParts();
    let thumbnail;
    if (preview) {
      try {
        updatePreview(true, false);
        thumbnail = preview.thumbnail();
      } finally {
        updatePreview();
      }
    } else {
      thumbnail = outlineThumbnail(parts.map(({ id, mesh }) => ({
        bounds: mesh.bounds, shape: states.get(id).shape, color: part(id, mesh, 0).color,
      })));
    }
    const summary = parts.map(({ id, mesh }) => editors[id].title + ' · ' +
      sizeLabel(mesh.bounds, states.get(id).shape === 'round')).join('\n');
    return {
      mode, thumbnail, summary, gap: lastGap,
      designs: Object.fromEntries(parts.map(({ id }) => [id, states.get(id)])),
    };
  },
  restore(project) {
    const designs = Object.entries(project.designs);
    // Validate all saved parts before replacing any work in progress.
    for (const [id, state] of designs) editors[id].build(state);
    for (const [id, state] of designs) states.set(id, state);
    pairedPot = designs.length === 2 ? designs.find(([id]) => id !== 'tray')[0] : undefined;
    lastGap = project.gap;
    together.checked = true;
    if (mode === project.mode) showDesign();
    else location.hash = project.mode;
  },
});

window.addEventListener('hashchange', () => showDesign());
showDesign(false);
