import { flowGuidePixels } from './flow-guide.mjs';
import { floodSelection } from './color-fill.mjs';
// Masks are image-space documents. This module never mutates the project model.
export function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export function maskSize(width, height, maxSize = 1536) {
  const scale = Math.min(1, maxSize / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function orderedMarks(mask) {
  const strokes = (mask?.strokes || []).map((mark, index) => ({ kind: 'stroke', mark, fallback: index }));
  const polygons = (mask?.polygons || []).map((mark, index) => ({ kind: 'polygon', mark, fallback: strokes.length + index }));
  const fills = (mask?.fills || []).map((mark, i) => ({kind:'fill', mark, fallback:strokes.length + polygons.length + i}));
  return [...strokes, ...polygons, ...fills].sort((a, b) => (a.mark.order ?? a.fallback) - (b.mark.order ?? b.fallback));
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Object.assign(new Error('Could not decode the map or mask image.'), { code: 'ASSET_LOAD_FAILED' }));
    image.src = src;
  });
}

function tracePolygon(context, points, width, height) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x * width, y * height);
    else context.lineTo(x * width, y * height);
  });
  context.closePath();
}

// A shoreline marks the edge under the pointer. Build the strip in image
// pixels so a 100px brush has the same reach on portrait and landscape maps.
export function shorelinePath(points, distance, side) {
  const path = new Path2D();
  const sign = side === 'left' ? -1 : 1;
  let previousOuter;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i];
    const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
    if (!length) continue;
    const nx = -dy / length * distance * sign, ny = dx / length * distance * sign;
    path.moveTo(ax, ay); path.lineTo(bx, by);
    path.lineTo(bx + nx, by + ny); path.lineTo(ax + nx, ay + ny); path.closePath();
    if (previousOuter) {
      // Only the outside of a turn has a gap. Keep winding consistent with
      // adjacent quads, including when a stroke crosses back over itself.
      const cross = nx * (previousOuter[1] - ay) - ny * (previousOuter[0] - ax);
      if (cross * sign > 0) {
        path.moveTo(ax, ay); path.lineTo(ax + nx, ay + ny);
        path.lineTo(...previousOuter); path.closePath();
      }
    }
    previousOuter = [bx + nx, by + ny];
  }
  return path;
}

function paintStroke(context, stroke, width, height) {
  if (!stroke.points?.length) return;
  const radius = Math.max(0.25, stroke.radius * width);
  const softness = Math.min(1, Math.max(0, stroke.softness || 0));
  context.save();
  context.globalCompositeOperation = stroke.mode === 'erase' ? 'destination-out' : 'source-over';
  context.fillStyle = '#fff';
  context.strokeStyle = '#fff';
  context.lineWidth = radius * 2;
  context.lineCap = context.lineJoin = 'round';
  if (stroke.side) {
    const points = stroke.points.map(([x,y]) => [x * width, y * height]);
    const strip = shorelinePath(points, radius * 2, stroke.side);
    context.clip(strip);
    if (softness > 0) context.filter = 'blur(' + (radius * softness * 0.22) + 'px)';
    context.fill(strip);
  } else if (softness < 0.01) {
    context.beginPath();
    stroke.points.forEach(([x, y], index) => {
      if (!index) context.moveTo(x * width, y * height);
      else context.lineTo(x * width, y * height);
    });
    if (stroke.points.length > 1) context.stroke();
    else {
      const [x, y] = stroke.points[0];
      context.arc(x * width, y * height, radius, 0, Math.PI * 2);
      context.fill();
    }
  } else {
    const stamp = createCanvas(Math.ceil(radius * 2 + 4), Math.ceil(radius * 2 + 4));
    const brush = stamp.getContext('2d');
    const cx = stamp.width / 2, cy = stamp.height / 2;
    const gradient = brush.createRadialGradient(cx, cy, Math.max(0, radius * (1 - softness)), cx, cy, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, stamp.width, stamp.height);
    const dab = (x, y) => context.drawImage(stamp, x - cx, y - cy);
    let previous = [stroke.points[0][0] * width, stroke.points[0][1] * height];
    dab(...previous);
    for (let index = 1; index < stroke.points.length; index++) {
      const point = [stroke.points[index][0] * width, stroke.points[index][1] * height];
      const distance = Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      const steps = Math.max(1, Math.ceil(distance / Math.max(1, radius * 0.3)));
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        dab(previous[0] + (point[0] - previous[0]) * t, previous[1] + (point[1] - previous[1]) * t);
      }
      previous = point;
    }
  }
  context.restore();
}

