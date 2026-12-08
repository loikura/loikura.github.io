const artWidth = 3840;
const artHeight = 2160;
const duration = 2060;
const svgNamespace = 'http://www.w3.org/2000/svg';

const drift = [[0, 0], [280, -.48], [600, 1.85], [910, .15], [1120, -.27], [1430, 1.05], [1700, 1.34], [2060, .89]];
const sway = [[0, 0], [310, -.55], [632, -1.9], [915, .32], [1130, -.08], [1445, -1.6], [1810, -1.4]];
const hangingHand = [1384, 1612, 1511, 1736];
const backShoe = [2109, 1070, 2352, 1432];
const frontShoe = [2550, 944, 2910, 1270];

// Each pose goes from the wrists and ankles back to the sleeve and knees. The
// bound silhouettes follow exact rotations, with interpolation only at their joins.
const joints = [
  { root: [1438, 1636], tip: [1450, 1709], width: 42, flex: 43, rigid: hangingHand,
    motion: [[0, 0], [324, 4.4], [665, -4.1], [979, 1.2], [1310, -1.8], [1510, 4.8], [1810, -2.3], [2060, 0]] },
  { root: [1391, 1379], tip: [1435, 1660], width: 66, flex: 146, rigid: hangingHand,
    motion: [[0, 0], [282, 5.2], [626, -2.3], [964, .9], [1250, -1.8], [1515, 4.6], [1820, -2], [2060, 0]] },
  { root: [1756, 1188], tip: [1822, 1305], width: 57, flex: 58, rigid: [1696, 1198, 1852, 1340],
    motion: [[0, 0], [306, 5.5], [674, -3.2], [978, .5], [1280, -2.7], [1480, 5.5], [1825, -2.4], [2060, 0]] },
  { root: [2201, 1104], tip: [2270, 1355], width: 74, flex: 74, rigid: backShoe,
    motion: [[0, 0], [353, 3.4], [685, 5.7], [1030, -2.8], [1290, 3.1], [1540, 5.8], [1860, -2.8], [2060, 0]] },
  { root: [2141, 890], tip: [2212, 1120], width: 69, flex: 165, rigid: backShoe,
    motion: [[0, 0], [300, -.8], [621, -2.2], [955, 1.4], [1230, -1.8], [1500, 3.6], [1830, -1.1], [2060, 0]] },
  { root: [2594, 1020], tip: [2831, 1155], width: 87, flex: 74, rigid: frontShoe,
    motion: [[0, 0], [332, 4.2], [651, -3.3], [948, .4], [1210, 1.3], [1490, 4.6], [1810, -2.3], [2060, 0]] },
  { root: [2205, 748], tip: [2610, 1035], width: 75, flex: 225, rigid: frontShoe,
    motion: [[0, 0], [289, 1.35], [590, -2.45], [914, .4], [1145, -.4], [1435, 2.9], [1750, -1.45], [2060, 0]] },
];
const cords = [
  [1111, .20, '#414a57'], [1637, -.14, '#504756'], [1694, .058, '#4e4555'], [1791, .381, '#634151'],
  [1840, -.308, '#514353'], [2388, -.205, '#594957'], [2431, -.331, '#4f4657'], [2708, -.137, '#514653'],
];

function smoothStep(start, end, value) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function sample(frames, time) {
  for (let i = 1; i < frames.length; i++) {
    const [end, to] = frames[i];
    if (time <= end) {
      const [start, from] = frames[i - 1];
      return from + (to - from) * smoothStep(start, end, time);
    }
  }
  return frames.at(-1)[1];
}

