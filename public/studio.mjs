import { binaryStl, defaults, potMesh, settings } from './pot.mjs';
import { solidDefaults, solidMesh, solidSettings, traySpacerPositions } from './solid.mjs';
import { drainageScreen, screenDefaults, screenSettings } from './drainage.mjs';
import { createPreview } from './preview.mjs';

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

const dimensionKeys = ['diameter', 'width', 'length', 'height'];
const editors = {
  'air-pruning': {
    title: 'Air-pruning pot', name: 'air-pruning-pot', defaults, settings, build: potMesh,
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

try {
  preview = createPreview(document.querySelector('#viewport'), view => {
    for (const button of cameraButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
} catch {
  for (const button of [...cameraButtons, ...zoomButtons]) button.disabled = true;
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

  try {
    mesh = editors[mode].build(config);
    validation.hidden = true;
  } catch (error) {
    mesh = undefined;
    validation.textContent = error.message;
    validation.hidden = false;
  }

  const style = mode === 'ceramic' ? finishes[config.finish] : {
    color: mode === 'tray' ? [0.42, 0.52, 0.56] : [0.36, 0.48, 0.37], sheen: 0,
  };
  preview?.setMesh(mesh, style.color, style.sheen);
  download.disabled = !mesh;
  message.textContent = preview
    ? 'Adjust the settings to update the preview.'
    : '3D preview requires WebGL. STL export is still available.';
  message.hidden = Boolean(preview && mesh);
  if (!mesh) {
    dimensions.textContent = '';
    return;
  }
  const [width, length, height] = mesh.bounds.map(value => numberFormat.format(value));
  dimensions.textContent = round
    ? 'Ø ' + width + ' × ' + height + ' mm'
    : width + ' × ' + length + ' × ' + height + ' mm';
  dimensions.title = 'Overall dimensions';
}

function scheduleRefresh() {
  download.disabled = true;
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
    config[key] = number.valueAsNumber;
    if (Number.isFinite(config[key])) slider.value = config[key];
    scheduleRefresh();
  });
  number.addEventListener('change', () => {
    if (Number.isFinite(config[key])) {
      config[key] = Math.round(config[key] * 100) / 100;
      number.value = config[key];
      scheduleRefresh();
    }
  });
  return row;
}

function showDesign(moveFocus = true) {
  cancelAnimationFrame(frame);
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
  form.elements.shape.value = config.shape;
  shapeOptions.hidden = Boolean(type.roundOnly);
  controls.clear();
  parameters.replaceChildren();
  for (const [name, keys] of Object.entries(type.groups)) {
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
    for (const key of keys) container.append(makeControl(key, type.settings[key]));
    fieldset.append(legend, container);
    parameters.append(fieldset);
  }
  positionInputs = [];
  spacerInputs.replaceChildren();
  spacerFieldset.hidden = true;
  finishOptions.hidden = mode !== 'ceramic';
  if (mode === 'ceramic') finish.value = config.finish;
  preview?.setView(editors[mode].view ?? 'orbit');
  refresh();
  if (moveFocus) title.focus();
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('change', event => {
  if (event.target.name === 'shape') config.shape = event.target.value;
  else if (event.target.name === 'finish') config.finish = event.target.value;
  else return;
  scheduleRefresh();
});

document.querySelector('#reset').addEventListener('click', () => {
  Object.assign(config, editors[mode].defaults);
  form.elements.shape.value = config.shape;
  if (mode === 'ceramic') finish.value = config.finish;
  for (const [key, { slider, number }] of controls) slider.value = number.value = config[key];
  preview?.setView(editors[mode].view ?? 'orbit');
  scheduleRefresh();
});

for (const button of cameraButtons) {
  button.addEventListener('click', () => preview?.setView(button.dataset.view));
}
document.querySelector('#zoom-in').addEventListener('click', () => preview?.zoomBy(1.16));
document.querySelector('#zoom-out').addEventListener('click', () => preview?.zoomBy(1 / 1.16));

download.addEventListener('click', () => {
  if (!mesh) return;
  const blob = new Blob([binaryStl(mesh.vertices)], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const footprint = config.shape === 'round' ? 'd' + config.diameter : config.width + 'x' + config.length;
  link.download = editors[mode].name + '-' + footprint + 'x' + config.height + 'mm.stl';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});

window.addEventListener('hashchange', () => showDesign());
showDesign(false);
