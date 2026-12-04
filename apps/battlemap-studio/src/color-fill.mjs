// Canvas ImageData contains unpremultiplied sRGB bytes. Use perceptual distance
// from the clicked color so small steps in a gradient cannot leak across it.
const linear = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
});

// Björn Ottosson's linear-sRGB to Oklab transform.
// https://bottosson.github.io/posts/oklab/
function readLab(pixels, i, out) {
  const r = linear[pixels[i]], g = linear[pixels[i + 1]], b = linear[pixels[i + 2]];
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  out[0] = .2104542553 * l + .7936177850 * m - .0040720468 * s;
  out[1] = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s;
  out[2] = .0259040371 * l + .7827717662 * m - .8086757660 * s;
}

/**
 * Select the four-connected region containing a normalized full-image point.
 * Coverage is the source alpha (0..255). Invisible texels form barriers. At
 * zero tolerance RGB must match exactly, independent of partial opacity.
 */
export function floodSelection(pixels, width, height, seed, tolerance) {
  const count = width * height;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      !Number.isSafeInteger(count) || pixels?.length !== count * 4) {
    throw new RangeError('Expected a complete RGBA image with positive dimensions.');
  }
  if (!Array.isArray(seed) || seed.length !== 2 ||
      ![...seed, tolerance].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) {
    throw new RangeError('Seed coordinates and tolerance must be normalized.');
  }
  const x = Math.min(width - 1, Math.floor(seed[0] * width));
  const y = Math.min(height - 1, Math.floor(seed[1] * height));
  const first = y * width + x, origin = first * 4;
  const mask = new Uint8ClampedArray(count);
  if (!pixels[origin + 3]) return mask;

  const reference = new Float64Array(3), sample = new Float64Array(3);
  readLab(pixels, origin, reference);
  const limit = (.45 * tolerance) ** 2;
  const seen = new Uint8Array(count), queue = new Uint32Array(count);
  let head = 0, tail = 0;
  function visit(index) {
    if (seen[index]) return;
    seen[index] = 1;
    const at = index * 4, alpha = pixels[at + 3];
    if (!alpha) return;
    if (pixels[at] !== pixels[origin] || pixels[at + 1] !== pixels[origin + 1] ||
        pixels[at + 2] !== pixels[origin + 2]) {
      if (tolerance === 0) return;
      readLab(pixels, at, sample);
      const dl = sample[0] - reference[0], da = sample[1] - reference[1], db = sample[2] - reference[2];
      if (dl * dl + da * da + db * db > limit) return;
    }
    mask[index] = alpha;
    queue[tail++] = index;
  }
  visit(first);
  while (head < tail) {
    const current = queue[head++], col = current % width;
    if (col > 0) visit(current - 1);
    if (col + 1 < width) visit(current + 1);
    if (current >= width) visit(current - width);
    if (current + width < count) visit(current + width);
  }
  return mask;
}