function makeMesh(compact) {
  const columns = compact ? 80 : 160;
  const rows = compact ? 45 : 90;
  const rest = new Float32Array((columns + 1) * (rows + 1) * 2);
  const indices = new Uint16Array(columns * rows * 6);
  let face = 0;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const i = row * (columns + 1) + column;
      rest[i * 2] = column * artWidth / columns;
      rest[i * 2 + 1] = row * artHeight / rows;
      if (row < rows && column < columns) {
        const next = i + columns + 1;
        indices.set([i, i + 1, next, next, i + 1, next + 1], face);
        face += 6;
      }
    }
  }
  const bindings = [];
  const bones = joints.map(({ root: [x, y], tip: [tipX, tipY], width, flex, rigid }) => {
    const length = Math.hypot(tipX - x, tipY - y);
    return { x, y, length, vx: (tipX - x) / length, vy: (tipY - y) / length, flex, width, rigid };
  });
  for (let i = 0; i < rest.length; i += 2) {
    const x = rest[i];
    const y = rest[i + 1];
    const weights = [];
    for (const [joint, bone] of bones.entries()) {
      const [west, north, east, south] = bone.rigid;
      const edge = Math.hypot(Math.max(west - x, 0, x - east), Math.max(north - y, 0, y - south));
      const rigidWeight = 1 - smoothStep(0, 124, edge);
      const dx = x - bone.x;
      const dy = y - bone.y;
      const along = dx * bone.vx + dy * bone.vy;
      const across = Math.abs(dx * bone.vy - dy * bone.vx);
      const stripWeight = smoothStep(-12, bone.flex, along) *
        (1 - smoothStep(bone.length + 24, bone.length + 116, along)) *
        (1 - smoothStep(bone.width, bone.width + 78, across));
      const weight = Math.max(rigidWeight, stripWeight);
      if (weight > 0) weights.push({ joint, weight });
    }
    if (weights.length) bindings.push({ i, weights });
  }
  return { rest, indices, bindings };
}

