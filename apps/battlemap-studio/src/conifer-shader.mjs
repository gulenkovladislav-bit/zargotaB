import { createCanvas, maskSize } from './masks.mjs';

// A branch stores its lever arm from the fork (RG) and its compliance (B).
// Keep alpha opaque: a transparent data texture would premultiply the vectors.
const leverRange = .32;
function storeBranch(data, index, dx, dy, flexibility, shortSide) {
  const encoding = 127 / (leverRange * shortSide);
  data[index * 4] = 128 + dx * encoding;
  data[index * 4 + 1] = 128 + dy * encoding;
  data[index * 4 + 2] = 255 * flexibility;
}

// Lay down overlapping, equally spaced influences along each curved branch.
// A long pointer gesture and a two-point API guide have the same stiffness.
function paintGuides(data, mask, width, height, guides, blendCrowns) {
  const size = width * height, shortSide = Math.min(width, height);
  const weights = new Float32Array(size), leversX = new Float32Array(size);
  const leversY = new Float32Array(size), flex = new Float32Array(size);
  for (const guide of guides) {
    if (!guide.strength) continue;
    const points = guide.points.map(([x, y]) => [x * width, y * height]);
    const lengths = points.map(([x, y], i) => i ? Math.hypot(x - points[i-1][0], y - points[i-1][1]) : 0);
    const length = lengths.reduce((a, b) => a + b, 0);
    if (length < .5) continue;
    const radius = Math.min(shortSide * .08, Math.max(3, length * .35));
    const count = Math.max(2, Math.ceil(length / Math.max(1, radius * .42)));
    let end = 1, distance = 0;
    for (let j = 0; j <= count; j++) {
      const progress = j / count, arc = progress * length;
      while (end < points.length-1 && distance + lengths[end] <= arc) distance += lengths[end++];
      const f = Math.min(1, (arc - distance) / Math.max(.0001, lengths[end]));
      const a = points[end-1], b = points[end];
      const cx = a[0] + f * (b[0]-a[0]), cy = a[1] + f * (b[1]-a[1]);
      const y0 = Math.max(0, Math.floor(cy-radius)), y1 = Math.min(height-1, Math.ceil(cy+radius));
      const x0 = Math.max(0, Math.floor(cx-radius)), x1 = Math.min(width-1, Math.ceil(cx+radius));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * width + x;
          if (!mask[i*4+3]) continue;
          const ex = (x+.5-cx)/radius, ey = (y+.5-cy)/radius, kernel = 1 - ex*ex - ey*ey;
          if (kernel <= 0) continue;
          const w = kernel * kernel * kernel;
          weights[i] += w;
          leversX[i] += w * (x+.5-points[0][0]);
          leversY[i] += w * (y+.5-points[0][1]);
          flex[i] += w * progress * guide.strength;
        }
      }
    }
  }
  for (let i = 0; i < size; i++) {
    const w = weights[i];
    if (!w) continue;
    if (blendCrowns) {
      const j = i * 4, blend = Math.min(1, w);
      const x = data[j], y = data[j+1], stiffness = data[j+2];
      storeBranch(data, i, leversX[i]/w, leversY[i]/w, flex[i]/w, shortSide);
      data[j] = x + blend * (data[j]-x);
      data[j+1] = y + blend * (data[j+1]-y);
      data[j+2] = stiffness + blend * (data[j+2]-stiffness);
    } else {
      storeBranch(data, i, leversX[i]/w, leversY[i]/w, flex[i]/w * Math.min(1, w), shortSide);
    }
  }
}

