const key = 'bonsai-pot-studio.projects.v1';

function read() {
  return new Map(JSON.parse(localStorage.getItem(key) || '[]'));
}

function write(projects) {
  localStorage.setItem(key, JSON.stringify([...projects]));
}

export function setupLibrary({ current, capture, restore }) {
  const dialog = document.querySelector('#library');
  const form = document.querySelector('#library-form');
  const list = document.querySelector('#project-list');
  const input = document.querySelector('#project-name');
  const submit = document.querySelector('#save-project');
  const message = document.querySelector('#library-message');
  const hint = document.querySelector('#project-hint');
  let projects;

  function updateAction() {
    const name = input.value.trim();
    submit.disabled = !name;
    submit.textContent = projects.has(name) ? 'Replace project' : 'Save project';
  }

  function populate() {
    list.replaceChildren();
    try {
      projects = read();
    } catch {
      input.disabled = submit.disabled = true;
      message.textContent = 'Projects require access to browser storage.';
      return;
    }
    message.textContent = projects.size ? '' : 'No saved projects yet.';
    updateAction();
    for (const [name, project] of [...projects].reverse()) {
      const row = document.createElement('article');
      const open = document.createElement('button');
      open.type = 'button';
      const image = document.createElement('img');
      image.alt = '';
      image.src = project.thumbnail;
      const title = document.createElement('strong');
      title.textContent = name;
      const summary = document.createElement('span');
      summary.textContent = project.summary;
      open.append(image, title, summary);
      open.addEventListener('click', () => {
        try {
          restore(project);
          dialog.close();
        } catch {
          message.textContent = 'Could not open this project. Its settings may be incompatible.';
        }
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'reset';
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', 'Delete ' + name);
      remove.addEventListener('click', () => {
        if (!confirm('Delete the saved project “' + name + '”?')) return;
        try {
          const latest = read();
          latest.delete(name);
          write(latest);
          populate();
        } catch {
          message.textContent = 'Could not delete the project.';
        }
      });
      row.append(open, remove);
      list.append(row);
    }
  }

  document.querySelector('#projects').addEventListener('click', () => {
    const state = current();
    hint.textContent = state + ' Projects are stored in this browser. Opening one replaces the corresponding editor settings.';
    document.querySelector('#project-save').hidden = input.disabled = !state;
    input.value = '';
    populate();
    dialog.showModal();
  });
  input.addEventListener('input', updateAction);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name || !current()) return;
    try {
      const latest = read();
      if (latest.has(name) && !confirm('Replace the saved project “' + name + '”?')) return;
      latest.delete(name);
      latest.set(name, capture());
      write(latest);
      input.value = '';
      populate();
      message.textContent = 'Saved “' + name + '”.';
    } catch {
      message.textContent = 'Could not save. Check your browser storage and available space.';
    }
  });
}

// Keep a recognizable plan view even on devices without WebGL.
export function outlineThumbnail(configs) {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  ctx.translate(180, 120);
  const scale = Math.min(...configs.map(({ bounds: [w, h] }) => Math.min(300 / w, 195 / h)));
  for (const { bounds: [w, h], shape, color } of configs) {
    ctx.beginPath();
    if (shape === 'round') ctx.arc(0, 0, w * scale / 2, 0, Math.PI * 2);
    else ctx.rect(-w * scale / 2, -h * scale / 2, w * scale, h * scale);
    ctx.strokeStyle = 'rgb(' + color.map(c => Math.round(c * 255)).join(',') + ')';
    ctx.lineWidth = 8;
    ctx.stroke();
  }
  return canvas.toDataURL();
}
