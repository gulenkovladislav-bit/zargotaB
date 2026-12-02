import { createCanvas, maskSize } from './masks.mjs';

// Squared Euclidean distance to the closest seed, using the lower envelope
// of 1D parabolas along each axis. Open image edges are not shorelines.
function distances(seeds, width, height) {
  const far = 1e8;
  const result = new Float32Array(width * height);
  const size = Math.max(width, height);
  const costs = new Float32Array(size), sites = new Int32Array(size);
  const starts = new Float64Array(size + 1);
  function sweep(start, step, count) {
    let last = -1;
    for (let q = 0; q < count; q++) {
      if (costs[q] >= far) continue;
      let cross = -Infinity;
      while (last >= 0) {
        const p = sites[last];
        cross = ((costs[q] + q*q) - (costs[p] + p*p)) / (2*(q-p));
        if (cross > starts[last]) break;
        last--;
      }
      ++last;
      sites[last] = q; starts[last] = last ? cross : -Infinity;
    }
    starts[last + 1] = Infinity;
    let active = 0;
    for (let q = 0; q < count; q++) {
      while (starts[active + 1] < q && active < last) active++;
      const p = sites[active];
      result[start + step*q] = last < 0 ? far : costs[p] + (q-p)*(q-p);
    }
  }
  for (let y = 0; y < height; y++) {
    const start = y * width;
    for (let x = 0; x < width; x++) costs[x] = seeds[start+x] ? 0 : far;
    sweep(start, 1, width);
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) costs[y] = result[y*width+x];
    sweep(x, width, height);
  }
  for (let i = 0; i < result.length; i++) result[i] = Math.sqrt(result[i]);
  return result;
}

// R = distance to the bank or a protected island. G = distance to an authored
// coast, or R if no coast was marked. B/A encode an unoriented channel axis as
// a double angle, so opposite sides of a narrow stream agree on its tangent.
// All distances use the same short-side reference length as the water shader.
export function createWaterField(maskCanvas, guides) {
  const { width, height } = maskSize(maskCanvas.width, maskCanvas.height, 768);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(maskCanvas, 0, 0, width, height);
  const count = width * height;
  const alpha = ctx.getImageData(0, 0, width, height).data;
  const seeds = new Uint8Array(count);
  for (let i = 0; i < count; i++) seeds[i] = alpha[i*4+3] < 128;
  const bank = distances(seeds, width, height);
  let coast = bank;
  const lines = guides.filter(guide => guide.kind === 'shore' && guide.strength > 0);
  if (lines.length) {
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff';
    for (const guide of lines) {
      ctx.beginPath();
      guide.points.forEach(([x,y], index) => {
        if (index === 0) ctx.moveTo(x*width, y*height);
        else ctx.lineTo(x*width, y*height);
      });
      ctx.stroke();
    }
    const ink = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < count; i++) seeds[i] = ink[i*4+3] > 32;
    coast = distances(seeds, width, height);
  }
  const unit = 960 / Math.min(width, height);
  const encode = d => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, d-.5) * unit / 256)));
  const axisX = new Float32Array(count), axisY = new Float32Array(count);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y*width + x;
    const dx = bank[y*width+Math.min(width-1,x+1)] - bank[y*width+Math.max(0,x-1)];
    const dy = bank[Math.min(height-1,y+1)*width+x] - bank[Math.max(0,y-1)*width+x];
    axisX[i] = dy*dy - dx*dx;
    axisY[i] = -2*dx*dy;
  }
  const data = new Uint8Array(count*4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y*width + x;
    let xx = 0, xy = 0;
    for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) {
      const row = Math.min(height-1, Math.max(0,y+v));
      const j = row*width + Math.min(width-1, Math.max(0,x+u));
      xx += axisX[j]; xy += axisY[j];
    }
    const length = Math.max(4, Math.hypot(xx, xy));
    data[4*i] = encode(bank[i]); data[4*i+1] = encode(coast[i]);
    data[4*i+2] = Math.round(127.5*(1+xx/length));
    data[4*i+3] = Math.round(127.5*(1+xy/length));
  }
  return { width, height, data };
}
