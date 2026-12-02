// Each event has a landing site in artwork space. The fall, brief contact
// and fading ground mark all use that same site. The maximum flight spans
// one adjacent row, so a pixel only visits two candidates per depth plane.
export const weatherGLSL = `
uniform sampler2D weatherWaterMask;
uint precipitationHash(uint n) {
  n = (n ^ (n >> 16u)) * 0x7feb352du;
  n = (n ^ (n >> 15u)) * 0x846ca68bu;
  return n ^ (n >> 16u);
}
vec4 precipitationRandom(uint value) {
  uvec4 bytes = uvec4(value, value >> 8u, value >> 16u, value >> 24u) & 255u;
  return (vec4(bytes) + 0.5) / 256.0;
}

// Return coverage of airborne pigment, light contact and dark contact.
// Local offsets are expressed in (crosswind, fall) coordinates.
vec3 precipitationEvent(bool snow, vec2 field, vec2 pitch, ivec2 cell, uint seed,
                        float columnOffset, vec2 bandOffset, float depth, vec2 fall,
                        vec2 across, vec2 unitsPerUV, float aa) {
  uint id = uint(cell.x) * 2246822519u ^ uint(cell.y) * 3266489917u ^ seed;
  vec4 rhythm = precipitationRandom(precipitationHash(id));
  float rate = (snow ? 0.62 : 1.88) * mix(0.76, 1.26, rhythm.x);
  float cycles = clock * rate + rhythm.y;
  vec4 pick = precipitationRandom(precipitationHash(id ^ (uint(int(floor(cycles))) + 1u) * 747796405u));
  float population = smoothstep(pick.w - 0.075, pick.w + 0.075, strength);
  if (population < .001) return vec3(0);

  vec2 site = (vec2(cell) + mix(vec2(.21,.13),vec2(.79,.87),pick.xy)) * pitch;
  site.y += columnOffset;
  vec2 relative = field - site;
  vec2 groundField = site - bandOffset;
  vec2 landingUV = (across*groundField.x + fall*groundField.y) / unitsPerUV;
  float size = mix(.72, 1.23, pick.z) * (snow ? mix(1.35,3.0,depth) : mix(.65,1.14,depth));
  float phase = fract(cycles);
  float touchdown = mix(.49, .67, rhythm.z);
  float flight = min(phase / touchdown, 1.0);
  float landed = max(0.0, (phase - touchdown) / (1.0 - touchdown));
  float distancePx = pitch.y * mix(.49, .77, pick.z);
  vec3 ink = vec3(0);

  if (phase < touchdown) {
    float height = 1.0 - flight;
    float wind = 0.0;
    if (snow) {
      // The sideways drift also decays into the particular landing site.
      wind = (sin(flight * (4.8 + 1.7 * rhythm.y) + rhythm.w * TAU)
              + .28 * sin(flight * 9.7 + pick.x * TAU))
             * sin(flight * 3.14159265) * pitch.x * (.035 + .10 * gust);
    }
    vec2 fromHead = relative + vec2(-wind, height * distancePx);
    float fadeIn = smoothstep(0.0, snow ? .12 : .065, flight);
    if (snow) {
      float twist = sin(flight * 4.4 + rhythm.w * TAU);
      float edge = length(fromHead * vec2(1.0 + .24 * twist,1.0));
      ink.x = (1.0-smoothstep(size*.56,size+aa,edge)) * (.90 + .10 * twist);
    } else {
      float trail = mix(10.0,24.0,depth) * (.78 + .34 * pick.x);
      // The visible tail contracts in the last few frames before impact.
      trail *= smoothstep(0.0,.14,height);
      float along = clamp(-fromHead.y,0.0,trail);
      float taper = 1.0 - along / max(0.01,trail);
      float edge = length(vec2(fromHead.x, fromHead.y + along));
      ink.x = (1.0 - smoothstep(size * (.28+.34*taper),size+aa,edge)) * (.21+.79*taper);
    }
    ink.x *= fadeIn;
  } else if (impact > .001) {
    if (max(abs(relative.x),abs(relative.y)) > 11.0 + 1.5*aa) return vec3(0);
    float water = texture(weatherWaterMask,landingUV).a;
    float t = landed;
    if (snow) {
      // Compress on contact, then let the settled crystal shrink and melt.
      t = min(1.0,t*mix(1.0,2.6,water));
      float reach = size * (1.0 - smoothstep(.22,.96,t));
      vec2 onGround = relative * vec2(.87,1.29);
      float radius = length(onGround);
      float core = 1.0 - smoothstep(reach*.48,reach+aa*.7,radius);
      float imprint = 1.0 - smoothstep(reach*.75,reach*1.65+aa,length(onGround-vec2(.12,.38)*size));
      float tail = 1.0 - smoothstep(.28,1.0,t);
      ink.yz = vec2(core * tail, imprint * tail * .36) * impact;
    } else {
      float scalePx = mix(.73,1.25,depth) * mix(.82,1.18,pick.z);
      // The impact expands from the exact position of the falling head.
      vec2 ground = relative / scalePx;
      float r = length(ground * vec2(.89,1.13));
      float expansion = 1.0 - (1.0-t)*(1.0-t);
      float radius = .30 + 6.7 * expansion;
      float rim = 1.0 - smoothstep(.30,.80 + aa/scalePx,abs(r-radius));
      float center = 1.0 - smoothstep(.42,1.45+aa/scalePx,r);
      float fading = 1.0 - smoothstep(.13,.88,t);
      float glint = .66 + .34 * clamp(dot(ground,vec2(-.5,-.7))/max(r,.1),-1.0,1.0);
      float flash = center * (1.0-smoothstep(.0,.22,t));
      float hop = min(t/.57,1.0);
      float lift = sin(hop*3.14159265);
      vec2 splashA = vec2((3.2+pick.x)*hop, 1.2*hop-4.0*lift);
      vec2 splashB = vec2(-(2.4+pick.y)*hop, 1.5*hop-2.5*lift);
      float speck = min(length(ground-splashA),length(ground-splashB));
      float spray = (1.0-smoothstep(.2,.84+aa/scalePx,speck)) * (1.0-smoothstep(.18,.57,t));
      ink.y = (flash + mix(spray,rim*glint*fading,water)) * impact;
      float stain = 1.0 - smoothstep(radius*.33,radius+aa/scalePx,r);
      float wetSpot = 1.0 - smoothstep(.65,1.55 + 1.65*expansion+aa/scalePx,r);
      ink.z = mix(wetSpot*.78,stain*.46,water) * (1.0-smoothstep(.16,1.0,t)) * impact;
    }
  }
  if (max(ink.x,max(ink.y,ink.z)) < .0005) return vec3(0);
  float exposed = coverage(landingUV) * texture(artwork,landingUV).a;
  return ink * exposed * population * mix(.62,1.0,depth);
}

vec3 precipitationBand(bool snow, vec2 field, vec2 pitch, vec2 offset, uint seed,
                       float depth, vec2 fall, vec2 across, vec2 unitsPerUV, float aa) {
  field += offset;
  int column = int(floor(field.x / pitch.x));
  float columnOffset = precipitationRandom(precipitationHash(uint(column) ^ seed)).x * pitch.y;
  int row = int(floor((field.y - columnOffset) / pitch.y));
  vec3 ink = vec3(0);
  for (int i=0;i<2;i++) {
    ink += precipitationEvent(snow,field,pitch,ivec2(column,row+i),seed,columnOffset,
                              offset,depth,fall,across,unitsPerUV,aa);
  }
  return ink;
}

vec4 weatherPixel(int kind, vec2 screen, vec2 uv, float mask) {
  vec2 unitsPerUV = imageSize * (1080.0 / min(imageSize.x,imageSize.y)) / max(.22,featureScale);
  vec2 p = uv * unitsPerUV;
  vec2 fall = vec2(cos(direction),sin(direction));
  vec2 across = vec2(fall.y,-fall.x);
  vec2 field = vec2(dot(p,across),dot(p,fall));
  float aa = clamp(max(length(dFdx(p)),length(dFdy(p))) * .58,.24,3.3);
  bool snow = kind == 7;
  vec3 ink;
  if (snow) {
    ink = precipitationBand(true,field,vec2(27,41),vec2(13,27),41u,.14,fall,across,unitsPerUV,aa)
        + precipitationBand(true,field,vec2(46,66),vec2(33,8),83u,.62,fall,across,unitsPerUV,aa)
        + precipitationBand(true,field,vec2(79,105),vec2(57,76),173u,1.0,fall,across,unitsPerUV,aa);
  } else {
    ink = precipitationBand(false,field,vec2(26,52),vec2(13,27),37u,.24,fall,across,unitsPerUV,aa)
        + precipitationBand(false,field,vec2(44,84),vec2(31,6),127u,1.0,fall,across,unitsPerUV,aa);
  }
  float total = ink.x + ink.y + ink.z;
  if (total < .001) return vec4(0);
  vec3 art = texture(artwork,uv).rgb;
  float value = dot(art, vec3(.21,.72,.07));
  float brightGround = smoothstep(.59,.94,value);
  vec3 air = mix(snow ? vec3(.97,.985,1.0) : vec3(.86,.93,.98),
                 snow ? vec3(.57,.67,.76) : vec3(.36,.48,.57),brightGround);
  vec3 ground = mix(vec3(.92,.96,.98),vec3(.60,.70,.78),brightGround);
  vec3 damp = art * (snow ? .69 : .56);
  vec3 color = (air * ink.x + ground * ink.y + damp * ink.z) / total;
  return vec4(color,min(.98,total) * mask * opacity * smoothstep(0.0,.12,strength));
}
`;
