// Radiance for the four portable atmospheric brushes. Coordinates are measured
// in short image sides, so a 4K export has the same scene as its small preview.
export const atmosphereGLSL = `
vec3 forestLight(vec2 map, vec3 paint, vec2 axis, bool moon) {
  vec2 across = vec2(-axis.y, axis.x);
  vec2 p = vec2(dot(map, across), dot(map, axis)) / max(.15, featureScale);
  float sway = .0018 + gust * .009;
  vec2 bend = vec2(sin(clock * .46 + p.y * 3.8), sin(clock * .31 - p.x * 3.1));
  vec2 leaves = p + sway * bend;
  // Long gaps between trees admit shafts. Smaller, uneven openings between
  // needles break them up on the ground. Both use stable canopy coordinates.
  float gaps = cloud(vec2(leaves.x * 11., leaves.y * 2.2) + vec2(5.7, 1.6));
  float shafts = smoothstep(.34, .68, gaps);
  float canopy = cloud(leaves * vec2(26., 18.) + vec2(-2.3, 7.1));
  float dapples = smoothstep(.33, .69, canopy);
  float luma = dot(paint, vec3(.27,.59,.14));
  float bounce = mix(.16, 1., smoothstep(.018, moon ? .26 : .40, luma));
  if (moon) {
    float pool = .07 + shafts * (.20 + .32 * dapples);
    return vec3(.35, .59, .86) * (pool * bounce + .018 * shafts);
  }
  float opening = .06 + shafts * (.21 + .65 * dapples);
  return vec3(.99, .74, .37) * (opening * bounce + .038 * shafts);
}

vec3 airborneMotes(vec2 map, vec2 wind, bool insect, bool nearPlane) {
  float spacing = insect ? .122 : (nearPlane ? .125 : .064);
  float cellSize = spacing * max(featureScale, .15);
  float drift = insect ? .018 : (nearPlane ? .16 : .095);
  vec2 field = map / cellSize - wind * drift * clock;
  // Each luminous footprint fits inside its moving cell. It can drift beyond
  // any fixed part of the painting without wrapping or respawning on screen.
  vec2 cell = floor(field) + (nearPlane ? vec2(17., -42.) : vec2(0.));
  float aa = max(.001, .5 * (length(dFdx(field)) + length(dFdy(field))));
  float id = hash(cell + vec2(23.4, 11.7));
  if (id < (insect ? .17 : nearPlane ? .58 : .36)) return vec3(0.);
  vec2 origin = vec2(hash(cell + vec2(4.1, 15.7)), hash(cell - vec2(9.5, .3)));
  float phase = TAU * id;
  vec2 flutter = vec2(sin(clock * (.42 + .63 * origin.y) + phase),
                      sin(clock * (.55 + .42 * origin.x) - phase));
  flutter += .28 * vec2(sin(clock * 1.53 + phase * 3.), cos(clock * 1.29 - phase * 4.));
  vec2 center = .26 + .48 * origin + flutter * mix(.037, .095, gust);
  vec2 delta = fract(field) - center;
  float d = length(delta);
  // A fixed world-size core keeps its energy at fractional pixel sizes on
  // the TV. Its penumbra is soft enough to move smoothly between texels.
  float radius = insect ? mix(.008, .015, origin.x) : mix(.010, .022, origin.x);
  float variance = radius * radius + .13 * aa * aa;
  float core = radius * radius / variance * exp(-.5 * dot(delta,delta) / variance);
  if (insect) {
    float pulse = .5 + .5 * sin(clock * (.67 + .83 * origin.y) + phase * 3.
                       + .67 * sin(clock * .49 + phase));
    float blink = .025 + .975 * smoothstep(.19, .93, pulse);
    float halo = exp(-.5 * dot(delta,delta) / .00165) * (1. - smoothstep(.11,.136,d));
    return blink * (vec3(1., .94, .54) * core + vec3(.62, .75, .21) * halo * .24);
  }
  float glint = .46 + .45 * (.5 + .5 * sin(clock * (.38 + .75 * id) + phase * 4.));
  vec3 hue = mix(vec3(.98, .69, .32), vec3(1., .92, .65), origin.y);
  return hue * glint * core * (nearPlane ? .94 : .79);
}

// Project the sweep of a horizontal lantern onto the oblique map. Store the
// lens and the first bearing on the artwork, independent of the GM's camera.
vec3 lighthouseLight(vec2 uv) {
  vec2 metric = imageSize / min(imageSize.x, imageSize.y);
  vec2 projection = vec2(1., .39);
  vec2 bearing = (beaconGuide.zw - beaconGuide.xy) * metric / projection;
  vec2 offset = (uv - beaconGuide.xy) * metric / projection;
  float reach = max(length(bearing), .001);
  float distanceFromLens = length(offset);
  float angle = atan(bearing.y, bearing.x) + direction + clock * .51;
  vec2 axis = vec2(cos(angle), sin(angle));
  float along = dot(offset, axis);
  float lateral = abs(dot(offset, vec2(-axis.y, axis.x)));
  float spread = max(.001, max(along, 0.) * (.045 + .073 * featureScale));
  float crossSection = lateral / spread;
  float cone = exp(-1.5 * crossSection * crossSection)
             + .16 * exp(-.26 * crossSection * crossSection);
  float radial = max(0., 1. - distanceFromLens / reach);
  float mist = mix(1., .77 + .45 * noise(offset * 19. + vec2(clock * .07, 0.)), gust);
  float beam = smoothstep(-.0001, .002, along) * cone * radial * radial * mist;
  float lens = exp(-distanceFromLens * distanceFromLens / .000013);
  return vec3(1., .83, .54) * (.78 * beam + lens * .32);
}

vec4 atmospherePixel(vec2 uv, float mask, vec3 paint, vec2 wind) {
  vec2 map = uv * imageSize / min(imageSize.x, imageSize.y);
  vec3 light;
  if (brushProfile <= 2) {
    light = forestLight(map, paint, wind, brushProfile == 2);
  } else if (brushProfile == 3) {
    light = airborneMotes(map, wind, false, false) + airborneMotes(map, wind, false, true);
  } else if (brushProfile == 4) {
    light = airborneMotes(map, wind, true, false);
  } else {
    light = lighthouseLight(uv);
  }
  return vec4(clamp(light * (mask * opacity * strength), 0., 1.), 0.);
}
`;
