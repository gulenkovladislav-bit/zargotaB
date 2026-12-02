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

// Two decks of mist at different heights shear past one another. Only the
// feather of the authored mask breaks into streamers; its core stays opaque.
vec4 seaBank(vec2 map, float amount) {
  vec2 wind = vec2(.9798, -.2);
  vec2 coast = vec2(dot(map, wind), dot(map, vec2(-wind.y, wind.x)));
  vec2 low = coast - clock * vec2(.0028, .00022);
  vec2 high = coast - clock * vec2(.0042, -.00015);
  vec2 eddy = vec2(noise(low * 13. + vec2(4.9, 2.3)),
                   noise(low * 16. + vec2(8.7, 1.5))) - .5;
  vec2 mound = low * vec2(27., 33.) + vec2(3.2, 8.1) + 1.6 * eddy;
  float body = cloud(mound);
  float slope = noise(mound + vec2(-.04, -.14)) - noise(mound);
  high.y += .024 * eddy.x + .012 * (body - .5);
  vec2 crest = high * vec2(34., 83.) + eddy * vec2(.5, .9);
  float upper = cloud(crest + vec2(6.2, 1.7));
  float strands = noise(high * vec2(54., 181.) + vec2(3.8, 2.5 * upper));
  float volume = mix(body, upper, .21 + .14 * (1. - amount)) + .42 * slope;
  vec3 shadow = vec3(.058, .090, .140);
  vec3 midtone = vec3(.148, .193, .254);
  vec3 silver = vec3(.328, .385, .464);
  vec3 colour = mix(shadow, midtone, smoothstep(.22, .52, volume));
  float light = smoothstep(.41, .77, volume + (strands - .5) * .035);
  colour = mix(colour, silver, light);
  // Wind-carved gaps collect on the fringe and diminish towards either end
  // of the alpha ramp. Neither lighting nor density samples the map artwork.
  float erosion = (body - .5) * .78 + (upper - .5) * .76 + (strands - .5) * .20;
  float alpha = clamp(amount + 4. * amount * (1. - amount) * erosion, 0., 1.);
  return vec4(colour, alpha);
}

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
    if (coastal >= .999) {pixel=seaBank(map, amount);return;}
    vec2 wind=clock*vec2(.019,-.008);
    vec2 p=map*vec2(3.5,5.3)-wind;
    float swell=cloud(p*.84+vec2(4.7,-1.2));
    float mist=cloud(p*1.8+vec2(2.1*swell,-2.6*swell)+wind*.81);
    float wisps=noise(p*vec2(3.1,5.8)+vec2(swell*3.,mist*2.)-wind*.5);
    float light=smoothstep(.17,.82,.50*swell+.39*mist+.11*wisps);
    vec3 fog=mix(vec3(.065,.105,.157),vec3(.34,.415,.456),light);
    float edge=amount*(1.-amount);
    float alpha=clamp(amount+edge*(mist-.5)*.85,0.,1.);
    pixel=vec4(fog,alpha);
    if (coastal > .001) pixel=mix(pixel,seaBank(map,amount),coastal);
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
