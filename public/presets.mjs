// Built-ins change only the listed settings. A named preset captures the
// entire design, including its footprint and any custom spacer positions.
export const styles = {
  'air-pruning': {
    'Fine mesh': { substrate: null, cell: 5, bar: 1.6 },
    'Open mesh': { substrate: null, cell: 12, bar: 2.4 },
    'Flush rim': { substrate: null, lip: 0 },
  },
  ceramic: {
    'Straight walls': { taper: 0, curve: 0, lip: 0 },
    'Gentle flare': { taper: 5, curve: 30, lip: 2 },
    'Rounded bowl': { taper: 14, curve: 100, lip: 3 },
    'Small straight pot': { taper: 0, curve: 0, lip: 0, height: 28, wall: 2, drain: 10, wireMargin: 2, wireDiameter: 2 },
  },
  tray: {
    'Low profile': { height: 9, base: 2, spacers: 0, positions: [] },
    'Deep tray': { height: 28, base: 3, spacers: 0, positions: [] },
    'Four spacers': { spacers: 4, spacerHeight: 4, spacerDiameter: 10, positions: [] },
  },
  drainage: {
    'Fine screen': { holeDiameter: 1.5, holeSpacing: 2.2, borderWidth: 1 },
    'Open screen': { holeDiameter: 3.5, holeSpacing: 4.5, borderWidth: 1.5 },
  },
};

const storageKey = mode => 'bonsai-pot-studio.presets.v1.' + mode;

export function readPresets(mode) {
  const entries = JSON.parse(localStorage.getItem(storageKey(mode)) ?? '[]');
  return new Map(entries);
}

export function writePresets(mode, presets) {
  localStorage.setItem(storageKey(mode), JSON.stringify([...presets]));
}

function optionGroup(label, entries, prefix) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const name of entries) group.append(new Option(name, prefix + name));
  return group;
}

export function presetOptions(select, mode, matching = false) {
  const current = new Option(matching ? 'Current settings' : 'Custom', '');
  current.disabled = !matching;
  select.replaceChildren(current);
  if (matching) select.append(new Option('Studio defaults', 'defaults'));
  const label = mode === 'air-pruning' ? 'Original designs' : 'Styles';
  select.append(optionGroup(label, Object.keys(styles[mode]), 'style:'));
  select.value = '';
  try {
    const presets = readPresets(mode);
    if (presets.size) select.append(optionGroup('Saved designs', presets.keys(), 'saved:'));
    return true;
  } catch {
    return false;
  }
}

export function presetConfig(mode, value, current, defaults) {
  if (value === 'defaults') return { ...defaults };
  if (value.startsWith('style:')) return { ...current, ...styles[mode][value.slice(6)] };
  if (!value) return { ...current };
  const saved = readPresets(mode).get(value.slice(6));
  if (!saved) throw new Error('This preset is no longer available.');
  // A v1 preset must not inherit the automatic substrate flag.
  return { ...defaults, ...saved, ...(mode === 'air-pruning' ? { substrate: saved.substrate ?? null } : {}) };
}

export function setupPresets(apply) {
  const select = document.querySelector('#preset');
  const save = document.querySelector('#save');
  const remove = document.querySelector('#delete');
  const dialog = document.querySelector('#save-dialog');
  const name = document.querySelector('#preset-name');
  const note = document.querySelector('#save-note');
  const submit = document.querySelector('#save-preset');
  const error = document.querySelector('#storage-error');
  let mode, config, defaults;

  function populate(value = '') {
    error.hidden = presetOptions(select, mode);
    select.value = value;
    remove.hidden = !value.startsWith('saved:');
  }

  select.addEventListener('change', () => {
    try {
      const next = presetConfig(mode, select.value, config, defaults);
      Object.assign(config, next);
      remove.hidden = !select.value.startsWith('saved:');
      apply();
    } catch {
      populate();
      error.hidden = false;
    }
  });

  function checkName() {
    const key = name.value.trim();
    submit.disabled = !key;
    try {
      const replace = readPresets(mode).has(key);
      submit.textContent = replace ? 'Replace preset' : 'Save preset';
      note.textContent = replace ? 'This will replace the saved design with the same name.' : '';
    } catch {
      note.textContent = 'Browser storage is unavailable.';
      submit.disabled = true;
    }
  }

  save.addEventListener('click', () => {
    name.value = select.value.startsWith('saved:') ? select.value.slice(6) : '';
    checkName();
    dialog.showModal();
    name.select();
  });
  name.addEventListener('input', checkName);
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const key = name.value.trim();
    if (!key) return;
    try {
      const presets = readPresets(mode);
      presets.set(key, config);
      writePresets(mode, presets);
      populate('saved:' + key);
      dialog.close();
    } catch {
      note.textContent = 'Could not save this preset. Check the available browser storage.';
    }
  });

  remove.addEventListener('click', () => {
    const key = select.value.slice(6);
    if (!confirm('Delete “' + key + '” from your saved presets?')) return;
    try {
      const presets = readPresets(mode);
      presets.delete(key);
      writePresets(mode, presets);
      populate();
    } catch {
      error.hidden = false;
    }
  });

  return {
    load(id, state, initial) {
      mode = id;
      config = state;
      defaults = initial;
      populate();
    },
    edited() {
      select.value = '';
      remove.hidden = true;
    },
    setValid(valid) {
      save.disabled = !valid || !error.hidden;
    },
  };
}
