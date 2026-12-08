// Each atlas pairs the original background repair with its moving foreground.
const themes = {
  day: {
    width: 3840, height: 1842, cutoutX: 154,
    parts: [
      { left: 1670, top: 612, width: 151, height: 71, y: 2, margin: 18, pivot: [1688, 624], swing: .089, phase: .4 },
      { left: 1535, top: 838, width: 75, height: 68, y: 77, margin: 19, pivot: [1600, 854], swing: -.155, phase: .58, tap: true },
      { left: 1541, top: 1159, width: 105, height: 71, y: 149, margin: 23, pivot: [1556, 1205], swing: -.15, phase: -.22, tap: true }
    ]
  },
  dusk: {
    width: 3840, height: 2160, cutoutX: 163,
    parts: [
      { left: 1126, top: 1079, width: 112, height: 82, y: 2, margin: 15, pivot: [1136, 1139], swing: .085, phase: .2 },
      { left: 3359, top: 1102, width: 156, height: 100, y: 88, margin: 22, pivot: [3380, 1119], swing: .098, phase: -1 },
      { left: 1193, top: 1445, width: 151, height: 128, y: 192, margin: 18, pivot: [1254, 1487], swing: .074, phase: -.55 },
      { left: 3358, top: 1414, width: 160, height: 108, y: 324, margin: 16, pivot: [3430, 1427], swing: .067, phase: -1.75 }
    ]
  }
};

function unpackLayers(image, spec) {
  const parts = spec.parts.map(part => {
    const { width, height, y } = part;
    function crop(x) {
      const layer = new OffscreenCanvas(width, height);
      layer.getContext('2d', { willReadFrequently: true })
        .drawImage(image, x, y, width, height, 0, 0, width, height);
      return layer;
    }
    return { ...part, repair: crop(1), cutout: crop(spec.cutoutX) };
  });
  return { width: spec.width, height: spec.height, parts };
}

export function createCoverCutouts(canvas, artwork) {
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof OffscreenCanvas === 'undefined') return null;
  const cache = new Map();
  let current;
  let scene;
  let layout;

  function resize() {
    if (!scene) return;
    const { width, height } = artwork.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const pixelWidth = Math.ceil(width * dpr);
    const pixelHeight = Math.ceil(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const css = getComputedStyle(artwork);
    const scale = Math.max(width / scene.width, height / scene.height);
    layout = { dpr, scale, x: (width - scene.width * scale) * parseFloat(css.backgroundPositionX) / 100,
      y: (height - scene.height * scale) * parseFloat(css.backgroundPositionY) / 100 };
    clear();
  }

  function clear() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function setTheme(theme) {
    if (theme === current) return;
    current = theme;
    scene = undefined;
    layout = undefined;
    clear();
    delete canvas.dataset.layers;
    const spec = themes[theme];
    if (!spec) return;
    if (!cache.has(theme)) {
      const image = new Image();
      image.src = '/media/cover-motion-' + theme + '.png';
      cache.set(theme, image.decode().then(() => unpackLayers(image, spec)).catch(error => {
        cache.delete(theme);
        console.warn('封面活动图层加载失败。', error);
      }));
    }
    cache.get(theme).then(result => {
      if (current !== theme || !result) return;
      scene = result;
      canvas.dataset.layers = String(result.parts.length);
      resize();
    });
  }

  function render(time) {
    if (!scene || !layout) return;
    const { scale, dpr, x, y } = layout;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, x * dpr, y * dpr);
    for (const { left, top, width, height, margin } of scene.parts) {
      ctx.clearRect(left - margin, top - margin, width + margin * 2, height + margin * 2);
    }
    for (const part of scene.parts) {
      const { pivot: [px, py], phase, swing, tap, left, top, repair, cutout } = part;
      const gust = tap ? Math.max(0, Math.sin(time * 1.32 + phase)) ** 4
        : .75 * Math.sin(time * 1.8 + phase) + .25 * Math.sin(time * 2.93 + phase);
      ctx.drawImage(repair, left, top);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(swing * gust);
      ctx.drawImage(cutout, left - px, top - py);
      ctx.restore();
    }
  }

  return { setTheme, resize, render };
}