function paintPolygon(context, polygon, width, height, featherCanvas) {
  if (!polygon.points || polygon.points.length < 3) return;
  context.save();
  context.globalCompositeOperation = polygon.mode === 'erase' ? 'destination-out' : 'source-over';
  context.fillStyle = '#fff';
  if (polygon.feather > 0) {
    // Feather inward: an artist's polygon never reveals pixels outside its boundary.
    // Keep map-space coordinates for antialiasing and reuse the scratch canvas.
    // Only the rectangle that can still contain ink needs compositing.
    let left = width, top = height, right = 0, bottom = 0;
    for (const [u,v] of polygon.points) {
      left = Math.min(left, u*width); top = Math.min(top, v*height);
      right = Math.max(right, u*width); bottom = Math.max(bottom, v*height);
    }
    left = Math.max(0, Math.floor(left)-1); top = Math.max(0, Math.floor(top)-1);
    right = Math.min(width, Math.ceil(right)+1); bottom = Math.min(height, Math.ceil(bottom)+1);
    const target = featherCanvas.getContext('2d');
    target.clearRect(0,0,width,height);
    target.globalCompositeOperation = 'source-over';
    target.fillStyle = '#fff';
    target.filter = 'blur(' + Math.max(0.5, polygon.feather * width) + 'px)';
    tracePolygon(target, polygon.points, width, height);
    target.fill();
    target.filter = 'none';
    target.globalCompositeOperation = 'destination-in';
    tracePolygon(target, polygon.points, width, height);
    target.fill();
    const w = right-left, h = bottom-top;
    context.drawImage(featherCanvas,left,top,w,h,left,top,w,h);
  } else {
    tracePolygon(context, polygon.points, width, height);
    context.fill();
  }
  context.restore();
}

const fillSources = new WeakMap();
export function sampleColorRegion(image, mark) {
  let source = fillSources.get(image);
  if (!source) {
    const {width,height} = maskSize(image.naturalWidth || image.width, image.naturalHeight || image.height, 640);
    const canvas = createCanvas(width,height), ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(image,0,0,width,height);
    source = {width,height, pixels:ctx.getImageData(0,0,width,height).data, selections:new Map()};
    fillSources.set(image,source);
  }
  const {width,height,selections} = source;
  const key = [mark.seed[0],mark.seed[1],mark.tolerance].join(':');
  if (selections.has(key)) return selections.get(key);
  const coverage = floodSelection(source.pixels,width,height,mark.seed,mark.tolerance);
  const canvas = createCanvas(width,height), ctx = canvas.getContext('2d'), result = ctx.createImageData(width,height);
  result.data.fill(255);
  let covered = 0;
  for (let i=0; i<coverage.length; i++) {
    result.data[i*4+3] = coverage[i];
    covered += coverage[i];
  }
  ctx.putImageData(result,0,0);
  if (selections.size >= 8) selections.delete(selections.keys().next().value);
  const selection = {canvas, fraction:covered / (255 * coverage.length)};
  selections.set(key,selection);
  return selection;
}

/** Returns a white image whose ALPHA is mask coverage (not opaque grayscale). */
export async function rasterizeMask(mask, imageWidth, imageHeight, options = {}) {
  const { width, height } = maskSize(imageWidth, imageHeight, options.maxSize || 1536);
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: Boolean(mask?.raster) });
  if (mask?.raster) {
    const image = options.loadAsset
      ? await options.loadAsset(mask.raster)
      : await loadImage(await (options.resolveAsset || (asset => asset.src))(mask.raster));
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const value = (pixels.data[index] * 0.2126 + pixels.data[index + 1] * 0.7152 + pixels.data[index + 2] * 0.0722) * pixels.data[index + 3] / 255;
      pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 255;
      pixels.data[index + 3] = Math.round(value);
    }
    context.putImageData(pixels, 0, 0);
  }
  let featherCanvas;
  for (const { kind, mark } of orderedMarks(mask)) {
    if (kind === 'fill') {
      context.save();
      context.globalCompositeOperation = mark.mode === 'erase' ? 'destination-out' : 'source-over';
      context.drawImage(sampleColorRegion(options.artwork,mark).canvas,0,0,width,height);
      context.restore();
    } else if (kind === 'stroke') paintStroke(context, mark, width, height);
    else {
      if (mark.feather > 0) featherCanvas ??= createCanvas(width,height);
      paintPolygon(context, mark, width, height, featherCanvas);
    }
  }
  return canvas;
}

/** RG contains image-space velocity (positive Y is down). Alpha is guide influence. */
export function rasterizeFlow(flows, imageWidth, imageHeight, maxSize = 512) {
  const { width, height } = maskSize(imageWidth, imageHeight, maxSize);
  const output = createCanvas(width, height);
  if (!flows?.length) return output;
  const context = output.getContext('2d');
  // Composite whole guides in authored order. A later arrow can redirect an
  // earlier one, without a segment overwriting its own upstream bend.
  for (const guide of flows) {
    const field = flowGuidePixels(guide, width, height);
    if (!field) continue;
    const stamp = createCanvas(field.width, field.height);
    stamp.getContext('2d').putImageData(new ImageData(field.pixels, field.width, field.height), 0, 0);
    context.drawImage(stamp, field.x, field.y);
  }
  return output;
}
