// The painted flame or plume and the added atmospheric pass can be adjusted
// independently. Composite their coverage before blending with lower layers.
export const airGLSL = `
vec4 paintAndVapour(vec3 paint, float a, vec3 vapour, float b, float mask) {
  float alpha = a * (1.0 - b) + b;
  vec3 premultiplied = paint * a * (1.0 - b) + vapour * b;
  return vec4(premultiplied / max(alpha, 0.0001), alpha * mask * opacity);
}

vec3 convectSample(vec2 uv, vec2 shift) {
  float clearance = min(coverage(uv + 0.5 * shift), coverage(uv + shift));
  return guardedSample(uv, shift * smoothstep(0.15, 0.95, clearance));
}

vec3 convectPaint(vec2 uv, vec2 velocity, float cycle) {
  float a = fract(cycle), b = fract(cycle + 0.5);
  float blend = smoothstep(0.0, 1.0, abs(2.0 * a - 1.0));
  return mix(convectSample(uv, -velocity * (a - 0.5)),
             convectSample(uv, -velocity * (b - 0.5)), blend);
}

vec4 airPixel(vec2 uv, float mask, vec3 original, vec2 wind) {
  vec2 unit = min(imageSize.x,imageSize.y) / (960.0 * imageSize);
  vec2 p = uv / (unit * 65.0 * max(featureScale, 0.15));
  float value = dot(original, vec3(.25,.61,.14));
  float phaseOffset = 0.25 * noise(p * .61);
  if (material == 2) {
    float heat = smoothstep(.04,.35,original.r - original.b) * smoothstep(.19,.68,value);
    float root = smoothstep(.12,.88, coverage(uv + vec2(0.0,unit.y * 11.0)));
    float lick = sin(p.y * 4.2 + clock * 2.5 + noise(p) * 4.0);
    vec2 updraft = vec2(2.3 * lick + wind.x * 1.8, -15.0);
    vec3 painted = convectPaint(uv, unit * updraft * strength * root, clock * .69 + phaseOffset);
    float plume = cloud(p * vec2(3.0,1.3) + vec2(.17 * lick, clock * 2.3));
    float tongues = smoothstep(.31,.83,plume + mask * .18);
    float flicker = .82 + .13 * sin(clock * 7.2 + p.x) + .05 * sin(clock * 11.7);
    vec3 flame = mix(vec3(.73,.14,.018),vec3(1.0,.82,.36),tongues * tongues);
    float emission = tongues * flicker * strength * surfaceDetail * mix(.83,.43,heat);
    return paintAndVapour(painted,heat * strength,flame,emission,mask);
  }
  bool smoke = material == 3;
  float eddy = noise(p * .83 - wind * clock * .16);
  vec2 crossWind = vec2(-wind.y,wind.x);
  vec2 motion = wind * (smoke ? 19.0 : 12.0)
              + crossWind * (eddy - .5) * (smoke ? 27.0 : 9.0) * mix(.35, 1.65, gust);
  if (smoke) motion.y -= 5.0;
  float chroma = max(original.r,max(original.g,original.b)) - min(original.r,min(original.g,original.b));
  float haze = (1.0-smoothstep(.09,.26,chroma)) * smoothstep(smoke ? .18 : .37,smoke ? .58 : .73,value);
  vec3 painted = convectPaint(uv, unit * motion * strength, clock * (smoke ? .39 : .23) + phaseOffset);
  float density = cloud(p * (smoke ? 1.65 : .75) - wind * clock * (smoke ? .24 : .13) + crossWind * (eddy-.5) * gust);
  vec3 tint = smoke ? vec3(.29,.28,.25) : vec3(.73,.76,.70);
  float alpha = smoothstep(.23,.83,density) * strength * .74 * surfaceDetail;
  return paintAndVapour(painted,haze * strength,tint,alpha,mask);
}
`;
