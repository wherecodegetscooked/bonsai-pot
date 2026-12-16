const vertexSource = `
  attribute vec3 position;
  attribute vec3 normal;
  uniform mediump vec3 toward;
  uniform vec3 right, up, scale;
  uniform float center, lift;
  varying mediump vec3 surfaceNormal, world;

  void main() {
    vec3 p = position + vec3(0.0, 0.0, lift - center);
    vec3 view = vec3(dot(p, right), dot(p, up), -dot(p, toward));
    gl_Position = vec4(view * scale, 1.0);
    world = position;
    surfaceNormal = normal;
  }
`;

const fragmentSource = `
  precision mediump float;
  uniform bool grid;
  uniform float gridSize;
  uniform vec3 finish;
  uniform float sheen;
  uniform mediump vec3 toward;
  varying mediump vec3 surfaceNormal, world;

  void main() {
    if (grid) {
      float fade = 1.0 - smoothstep(0.18, 0.73, length(world.xy) / gridSize);
      gl_FragColor = vec4(0.38, 0.46, 0.38, 0.28 * fade);
    } else {
      vec3 n = normalize(surfaceNormal);
      float key = max(0.0, dot(n, normalize(vec3(0.25, -0.7, 0.95))));
      float fill = max(0.0, dot(n, normalize(vec3(-0.5, 0.8, 0.4))));
      vec3 halfway = normalize(normalize(vec3(0.25, -0.7, 0.95)) + toward);
      float highlight = sheen * pow(max(0.0, dot(n, halfway)), 16.0);
      gl_FragColor = vec4(finish * (0.64 + 0.50 * key + 0.14 * fill) + highlight, 1.0);
    }
  }
`;

function makeProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function gridVertices(size, height) {
  const vertices = [];
  const edge = size * 0.75;
  const z = -height * 0.045;
  for (let step = -12; step <= 12; step++) {
    const spot = edge * step / 12;
    vertices.push(
      spot, -edge, z, 0, 0, 1, spot, edge, z, 0, 0, 1,
      -edge, spot, z, 0, 0, 1, edge, spot, z, 0, 0, 1,
    );
  }
  return new Float32Array(vertices);
}

const views = {
  orbit: [-0.99, 0.63],
  top: [-Math.PI / 2, Math.PI / 2],
  front: [-Math.PI / 2, 0],
};

export function createPreview(canvas, viewChanged) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) throw new Error('WebGL is unavailable.');
  const program = makeProgram(gl);
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const meshBuffer = gl.createBuffer();
  const companionBuffer = gl.createBuffer();
  const gridBuffer = gl.createBuffer();
  const position = gl.getAttribLocation(program, 'position');
  const normal = gl.getAttribLocation(program, 'normal');
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(normal);
  const uniforms = Object.fromEntries(
    ['right', 'up', 'toward', 'scale', 'center', 'lift', 'grid', 'gridSize', 'finish', 'sheen']
      .map(name => [name, gl.getUniformLocation(program, name)]),
  );

  let [azimuth, elevation] = views.orbit;
  let zoom = 1;
  let bounds = [1, 1, 1];
  let gridCount = 0;
  let pointer;
  let current;
  let companion;

  function drawBuffer(buffer, type, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(type, 0, count);
  }

  function draw(thumbnail = false) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = thumbnail ? 360 : Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = thumbnail ? 240 : Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!current) return;

    const ca = Math.cos(azimuth);
    const sa = Math.sin(azimuth);
    const ce = Math.cos(elevation);
    const se = Math.sin(elevation);
    const right = [-sa, ca, 0];
    const up = [-ca * se, -sa * se, ce];
    const aspect = width / height;
    const projected = vector => vector.reduce((total, component, i) => total + Math.abs(component) * bounds[i], 0);
    const fit = 1.49 / Math.max(projected(right) / aspect, projected(up));
    const size = Math.hypot(...bounds);

    gl.uniform3fv(uniforms.right, right);
    gl.uniform3fv(uniforms.up, up);
    gl.uniform3f(uniforms.toward, ca * ce, sa * ce, se);
    gl.uniform3f(uniforms.scale, fit * zoom / aspect, fit * zoom, 0.9 / size);
    gl.uniform1f(uniforms.center, bounds[2] / 2);
    gl.uniform1f(uniforms.gridSize, size);
    gl.uniform1f(uniforms.lift, 0);
    gl.uniform1i(uniforms.grid, 1);
    gl.depthMask(false);
    drawBuffer(gridBuffer, gl.LINES, gridCount);
    gl.depthMask(true);
    gl.uniform1i(uniforms.grid, 0);
    drawPart(current, meshBuffer);
    if (companion) drawPart(companion, companionBuffer);
  }

  function drawPart(part, buffer) {
    gl.uniform1f(uniforms.lift, part.lift);
    gl.uniform3fv(uniforms.finish, part.color);
    gl.uniform1f(uniforms.sheen, part.sheen);
    drawBuffer(buffer, gl.TRIANGLES, part.mesh.vertices.length / 6);
  }

  function zoomBy(amount) {
    zoom = Math.min(3, Math.max(0.4, zoom * amount));
    draw();
  }

  function rotate(dx, dy) {
    azimuth -= dx * 0.012;
    elevation = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, elevation + dy * 0.012));
    viewChanged(null);
    draw();
  }

  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    rotate(event.clientX - pointer.x, event.clientY - pointer.y);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const speed = event.deltaMode === 0 ? 0.0015 : 0.025;
    zoomBy(Math.exp(-event.deltaY * speed));
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const moves = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] };
    if (Object.hasOwn(moves, event.key)) rotate(...moves[event.key]);
    else if (event.key === '+' || event.key === '=') zoomBy(1.16);
    else if (event.key === '-') zoomBy(1 / 1.16);
    else return;
    event.preventDefault();
  });

  new ResizeObserver(() => draw()).observe(canvas);

  return {
    thumbnail() {
      const camera = [azimuth, elevation, zoom];
      try {
        [azimuth, elevation] = views.orbit;
        zoom = 1.15;
        draw(true);
        return canvas.toDataURL('image/webp', 0.82);
      } finally {
        [azimuth, elevation, zoom] = camera;
        draw();
      }
    },
    setParts(part, other) {
      current = part;
      if (other && other.mesh !== companion?.mesh) {
        gl.bindBuffer(gl.ARRAY_BUFFER, companionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, other.mesh.vertices, gl.STATIC_DRAW);
      }
      companion = other;
      if (part) {
        bounds = part.mesh.bounds.map((value, i) => Math.max(
          value + (i === 2 ? part.lift : 0),
          other ? other.mesh.bounds[i] + (i === 2 ? other.lift : 0) : 0,
        ));
        gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, part.mesh.vertices, gl.STATIC_DRAW);
        const grid = gridVertices(Math.hypot(...bounds), bounds[2]);
        gridCount = grid.length / 6;
        gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW);
      }
      draw();
    },
    setView(name) {
      [azimuth, elevation] = views[name];
      zoom = 1;
      viewChanged(name);
      draw();
    },
    zoomBy,
  };
}
