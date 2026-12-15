import { binaryStl, defaults, potMesh, settings } from './pot.mjs';
import { createPreview } from './preview.mjs';

const form = document.querySelector('#settings');
const download = document.querySelector('#download');
const validation = document.querySelector('#validation');
const dimensions = document.querySelector('#dimensions');
const message = document.querySelector('#preview-message');
const cameraButtons = document.querySelectorAll('[data-view]');
const zoomButtons = document.querySelectorAll('.zoom-controls button');
const config = { ...defaults };
const controls = new Map();
const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

let mesh;
let preview;
let frame;

try {
  preview = createPreview(document.querySelector('#viewport'), view => {
    for (const button of cameraButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
} catch {
  for (const button of [...cameraButtons, ...zoomButtons]) button.disabled = true;
}

function refresh() {
  const round = config.shape === 'round';
  for (const key of ['diameter', 'width', 'length']) {
    controls.get(key).row.hidden = round ? key !== 'diameter' : key === 'diameter';
  }

  try {
    mesh = potMesh(config);
    validation.hidden = true;
  } catch (error) {
    mesh = undefined;
    validation.textContent = error.message;
    validation.hidden = false;
  }

  preview?.setMesh(mesh);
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
  dimensions.title = 'Overall dimensions, including top rim';
}

function scheduleRefresh() {
  download.disabled = true;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(refresh);
}

const groups = {
  dimensions: ['diameter', 'width', 'length', 'height'],
  mesh: ['cell', 'bar', 'wall', 'base'],
  rim: ['rim', 'lip'],
};

for (const [group, keys] of Object.entries(groups)) {
  const container = document.querySelector('#' + group + '-controls');
  for (const key of keys) {
    const [label, min, max, step] = settings[key];
    const row = document.createElement('div');
    row.className = 'control';
    row.innerHTML = `
      <label for="${key}">${label}</label>
      <input type="range" min="${min}" max="${max}" step="${step}"
        aria-label="${label} slider in millimeters">
      <span class="value">
        <input id="${key}" type="number" min="${min}" max="${max}" step="any"
          inputmode="decimal" aria-describedby="${key}-unit">
        <span class="unit" id="${key}-unit">mm</span>
      </span>`;
    const slider = row.querySelector('input[type="range"]');
    const number = row.querySelector('input[type="number"]');
    slider.value = number.value = config[key];
    controls.set(key, { row, slider, number });
    container.append(row);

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
  }
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('change', event => {
  if (event.target.name === 'shape') {
    config.shape = event.target.value;
    scheduleRefresh();
  }
});

document.querySelector('#reset').addEventListener('click', () => {
  Object.assign(config, defaults);
  form.elements.shape.value = defaults.shape;
  for (const [key, { slider, number }] of controls) slider.value = number.value = defaults[key];
  preview?.setView('orbit');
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
  link.download = 'air-pruning-pot-' + footprint + 'x' + config.height + 'mm.stl';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});

refresh();