function poseMesh(pose, { rest, bindings }, time) {
  pose.set(rest);
  const rotations = joints.map(({ root: [x, y], motion }) => {
    const theta = sample(motion, time) * Math.PI / 180;
    return { x, y, cosine: Math.cos(theta) - 1, sine: Math.sin(theta) };
  });
  for (const { i, weights } of bindings) {
    let x = rest[i];
    let y = rest[i + 1];
    for (const { joint, weight } of weights) {
      const rotation = rotations[joint];
      const dx = x - rotation.x;
      const dy = y - rotation.y;
      x += (dx * rotation.cosine - dy * rotation.sine) * weight;
      y += (dx * rotation.sine + dy * rotation.cosine) * weight;
    }
    pose[i] = x;
    pose[i + 1] = y;
  }
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function makeRenderer(art, compact) {
  const canvas = document.createElement('canvas');
  const options = { alpha: false, antialias: false, depth: false };
  const webgl2 = canvas.getContext('webgl2', options);
  const gl = webgl2 || canvas.getContext('webgl', options);
  if (!gl) return null;
  const version = webgl2 ? '#version 300 es\n' : '';
  const program = gl.createProgram();
  const shaders = [
    compile(gl, gl.VERTEX_SHADER, `${version}
      ${webgl2 ? 'in' : 'attribute'} vec2 rest;
      ${webgl2 ? 'in' : 'attribute'} vec2 pose;
      ${webgl2 ? 'out' : 'varying'} vec2 uv;
      uniform vec4 frame;
      uniform vec4 motion;
      uniform vec2 viewport;
      const vec2 pivot = vec2(0.5, -0.18);
      const vec2 size = vec2(3840.0, 2160.0);
      void main() {
        uv = rest / size;
        vec2 local = (pose / size - pivot) * frame.zw;
        mat2 swing = mat2(motion.z, motion.w, -motion.w, motion.z);
        vec2 screen = frame.xy + pivot * frame.zw + motion.xy + swing * local;
        gl_Position = vec4(screen / viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
      }
    `),
    compile(gl, gl.FRAGMENT_SHADER, `${version}
      precision highp float;
      ${webgl2 ? 'in vec2 uv; out vec4 color;' : 'varying vec2 uv;'}
      uniform sampler2D art;
      void main() { ${webgl2 ? 'color = texture(art, uv, -0.25);' : 'gl_FragColor = texture2D(art, uv);'} }
    `),
  ];
  for (const shader of shaders) gl.attachShader(program, shader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);

  const mesh = makeMesh(compact);
  const { rest, indices } = mesh;
  const pose = new Float32Array(rest);
  function attribute(name, usage) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, rest, usage);
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    return buffer;
  }
  attribute('rest', gl.STATIC_DRAW);
  const poseBuffer = attribute('pose', gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, webgl2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  let texture = art;
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (limit < art.naturalWidth) {
    texture = document.createElement('canvas');
    texture.width = limit;
    texture.height = Math.round(limit * artHeight / artWidth);
    texture.getContext('2d').drawImage(art, 0, 0, texture.width, texture.height);
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture);
  if (webgl2) gl.generateMipmap(gl.TEXTURE_2D);
  if (gl.getError() !== gl.NO_ERROR) return null;
  const frameUniform = gl.getUniformLocation(program, 'frame');
  const motionUniform = gl.getUniformLocation(program, 'motion');
  const viewportUniform = gl.getUniformLocation(program, 'viewport');
  const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  gl.clearColor(1, 147 / 255, 160 / 255, 1);
  return {
    canvas,
    contextLost: () => gl.isContextLost(),
    resize(stage, frame) {
      const pixelRatio = Math.min(compact ? 1.5 : Infinity, devicePixelRatio, maxWidth / stage.width, maxHeight / stage.height);
      canvas.width = Math.max(1, Math.round(stage.width * pixelRatio));
      canvas.height = Math.max(1, Math.round(stage.height * pixelRatio));
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(viewportUniform, stage.width, stage.height);
      gl.uniform4f(frameUniform, frame.left - stage.left, frame.top - stage.top, frame.width, frame.height);
    },
    draw(time, dx, dy, degrees) {
      const radians = degrees * Math.PI / 180;
      gl.uniform4f(motionUniform, dx, dy, Math.cos(radians), Math.sin(radians));
      gl.clear(gl.COLOR_BUFFER_BIT);
      poseMesh(pose, mesh, time);
      gl.bindBuffer(gl.ARRAY_BUFFER, poseBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pose);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}

function makeCordExtension() {
  const extension = document.createElementNS(svgNamespace, 'svg');
  extension.setAttribute('viewBox', '0 -2800 3840 2803');
  extension.classList.add('route-marionette-cords');
  for (const [x, slope, color] of cords) {
    const line = document.createElementNS(svgNamespace, 'line');
    line.setAttribute('x1', x - 2800 * slope);
    line.setAttribute('y1', -2800);
    line.setAttribute('x2', x + 3 * slope);
    line.setAttribute('y2', 3);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', 7.5);
    extension.append(line);
  }
  return extension;
}

export function prepare(art, compact) {
  let renderer;
  try {
    renderer = makeRenderer(art, compact);
  } catch {
    // The illustrated rig can still swing and lift without an available GPU.
  }
  return {
    play(stage, finish) {
      const gpu = renderer && !renderer.contextLost() ? renderer : null;
      const frame = document.createElement('div');
      frame.className = 'route-marionette-frame';
      const rig = document.createElement('div');
      rig.className = 'route-marionette-rig';
      rig.append(makeCordExtension());
      frame.append(rig);
      if (gpu) stage.replaceChildren(gpu.canvas, frame);
      else {
        const picture = art.cloneNode();
        picture.alt = '';
        picture.style.cssText = 'display:block;width:100%;height:100%';
        rig.append(picture);
        stage.replaceChildren(frame);
      }

      let stageHeight;
      let frameWidth;
      let request;
      let start;
      let active = true;
      function measure() {
        const bounds = stage.getBoundingClientRect();
        const artBounds = frame.getBoundingClientRect();
        stageHeight = bounds.height;
        frameWidth = artBounds.width;
        gpu?.resize(bounds, artBounds);
      }
      function paint(now) {
        start ??= now;
        const time = Math.min(duration, now - start);
        const pull = Math.max(0, (time - 1220) / (duration - 1220));
        const height = 108 * pull ** 1.8 - .65 * smoothStep(1080, 1220, time);
        const dx = sample(drift, time) * frameWidth / 100;
        const dy = -height * stageHeight / 100;
        const angle = sample(sway, time);
        gpu?.draw(time, dx, dy, angle);
        rig.style.transform = `translate(${dx}px, ${dy}px) rotate(${angle}deg)`;
        if (time < duration) request = requestAnimationFrame(paint);
        else complete();
      }
      function stop() {
        if (!active) return;
        active = false;
        cancelAnimationFrame(request);
        removeEventListener('resize', measure);
        gpu?.canvas.removeEventListener('webglcontextlost', complete);
      }
      function complete() {
        stop();
        finish();
      }
      measure();
      addEventListener('resize', measure);
      gpu?.canvas.addEventListener('webglcontextlost', complete, { once: true });
      request = requestAnimationFrame(paint);
      return stop;
    },
  };
}
