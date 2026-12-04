(function () {
  'use strict';

  // A continuous density field. Its stretched contours follow the valleys in
  // the crossroads painting. Two wind currents shear them at different speeds.
  const grain = new Float32Array(64 * 64);
  let seed = 9637;
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grain[i] = seed / 4294967296;
  }

  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const left = ix & 63, right = (ix + 1) & 63;
    const top = (iy & 63) * 64, bottom = ((iy + 1) & 63) * 64;
    const a = grain[top + left] * (1 - u) + grain[top + right] * u;
    const b = grain[bottom + left] * (1 - u) + grain[bottom + right] * u;
    return a * (1 - v) + b * v;
  }

  function mount(canvas) {
    const noop = function () {};
    if (!canvas) return noop;
    const ctx = canvas.getContext('2d');
    if (!ctx) return noop;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame, weight, lastTime = 0, seconds = 0, timer = 0, closed = false;

    function resize() {
      const layoutWidth = canvas.clientWidth, layoutHeight = canvas.clientHeight;
      if (!layoutWidth || !layoutHeight) return;
      const scale = Math.min(1, 162 / layoutWidth, 240 / layoutHeight);
      const width = Math.max(1, Math.round(layoutWidth * scale));
      const height = Math.max(1, Math.round(layoutHeight * scale));
      if (frame && frame.width === width && frame.height === height) return;
      canvas.width = width;
      canvas.height = height;
      frame = ctx.createImageData(width, height);
      weight = new Float32Array(width * height);
      for (let x = 0; x < width; x++) {
        const u = (x + .5) / width;
        const horizon = .43 + .065 * Math.cos(u * 6.4);
        const hollow = .61 + .065 * Math.sin(u * 4.7 + 1.1);
        const edge = Math.min(1, u * 11, (1 - u) * 11);
        for (let y = 0; y < height; y++) {
          const v = (y + .5) / height;
          const far = (v - horizon) / .11, near = (v - hollow) / .095;
          const i = y * width + x;
          weight[i] = edge * (.67 * Math.exp(-far * far) + Math.exp(-near * near));
          frame.data[4 * i] = 168;
          frame.data[4 * i + 1] = 173;
          frame.data[4 * i + 2] = 171;
        }
      }
      draw();
    }

    function draw() {
      if (!frame) return;
      const {width, height, data} = frame;
      for (let y = 0; y < height; y++) {
        const v = y / height;
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          if (weight[i] < .012) continue;
          const u = x / width;
          const curl = noise(3.8 * u + .12 * seconds, 4.5 * v - .05 * seconds);
          const bank = noise(5.2 * u - .20 * seconds + curl, 13.5 * v + 2.9 * curl);
          const eddy = noise(10 * u + .14 * seconds, 30 * v + 4.8 * bank + curl);
          const wisp = 1 - Math.abs(eddy * 2 - 1);
          const density = Math.max(0, .74 * bank + .26 * wisp - .24);
          data[4 * i + 3] = Math.min(100, 128 * weight[i] * density * density);
        }
      }
      ctx.putImageData(frame, 0, 0);
    }

    function tick() {
      if (!canvas.isConnected) { dispose(); return; }
      const now = performance.now();
      if (lastTime) seconds += Math.min(.2, (now - lastTime) / 1000);
      lastTime = now;
      draw();
      if (!motion.matches && !document.hidden) timer = window.setTimeout(tick, 55);
    }
    function resume() {
      window.clearTimeout(timer);
      lastTime = 0;
      if (!closed && !document.hidden) tick();
    }
    const observer = new ResizeObserver(resize);
    function dispose() {
      closed = true;
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', resume);
      motion.removeEventListener('change', resume);
    }
    observer.observe(canvas);
    resize();
    document.addEventListener('visibilitychange', resume);
    motion.addEventListener('change', resume);
    resume();
    return dispose;
  }

  window.ZargotaPathMist = { mount };
}());