// A plain painted crown also works. Each separate island pivots near its own
// widest interior, with a stationary centre and more leverage toward the tips.
function paintCrowns(data, mask, width, height) {
  const size = width * height, shortSide = Math.min(width, height);
  const depth = new Uint16Array(size);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y*width+x;
    if (mask[i*4+3] >= 24) depth[i] = 1 + Math.min(x ? depth[i-1] : 0, y ? depth[i-width] : 0);
  }
  for (let y = height-1; y >= 0; y--) for (let x = width-1; x >= 0; x--) {
    const i = y*width+x;
    depth[i] = Math.min(depth[i], 1 + (x+1<width ? depth[i+1] : 0), 1 + (y+1<height ? depth[i+width] : 0));
  }
  const visited = new Uint8Array(size), queue = new Int32Array(size);
  for (let i = 0; i < size; i++) {
    if (!depth[i] || visited[i]) continue;
    let count = 1, maxDepth = 0, mass = 0, sumX = 0, sumY = 0;
    queue[0] = i; visited[i] = 1;
    function enqueue(p) {
      if (depth[p] && !visited[p]) { queue[count++] = p; visited[p] = 1; }
    }
    for (let n = 0; n < count; n++) {
      const p = queue[n], x = p % width, y = Math.floor(p / width), d = depth[p];
      const weight = d*d;
      mass += weight; sumX += x*weight; sumY += y*weight;
      maxDepth = Math.max(d, maxDepth);
      if (x > 0) enqueue(p-1);
      if (x+1 < width) enqueue(p+1);
      if (y > 0) enqueue(p-width);
      if (y+1 < height) enqueue(p+width);
    }
    let pivot = i, best = Infinity;
    for (let n = 0; n < count; n++) {
      const p = queue[n];
      if (depth[p] < maxDepth * .85) continue;
      const dx = p % width - sumX/mass, dy = Math.floor(p/width) - sumY/mass, d = dx*dx+dy*dy;
      if (d < best) { best = d; pivot = p; }
    }
    const px = pivot % width, py = Math.floor(pivot/width);
    const spread = Math.max(2, Math.sqrt(count/Math.PI));
    for (let n = 0; n < count; n++) {
      const p = queue[n], dx = p % width - px, dy = Math.floor(p/width)-py;
      storeBranch(data, p, dx, dy, Math.min(1, Math.hypot(dx,dy)/spread), shortSide);
    }
  }
}

export function createConiferField(maskCanvas, guides = [], blendCrowns = false) {
  const {width, height} = maskSize(maskCanvas.width, maskCanvas.height, 1024);
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(maskCanvas, 0, 0, width, height);
  const mask = ctx.getImageData(0, 0, width, height).data;
  const field = ctx.createImageData(width, height), data = field.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i+1] = 128; data[i+3] = 255;
  }
  const branches = guides.filter(g => g.kind !== 'shore');
  if (!branches.length || blendCrowns) paintCrowns(data, mask, width, height);
  if (branches.length) paintGuides(data, mask, width, height, branches, blendCrowns);
  ctx.putImageData(field, 0, 0);
  return canvas;
}

export const coniferGLSL = `
vec4 coniferPixel(vec2 uv, float mask, vec2 wind) {
  vec3 field = texture(flowImage, uv).rgb;
  float flex = smoothstep(.13, .96, field.b);
  if (flex <= .0001) return vec4(0);
  float shortSide = min(imageSize.x, imageSize.y);
  vec2 arm = (field.rg * 255. - 128.) * (${leverRange} / 127.);
  float reach = length(arm);
  if (reach < .0004) return vec4(0);
  vec2 pos = uv * imageSize / shortSide;
  vec2 joint = pos - arm, axis = arm / reach, side = vec2(-axis.y, axis.x);
  float scale = max(.18, featureScale);
  float arrival = dot(joint, wind) * (8. / scale);
  float shelter = noise(joint * (11. / scale)) * 3.0;
  float load = clock * 1.39 - arrival - field.b * .47;
  float breeze = .68 * sin(load + shelter) + .32 * sin(load * .617 - 1.1);
  float gusts = smoothstep(.04, .94, noise(vec2(clock*.223 - arrival*.32, shelter + .4)));
  float pressure = breeze * (.64 + gusts * gust * 1.25) + gusts * gust * .50;
  // Side-on limbs swing in an arc around their fork. A wind along the limb
  // lifts/drops it, changing the apparent reach in an overhead illustration.
  float crossWind = dot(side, wind), alongWind = dot(axis, wind);
  float secondary = sin(load * 2.17 + axis.x * 2.4 + axis.y * 1.8 + shelter);
  float amplitude = strength * flex;
  float angle = amplitude * (.145 * pressure * crossWind + .028 * secondary);
  float lift = amplitude * (.045 * pressure * alongWind + .018 * secondary);
  vec2 bent = arm * (cos(angle) * (1. + lift)) + side * reach * sin(angle);
  float needles = sin(load * 3.17 + dot(pos, vec2(94.,55.)) / scale + shelter);
  vec2 delta = (bent - arm + side * reach * needles * flex * amplitude * .009) * shortSide / imageSize;
  // Ease the inverse warp home at occluders. This keeps the needle colour
  // sharp even on a soft mask instead of crossfading two offset silhouettes.
  delta *= smoothstep(.0, .65, mask);
  float inside = min(coverage(uv-delta), coverage(uv-.5*delta));
  vec2 source = uv - delta * smoothstep(.05,.70,inside);
  vec4 painted = texture(artwork, source);
  return vec4(painted.rgb, opacity * smoothstep(.01,.85,mask) * painted.a);
}
`;
