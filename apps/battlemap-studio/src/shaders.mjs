import { fogVolumeGLSL } from './fog-volume.mjs';
import { airGLSL } from './air-shader.mjs';
import { atmosphereGLSL } from './atmosphere-shader.mjs';
import { grassGLSL } from './grass-shader.mjs';
import { waterGLSL } from './water-shader.mjs';
import { weatherGLSL } from './weather-shader.mjs';

// Original shader code. Mask coordinates always refer to the unmodified source.
export const vertexShader = `#version 300 es
in vec2 position;
out vec2 screenUV;
void main() {
  screenUV = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
  gl_Position = vec4(position, 0.0, 1.0);
}`;

export const fragmentShader = `#version 300 es
precision highp float;
in vec2 screenUV;
out vec4 pixel;
uniform sampler2D artwork;
uniform sampler2D maskImage;
uniform sampler2D flowImage;
uniform mat3 inverseView;
uniform vec2 viewport;
uniform vec2 imageSize;
uniform float clock;
uniform int material;
uniform float opacity;
uniform float speed;
uniform float strength;
uniform float featureScale;
uniform float direction;
uniform int brushProfile;
uniform bool rockyShore;
uniform vec4 beaconGuide;
uniform float bankWidth;
uniform float impact;
uniform float foam;
uniform float surfaceDetail;
uniform float gust;
uniform float revealProgress;
uniform vec4 grid; // spacing in CSS px, offsetX, offsetY, opacity
uniform vec3 gridColor;
const float TAU = 6.28318530718;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float cloud(vec2 p) {
  float n = noise(p) * 0.57;
  n += noise(p * 2.03 + 7.1) * 0.28;
  n += noise(p * 4.11 - 3.8) * 0.15;
  return n;
}
float coverage(vec2 uv) {
  if (any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1)))) return 0.0;
  return texture(maskImage, uv).a;
}
float safeEdge(vec2 uv, vec2 distance) {
  float value = min(coverage(uv + vec2(distance.x,0)), coverage(uv - vec2(distance.x,0)));
  value = min(value, min(coverage(uv + vec2(0,distance.y)), coverage(uv - vec2(0,distance.y))));
  value = min(value, min(coverage(uv + distance * .707), coverage(uv - distance * .707)));
  value = min(value, min(coverage(uv + vec2(distance.x,-distance.y) * .707),
                         coverage(uv + vec2(-distance.x,distance.y) * .707)));
  return smoothstep(0.08, 0.92, value);
}
vec3 guardedSample(vec2 uv, vec2 displacement) {
  // Both the destination and the source must belong to this material.
  // This keeps protected rocks/bridges from being pulled into animated water.
  float valid = smoothstep(0.25, 0.98, coverage(uv + displacement));
  return texture(artwork, clamp(uv + displacement * valid, vec2(0), vec2(1))).rgb;
}

${waterGLSL}
${grassGLSL}
${weatherGLSL}
${airGLSL}
${atmosphereGLSL}

${fogVolumeGLSL}

void main() {
  vec2 screen = screenUV * viewport;
  vec2 uv = (inverseView * vec3(screen, 1.0)).xy;
  if (any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1)))) {
    pixel = vec4(0); return;
  }
  if (material == -1) {
    pixel = texture(artwork, uv); return;
  }
  // All closed zones share one opaque cloud field; no sample of the terrain
  // enters its colour, even where bright artwork lies directly beneath.
  if (material == 9) {
    vec4 cover = texture(maskImage,uv);
    float amount = mix(cover.r,cover.g,revealProgress);
    if (amount < .001) {pixel=vec4(0); return;}
    vec2 map=uv*imageSize/min(imageSize.x,imageSize.y);
    float coastal = mix(cover.b, cover.a, revealProgress) / amount;
    pixel=fogBank(map,amount,clamp(coastal,0.,1.));
    return;
  }
  if (material == 8) {
    vec2 cell = (screen - grid.yz) / max(grid.x, 2.0);
    vec2 distanceToLine = abs(fract(cell + 0.5) - 0.5) * grid.x;
    float line = 1.0 - smoothstep(0.3, 1.0, min(distanceToLine.x, distanceToLine.y));
    pixel = vec4(gridColor, line * grid.w); return;
  }
  float mask = coverage(uv);
  if (mask < 0.001 || opacity < 0.001) { pixel = vec4(0); return; }
  vec3 original = texture(artwork, uv).rgb;
  vec2 p = uv * imageSize / (70.0 * max(featureScale, 0.1));
  float t = clock;
  vec2 wind = vec2(cos(direction), sin(direction));

  if (material == 6 || material == 7) {
    pixel = weatherPixel(material,screen,uv,mask); return;
  }
  if (material == 0) {
    pixel = waterPixel(uv,mask,original,wind); return;
  }
  if (material == 1) {
    pixel = grassPixel(uv,mask,wind); return;
  }
  if (material == 2 || material == 3 || material == 4) {
    pixel = airPixel(uv,mask,original,wind); return;
  }
  if (material == 5) {
    if (brushProfile > 0) {
      pixel = atmospherePixel(uv,mask,original,wind); return;
    }
    float shimmer = 0.88 + 0.08 * sin(t * 2.3) + 0.04 * sin(t * 5.7 + p.x);
    vec3 illuminated = original + vec3(1.0, 0.67, 0.26) * strength * 0.42 * shimmer;
    pixel = vec4(illuminated, mask * opacity); return;
  }
  pixel = vec4(0);
}`;
