// A repeatable scalar lattice shared by the low cloud and its shearing veil.
// Hardware trilinear filtering takes eight density samples per lookup.
const side = 32;
const lattice = new Uint8Array(side ** 3);
let seed = 0x67b9021;
for (let i = 0; i < lattice.length; i++) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  lattice[i] = seed >>> 24;
}

export function makeFogVolume(gl) {
  const volume = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, volume);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, side, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, lattice);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
    gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);
  }
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_3D);
  return volume;
}

export const fogVolumeGLSL = `
uniform highp sampler3D fogVolume;
float vapourNoise(vec3 p) {
  return texture(fogVolume, (p + .5) / 32.).r;
}

// Separate octaves rotate around all three axes so no slice follows a grid.
const mat3 cloudTurn = mat3(.80,.60,0., -.48,.64,.60, .36,-.48,.80);
float vapour(vec3 p) {
  float n = vapourNoise(p) * .46;
  p = cloudTurn * p * 2.12 + vec3(2.5,8.2,4.);
  n += vapourNoise(p) * .27;
  p = cloudTurn * p * 2.09 + vec3(6.,1.7,2.);
  n += vapourNoise(p) * .16;
  p = cloudTurn * p * 2.06 + vec3(4.,8.,2.2);
  n += vapourNoise(p) * .08;
  return n + .03 * vapourNoise(cloudTurn * p * 2.01);
}

vec4 fogBank(vec2 map, float amount, float coastal) {
  vec2 wind = vec2(.9798,-.20);
  vec2 coast = vec2(dot(map,wind), dot(map,vec2(-wind.y,wind.x)));
  vec2 low = coast - clock * vec2(.0028,.00022);
  vec2 high = coast - clock * vec2(.0042,-.00015);
  vec3 bend = vec3(low * 21., clock * .016);
  vec2 curl = vec2(vapourNoise(bend + 6.3), vapourNoise(bend.yzx + 9.7)) - .5;
  vec2 stretch = mix(vec2(43.,54.),vec2(40.,72.),coastal);
  vec3 p = vec3(low * stretch + 1.35 * curl, clock * .047);
  float roll = vapour(p + vec3(8.4,1.9,2.1));
  vec2 shear = vec2((roll-.5)*.016 + curl.y*.006, (roll-.5)*.012 + curl.x*.008);
  vec3 veil = vec3((high+shear)*vec2(91.,172.),.8+clock*.065);
  float fine = vapour(veil);
  // Three optical depths, seen toward the ground. A nearby sample towards
  // the moon estimates whether a bank shades the surface immediately below.
  vec3 ray = vec3(.49,.82,-.72);
  vec3 toLight = vec3(-.4,-.78,.61);
  float transmission = 1.;
  float scattered = 0.;
  float thickness = 0.;
  for (int i=0;i<3;i++) {
    float depth=float(i);
    vec3 slice=p + vec3(8.4,1.9,2.1) + depth*ray;
    float mass = i==0 ? roll : vapour(slice);
    float density = smoothstep(.30,.68,mass+(fine-.5)*(.48-.10*depth));
    float shadow = vapourNoise(slice+toLight) - vapourNoise(slice);
    float lighting = clamp(.49 + .65*(mass-.5) - 1.26*shadow + .55*(fine-.5),0.,1.);
    scattered += transmission*density*lighting;
    thickness += transmission*density;
    transmission *= 1. - density*.76;
  }
  float light = scattered/max(thickness,.001);
  float curls = smoothstep(.40,.62,fine) * smoothstep(.43,.66,roll);
  vec3 shadow = mix(vec3(.110,.155,.186),vec3(.096,.136,.181),coastal);
  vec3 lit = mix(vec3(.420,.503,.535),vec3(.454,.530,.595),coastal);
  vec3 colour = mix(shadow,lit,clamp(light*.94+curls*.11,0.,1.));
  float fringe = 1.-smoothstep(.25,.87,amount);
  float density = clamp(.20+.99*thickness + (1.5+fringe*.9)*(fine-.5),.12,1.85);
  // The long ends are a thinner stratum close to the ground. A frosted,
  // equally bright tip on every tendril would expose the painted silhouette.
  density *= 1.-.25*fringe;
  colour *= 1.-.18*fringe;
  // Beer-Lambert transmission gives thin filaments a soft fringe. The
  // authored zero and full endpoints always stay clear and opaque.
  float alpha = 1. - pow(1.-amount,density);
  return vec4(colour,alpha);
}
`;
