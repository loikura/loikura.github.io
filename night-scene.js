import coverLayers from './cover-layers.js';

const vertexSource = [
  'attribute vec2 a_position;',
  'varying vec2 v_uv;',
  'void main() {',
  '  gl_Position = vec4(a_position, 0.0, 1.0);',
  '  v_uv = vec2(a_position.x * .5 + .5, .5 - a_position.y * .5);',
  '}'
].join('\n');



const fragmentSource = [
  'precision highp float;',
  'uniform sampler2D u_plate;',
  'uniform sampler2D u_hair;',
  'uniform sampler2D u_ear;',
  'uniform vec4 u_cover;',
  'uniform vec4 u_hair_rect;',
  'uniform vec4 u_ear_rect;',
  'uniform float u_time;',
  'varying vec2 v_uv;',
  'vec4 foreground(sampler2D sheet, vec2 uv) {',
  '  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);',
  '  return texture2D(sheet, uv);',
  '}',
  'vec3 over(vec3 color, vec4 layer) { return mix(color, layer.rgb, layer.a); }',
  'vec2 lockSway(vec2 uv, float center, float radius, float root, float end, float stroke, float phase) {',
  '  float edge = 1.0 - smoothstep(radius * .28, radius, abs(uv.x - center));',
  '  float tip = smoothstep(root, end, uv.y);',
  '  float wave = .76 * sin(u_time * (1.26 + phase * .09) + phase - tip * 1.2)',
  '             + .24 * sin(u_time * 2.32 + phase * 1.7);',
  '  return edge * tip * stroke * vec2(wave, .23 * sin(u_time * 1.75 + phase - tip));',
  '}',
  'vec3 cigaretteSmoke(vec3 color, vec2 pixel) {',
  // Use source coordinates so the emitter follows the lit end at every crop.
  '  float age = (1461.0 - pixel.y) / 373.0;',
  '  if (age < 0.0 || age > 1.0 || pixel.x < 1320.0 || pixel.x > 1755.0) return color;',
  '  float travel = u_time * 1.06 - 11.0 * age;',
  '  float bend = sin(travel + .2) + .43 * sin(1.85 * travel + 1.2);',
  '  float axis = 1726.0 - 32.0 * age - 269.0 * age * age + 40.0 * age * bend;',
  '  float spread = 2.6 + 6.0 * age + 28.0 * age * age;',
  '  float offset = (pixel.x - axis) / spread;',
  '  float density = .50 + .38 * sin(travel - .61) + .12 * sin(2.65 * travel + offset);',
  '  float base = smoothstep(0.0, .014, age) * (1.0 - smoothstep(.43, 1.0, age));',
  '  float spool = .92 - .38 * age;',
  '  float fine = exp(-offset * offset * 2.05) * mix(.90, density, smoothstep(.05, .6, age));',
  '  float haze = exp(-pow(abs(offset) * .62, 2.0)) * (.22 + .15 * sin(travel + 1.5));',
  '  float wispOffset = offset + .74 + .4 * sin(travel * 1.3);',
  '  float wisp = exp(-wispOffset * wispOffset * 2.9) * smoothstep(.19, .57, age) * density;',
  '  color = mix(color, vec3(.39, .42, .56), .12 * base * haze);',
  '  return mix(color, vec3(.94, .95, 1.0), clamp(base * spool * (.76 * fine + haze + .23 * wisp), 0.0, .92));',
  '}',
  'void main() {',
  '  vec2 p = u_cover.zw + v_uv * u_cover.xy;',
  '  vec3 color = texture2D(u_plate, p).rgb;',
  '  vec2 strands = (p - u_hair_rect.xy) / u_hair_rect.zw;',
  '  if (strands.x > .23 && strands.x < .63 && strands.y > .48 && strands.y < .75) {',
  '    strands -= lockSway(strands, .309, .040, .555, .665, .014, .1)',
  '             + lockSway(strands, .379, .032, .578, .690, .015, 1.4)',
  '             + lockSway(strands, .419, .021, .581, .683, .011, 2.3)',
  '             + lockSway(strands, .475, .031, .555, .674, .016, 3.2);',
  '  }',
  '  color = over(color, foreground(u_hair, strands));',
  '  vec2 ears = (p - u_ear_rect.xy) / u_ear_rect.zw;',
  '  float pulse = pow(.5 + .5 * cos(u_time * 1.19 + .2 * sin(u_time * .22)), 20.0) * sin(u_time * 15.0);',
  '  float focus = 1.0 - smoothstep(.391, .546, ears.y);',
  '  float angle = pulse * .17 * focus;',
  '  vec2 root = vec2(.49,.539);',
  '  ears = root + mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * (ears - root);',
  '  color = over(color, foreground(u_ear, ears));',

  '  color = cigaretteSmoke(color, p * vec2(3250.0, 2298.0));',

  '  gl_FragColor = vec4(color, 1.0);',
  '}'
].join('\n');

export function setupScene(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const compile = (kind, source) => {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const crop = gl.getUniformLocation(program, 'u_cover');
  const timeline = gl.getUniformLocation(program, 'u_time');
  const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const layers = ['plate','hair','ear'];
  let plateWidth;
  let plateHeight;
  let ready = false;

  function resize() {
    if (!ready) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const area = width / height;
    const picture = plateWidth / plateHeight;
    const sx = Math.min(1, area / picture);
    const sy = Math.min(1, picture / area);
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3_200_000 / (width * height)),
      Math.max(1, plateWidth * sx / width), maxWidth / width, maxHeight / height);
    const renderWidth = Math.max(1, Math.floor(width * scale));
    const renderHeight = Math.max(1, Math.floor(height * scale));
    if (canvas.width !== renderWidth) canvas.width = renderWidth;
    if (canvas.height !== renderHeight) canvas.height = renderHeight;
    const style = getComputedStyle(canvas);
    const x = parseFloat(style.getPropertyValue('--hero-focus-x')) / 100;
    const y = parseFloat(style.getPropertyValue('--hero-focus-y')) / 100;
    gl.viewport(0, 0, renderWidth, renderHeight);
    gl.uniform4f(crop, sx, sy, (1 - sx) * x, (1 - sy) * y);
  }

  async function texture(name, unit) {
    const art = new Image();
    art.src = '/media/cover-layers/' + name + '.webp';
    await art.decode();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
    gl.uniform1i(gl.getUniformLocation(program,'u_' + name),unit);
    if (name in coverLayers) {
      gl.uniform4fv(gl.getUniformLocation(program,'u_' + name + '_rect'),coverLayers[name]);
    }
    return art;
  }

  Promise.all(layers.map(texture)).then(([background]) => {
    if (gl.isContextLost()) return;
    plateWidth = background.naturalWidth;
    plateHeight = background.naturalHeight;
    ready = true;
    resize();
    render(0);
    canvas.dataset.renderer = 'webgl';
    canvas.dataset.layers = String(layers.length);
  }).catch(error => console.warn('夜景封面图层无法加载，已使用静态原图。', error));

  canvas.addEventListener('webglcontextlost', () => {
    ready = false;
    delete canvas.dataset.renderer;
  });
  function render(time) {
    if (!ready) return;
    gl.uniform1f(timeline,time);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  return { resize, render };
}
