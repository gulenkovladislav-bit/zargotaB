import { coniferGLSL } from './conifer-shader.mjs';
import { createCanvas, maskSize } from './masks.mjs';

// Infer a root from the lower contour of each painted vertical span. An erased
// path or a gap in an imported PNG starts a new span with its own pinned root.
// R stores height above the root, G and B pack the span length in map units.
export function createGrassField(maskCanvas) {
  const { width, height } = maskSize(maskCanvas.width, maskCanvas.height, 1024);
  const field = createCanvas(width, height);
  const context = field.getContext('2d', { willReadFrequently: true });
  context.drawImage(maskCanvas, 0, 0, width, height);
  const mask = context.getImageData(0, 0, width, height).data;
  const result = context.createImageData(width, height);
  for (let x = 0; x < width; x++) {
    let top = 0;
    for (let y = 0; y <= height; y++) {
      if (y < height && mask[(y * width + x) * 4 + 3] >= 32) continue;
      const span = y - top;
      const encodedLength = Math.round(65535 * Math.max(0, span - 1) / height);
      for (let row = top; row < y; row++) {
        const i = (row * width + x) * 4;
        result.data[i] = Math.round(255 * (y - 1 - row) / Math.max(1, span - 1));
        result.data[i + 1] = encodedLength >> 8;
        result.data[i + 2] = encodedLength & 255;
        result.data[i + 3] = 255;
      }
      top = y + 1;
    }
  }
  context.putImageData(result, 0, 0);
  return field;
}

export const grassGLSL = `
${coniferGLSL}

float tuftBend(vec2 root, vec2 wind, float height, float flex, float lengthPx,
               float shortSide, float wavelength) {
  float phase = dot(root, wind) * 11. / wavelength - clock * 2.0;
  float variation = noise(root * (7. / wavelength));
  float gustFront = .5 + .5 * sin(phase * .57 + variation * 2.2);
  float sway = sin(phase + variation * 2.0) * (.67 + gust * gustFront * .60)
             + .16 + gust * gustFront * .32;
  float tip = smoothstep(.55, 1., height);
  float flutter = sin(phase * 2.31 + root.x * 92. / wavelength + variation * 4.)
                * (.035 + .11 * gust) * tip;
  float reach = min(lengthPx * .17, shortSide * .042) * sqrt(strength);
  return reach * (sway * flex * flex + flutter);
}

// A gust loads a long stem, then releases it. The damped response starts with
// zero velocity at maximum deflection and overshoots the rest position.
float reedBend(vec2 root, vec2 wind, float height, float flex, float lengthPx,
               float shortSide, float wavelength) {
  float variation = noise(root * (9. / wavelength));
  float following = clock * .32 - dot(root, wind) * 1.45 / wavelength + variation * .25;
  float phase = fract(following - height * height * .12);
  float released = max(phase - .26, 0.);
  float rebound = exp(-6.4 * released) *
    (cos(17.0 * released) + (6.4 / 17.0) * sin(17.0 * released));
  float push = smoothstep(.02, .26, phase) * rebound * (1. - smoothstep(.81, 1., phase));
  float sway = sin(TAU * following * 1.39 - height * .83) * .21;
  float reach = min(lengthPx * .26, shortSide * .066) * sqrt(strength);
  return reach * flex * flex * (sway + push * (.65 + .85 * gust));
}

vec2 meadowDisplacement(vec2 position, vec2 wind, float aboveRoot,
                        float lengthPx, float shortSide, float wavelength) {
  // The coordinates below live in the artwork. Broad masks have many small,
  // stationary root clusters throughout, even alongside their bottom edge.
  vec2 ground = position / shortSide;
  vec2 local = ground / (.048 * wavelength);
  local += 1.7 * vec2(noise(local * .29), noise(local * .29 + 14.3));
  vec2 rootDistance = sin(local * (TAU * .5));
  float flex = smoothstep(.12, 1.04, length(rootDistance));
  float edge = smoothstep(.75, max(2., .005 * shortSide), aboveRoot);
  float phase = dot(ground, wind) * 23. / wavelength - clock * 2.15;
  float variation = noise(ground * (8. / wavelength));
  float gustFront = smoothstep(-.65, .85, sin(phase * .70 + variation * 2.5));
  float sway = sin(phase + variation * 3.6) * (.58 + .45 * gust * gustFront)
             + .57 * gust * gustFront;
  float flutter = .18 * sin(local.x * 1.93 + local.y * .64 - clock * 3.9);
  float reach = min(lengthPx * .21, shortSide * .016) * sqrt(strength);
  return wind * reach * edge * flex * (sway + flutter);
}

vec4 grassPixel(vec2 uv, float mask, vec2 wind) {
  if (strength <= 0.) return vec4(0);
  if (brushProfile == 3 || brushProfile == 5) return coniferPixel(uv, mask, wind);
  vec3 plant = texture(flowImage, uv).rgb;
  float shortSide = min(imageSize.x, imageSize.y);
  float lengthPx = dot(plant.gb, vec2(256., 1.)) * imageSize.y / 257.;
  float aboveRoot = plant.r * lengthPx;
  vec2 position = uv * imageSize;
  float wavelength = max(.18, featureScale);
  vec2 offset;
  if (brushProfile == 1 || brushProfile == 6) {
    offset = meadowDisplacement(position, wind, aboveRoot, lengthPx, shortSide, wavelength);
  } else {
    float flex = smoothstep(.12, 1., plant.r);
    if (flex <= .0001) return vec4(0);
    vec2 root = (position + vec2(0., aboveRoot)) / shortSide;
    float bend = brushProfile == 2
      ? reedBend(root, wind, plant.r, flex, lengthPx, shortSide, wavelength)
      : tuftBend(root, wind, plant.r, flex, lengthPx, shortSide, wavelength);
    offset = wind * bend + vec2(0., bend * bend / max(2. * lengthPx, 1.));
  }
  vec2 displacement = offset / imageSize;
  vec2 source = uv - displacement;
  float inside = min(coverage(source), coverage(uv - displacement * .5));
  float weight = mask * opacity * smoothstep(.35, .96, inside);
  vec4 blade = texture(artwork, source);
  return vec4(blade.rgb, weight * blade.a * texture(artwork, uv).a);
}
`;
