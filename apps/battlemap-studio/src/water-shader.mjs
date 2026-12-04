// Two copies of the painted water follow the artist's stationary velocity field.
// Their sampling paths are half a cycle apart. Only a fully transparent copy
// wraps to the start of its path. No frame is fed back into the next one.
export const waterGLSL = `
uniform sampler2D bankImage;

float bankUnits(float encoded) { return encoded * encoded * 256.0; }

vec2 currentDirection(vec2 uv, vec2 backgroundFlow) {
  vec4 guide = texture(flowImage, uv);
  if (guide.a < .01) return backgroundFlow;
  vec2 local = guide.rg * 2.0 - 1.0;
  if (guide.a >= .78) return normalize(local + vec2(1e-7, 0));
  // Angle interpolation also handles a guide opposing the background flow.
  float turn = atan(backgroundFlow.x * local.y - backgroundFlow.y * local.x,
                    dot(backgroundFlow, local));
  float angle = direction + turn * smoothstep(.01, .78, guide.a);
  return vec2(cos(angle), sin(angle));
}

vec2 runningDirection(vec2 uv, vec2 downstream) {
  vec2 heading = currentDirection(uv, downstream);
  if (brushProfile >= 2) return heading;
  bool stream = brushProfile == 1;
  vec4 field = texture(bankImage, uv);
  float distance = bankUnits(field.r);
  float nearBank = 1.0 - (stream
      ? smoothstep(24.0, 72.0 + 80.0 * bankWidth, distance)
      : smoothstep(3.0, 11.0 + 23.0 * bankWidth, distance));
  if (nearBank <= .001) return heading;
  vec2 doubled = field.ba * 2.0 - 1.0;
  float confidence = smoothstep(.1, .75, length(doubled));
  // Project onto the unoriented bank tangent. This matrix is axis*axis^T:
  // both sides of a rock agree right across the half-angle seam. At a head-on
  // collision the turn grows continuously to either side of the stagnation point.
  vec2 axis = doubled / max(length(doubled), .001);
  vec2 bankHeading = .5 * (heading +
      vec2(axis.x*heading.x + axis.y*heading.y, axis.y*heading.x - axis.x*heading.y));
  // An unguided stream across the compass still needs a consistent downstream
  // sense on its centreline. A small bias is enough for a perpendicular channel.
  if (stream && dot(bankHeading,bankHeading) < .08) {
    vec2 across = vec2(-heading.y, heading.x);
    vec2 bankAcross = .5 * (across +
        vec2(axis.x*across.x + axis.y*across.y, axis.y*across.x - axis.x*across.y));
    bankHeading += .14 * (1.0-smoothstep(0.,.08,dot(bankHeading,bankHeading))) * bankAcross;
  }
  return normalize(mix(heading, bankHeading, (stream?.965:.92) * nearBank * confidence));
}

float waterStepFraction(vec2 start, vec2 stepUV) {
  // Stop at the first bank or cut-out on this short segment. Shortening a
  // blocked path continuously avoids pulling a duplicate bridge into the water.
  float midMask = coverage(start + stepUV * .5);
  float endMask = coverage(start + stepUV);
  if (min(midMask, endMask) >= .90) return 1.0;
  float lo = midMask >= .90 ? .5 : 0.0, hi = lo + .5;
  for (int j = 0; j < 4; j++) {
    float fraction = .5 * (lo + hi);
    if (coverage(start + stepUV * fraction) >= .90) lo = fraction;
    else hi = fraction;
  }
  return lo;
}

vec3 sampleWaterPath(vec2 dest, float travel, float span, vec2 unitUV,
                     vec2 tangent, vec2 backgroundFlow, vec3 original) {
  // Inspect twice the maximum travel along the curved guide before choosing
  // a source position. Clamping every arriving pixel to the last wet texel
  // would stretch one row of shoreline paint across the moving surface.
  vec2 path[5] = vec2[5](dest,dest,dest,dest,dest);
  vec2 uv = dest;
  vec2 stepUnits = -sign(travel) * (span / 8.0) * unitUV;
  float openPath = 1.0;
  for (int i = 0; i < 8; ++i) {
    tangent = runningDirection(uv + .5 * stepUnits * tangent, backgroundFlow);
    vec2 delta = stepUnits * tangent;
    float available = waterStepFraction(uv, delta);
    if (i < 4) path[i + 1] = uv + delta;
    if (available < 1.0) {
      openPath = (float(i) + available) / 8.0;
      break;
    }
    uv += delta;
  }
  // Reduce local speed continuously over the approach to the bank. Along a
  // straight path this mapping retains at least 25% of the source gradient
  // even at peak travel, so neighbouring pixels keep distinct source colors.
  float lengthInSteps = 8.0 * abs(travel) / span * smoothstep(0.0, 1.0, openPath);
  int segment = min(3, int(floor(lengthInSteps)));
  uv = mix(path[segment], path[segment + 1], lengthInSteps - float(segment));
  // The four color texels in the sampler footprint must all be on water.
  vec2 footprint = .65 / imageSize;
  float interior = min(min(coverage(uv + footprint), coverage(uv - footprint)),
                       min(coverage(uv + vec2(footprint.x,-footprint.y)),
                           coverage(uv + vec2(-footprint.x,footprint.y))));
  vec4 transported = texture(artwork, uv);
  return mix(original, transported.rgb,
             smoothstep(.32, .90, interior) * transported.a);
}

vec3 waveSample(vec2 uv, vec2 offset, vec2 unitUV, float bank, vec3 original) {
  // Keep the whole sampler footprint wet. A gentle taper retains shoreline
  // detail where the desired orbital excursion exceeds the local clearance.
  offset *= min(1., .65 * bank / max(length(offset), .001));
  vec2 shift = offset * unitUV;
  vec4 source = texture(artwork, uv - shift);
  float inside = min(coverage(uv - shift), coverage(uv - .5*shift));
  return mix(original, source.rgb, source.a * smoothstep(.35,.97,inside));
}

vec3 seaFoamColor(vec3 water) {
  // White water shares the ambient light and color of the painted scene.
  // Preserve the hue of a night sea even at full foam intensity.
  float light = dot(water, vec3(.2126,.7152,.0722));
  return min(vec3(.986), mix(water,vec3(light),.37)*1.20 + .025 + .43*sqrt(light));
}

vec4 swellPixel(vec2 uv, vec2 plane, vec2 unitUV, vec2 heading, float mask, vec3 original) {
  float scale = max(.26,featureScale);
  float bank = bankUnits(texture(bankImage, uv).r);
  vec2 across = vec2(-heading.y, heading.x);
  // Long travelling swells carry painted features around elliptical paths.
  // Blend spatial packets for continuous phase where a local guide turns.
  vec2 pos = plane / (360.0 * scale);
  vec2 cell = floor(pos), f = fract(pos), blend = f*f*(3.0-2.0*f);
  vec2 orbit = vec2(0);
  float crest = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 corner = vec2(i,j);
    vec2 q = (f - corner) * 360.0;
    float seed = hash(cell + corner + 41.2);
    float primary = TAU * (dot(q,heading) / 210.0 - clock * .27 + seed)
                    + .50*sin(dot(q,across) / 80.0 + seed*TAU);
    float crossing = TAU * (dot(q, heading*.94 + across*.34) / 139.0 - clock*.34 + seed*.41);
    float weight = mix(1.-blend.x,blend.x,corner.x) * mix(1.-blend.y,blend.y,corner.y);
    orbit += weight * vec2(sin(primary)+.35*sin(crossing),
                           .27*cos(primary)+.19*cos(crossing));
    crest += weight * smoothstep(.49,.97, .75*cos(primary)+.25*cos(crossing));
  }
  float reach = strength * min(scale*20.0, pow(scale,.65)*23.0);
  float shelter = mix(.48,1.0,smoothstep(0.,4. + 70.*bankWidth,bank));
  vec3 color = waveSample(uv,(heading*orbit.x + across*orbit.y)*reach*shelter,unitUV,bank,original);
  float whitecap = smoothstep(.45,.75,noise(plane / (22.*scale) - heading*clock*.53));
  vec3 foamColor = seaFoamColor(color);
  color = mix(color, foamColor, surfaceDetail * crest * .35);
  color = mix(color, foamColor, foam * crest * whitecap * .78);
  return vec4(color, mask * opacity * texture(artwork,uv).a);
}

vec4 shorePixel(vec2 uv, vec2 plane, vec2 unitUV, float mask, vec3 original) {
  vec2 field = texture(bankImage, uv).rg;
  float bank = bankUnits(field.r), shore = bankUnits(field.g);
  float width = mix(10., 185., bankWidth);
  float activeBand = 1.0 - smoothstep(width*.56,width,shore);
  if (activeBand < .001) return vec4(0);
  vec2 texel = 1.0 / vec2(textureSize(bankImage,0));
  vec2 slope = vec2(bankUnits(texture(bankImage, uv + vec2(texel.x,0)).g)
                  - bankUnits(texture(bankImage, uv - vec2(texel.x,0)).g),
                    bankUnits(texture(bankImage, uv + vec2(0,texel.y)).g)
                  - bankUnits(texture(bankImage, uv - vec2(0,texel.y)).g));
  vec2 normal = slope / max(.1,length(slope));
  float scale = max(.26,featureScale);
  float wavelength = mix(86.,122.,bankWidth)*scale;
  float phase = TAU * (shore / wavelength + clock * .48)
              + 1.45 * noise(plane/(60.0*scale));
  // The crest arrives along the local shore normal, followed by backwash.
  float runup = sin(phase) + .18*sin(2.0*phase + .7);
  float reach = min(.085*wavelength, min(width*.24, 16.0*sqrt(scale)));
  vec2 offset = normal * runup * strength * reach;
  vec3 color = waveSample(uv,offset,unitUV,bank,original);
  vec2 fine = plane / scale;
  float patches = noise(fine/12.5 + .20*normal*clock);
  float flecks = noise(fine/2.8 + .26*normal*clock);
  float fold = smoothstep(.73,.985,cos(phase + .70*(patches-.5) + .28*(flecks-.5)));
  // Break around existing high-frequency features and pick up painted spray.
  vec3 neighbor = texture(artwork,uv+unitUV*normal*3.0).rgb;
  float edge = dot(color-neighbor,vec3(.2126,.7152,.0722));
  float lace = smoothstep(.44,.73,.54*patches+.46*flecks + clamp(2.*edge,-.15,.18));
  vec3 foamColor = seaFoamColor(color);
  color = mix(color, foamColor, fold*surfaceDetail*.25);
  color = mix(color, foamColor, fold*lace*foam*.85);
  return vec4(color, mask * opacity * activeBand * texture(artwork,uv).a);
}

// Check the upstream footprint and midpoint so an advection step can't pull
// a dry rock texel into the water near a concave bank.
vec3 rockyWaterSample(vec2 uv, vec2 offset, vec2 unitUV, vec3 original) {
  vec2 stepUV=offset*unitUV;
  vec2 from=uv-stepUV;
  vec2 footprint=.60/imageSize;
  float wet=min(coverage(uv-.5*stepUV),coverage(from));
  wet=min(wet,min(coverage(from+footprint),coverage(from-footprint)));
  wet=min(wet,min(coverage(from+vec2(footprint.x,-footprint.y)),
                  coverage(from+vec2(-footprint.x,footprint.y))));
  return mix(original,texture(artwork,from).rgb,smoothstep(.08,.83,wet));
}

// The phase moves along the shoreline; phase .32 marks the impact point.
float rockyWavePhase(vec2 footPlane, float scale) {
  vec2 coast=footPlane/scale;
  // Long fronts arrive together across a single boulder. Disturb the timing
  // over larger stretches of shore, without folding a crest over its flank.
  float bend=noise(coast/94.);
  return clock*.30 + dot(coast,vec2(.0015,-.0034)) + .30*bend
       + .055*sin(.51*clock + 3.*bend);
}

// BA stores the doubled angle of the edge tangent, an unoriented axis. The
// projection splits the incident flow round both sides without a sign seam.
vec2 rockyFlow(vec4 field, vec2 freeFlow, vec2 edgeFlow, float scale) {
  vec2 doubled=field.ba*2.-1.;
  float magnitude=length(doubled);
  vec2 axis=doubled/max(magnitude,.001);
  vec2 projected=.5*(edgeFlow+mat2(axis.x,axis.y,axis.y,-axis.x)*edgeFlow);
  float turn=(1.-smoothstep(1.6*scale,16.*scale,bankUnits(field.r)))
            *smoothstep(.12,.69,magnitude);
  return mix(freeFlow,projected,turn);
}

vec4 rockySurfPixel(vec2 uv, vec2 plane, vec2 unitUV, float mask, vec3 original, vec2 wind) {
  vec4 field=texture(bankImage,uv);
  float d=bankUnits(field.g), bank=bankUnits(field.r);
  float scale=max(.33,featureScale);
  float reach=min((19.+118.*bankWidth)*sqrt(scale),81.);
  // Shore guides control breaking waves on the exposed face. The protected
  // rock silhouette also bends water around either shoulder into its lee.
  float band=1.-smoothstep(.56*reach,reach,d);
  float nearRock=(1.-smoothstep(.38*reach,1.45*reach,bank))*(1.-smoothstep(2.7*reach,5.4*reach,d));
  float activity=max(band,nearRock);
  if (activity<=.001 || strength<=.001) return vec4(0.);

  vec2 incoming=currentDirection(uv,wind);
  vec2 texel=1./vec2(textureSize(bankImage,0));
  vec2 wet=uv-incoming*unitUV*1.6;
  vec4 east=texture(bankImage,wet+vec2(texel.x,0.)), west=texture(bankImage,wet-vec2(texel.x,0.));
  vec4 south=texture(bankImage,wet+vec2(0.,texel.y)), north=texture(bankImage,wet-vec2(0.,texel.y));
  vec2 slope=vec2(bankUnits(east.g)-bankUnits(west.g),bankUnits(south.g)-bankUnits(north.g));
  vec2 normal=slope/max(.05,length(slope));
  vec2 tangent=vec2(-normal.y,normal.x);
  vec2 foot=plane-normal*d;
  float facing=smoothstep(-.18,.78,-dot(incoming,normal));

  float cycle=rockyWavePhase(foot,scale);
  float along=dot(plane-foot,-incoming);
  float delay=(.74*d+.26*along)/reach*.44;
  float localCycle=cycle+delay;
  float u=fract(localCycle)-.32;
  float contactAge=fract(cycle)-.32;
  vec2 eventSeed=foot/(38.*scale)+vec2(9.,cycle*.92);
  float setHeight=mix(.50,1.,noise(eventSeed));
  float head=setHeight*(.12+.88*facing);
  float drain=smoothstep(.010,.17,contactAge)*(1.-smoothstep(.21,.66,contactAge));

  // The return current has a smaller oblique swell, including in the lee.
  // Its phase is continuous across the authored breaking-wave guides.
  vec2 crosswind=vec2(-incoming.y,incoming.x);
  float turnPhase=rockyWavePhase(plane,scale)+.13*min(bank/reach,1.);
  // An orbital excursion has continuous acceleration through the reversal.
  // The small phase bias makes the returning sheet linger below the crest.
  float angle=TAU*(turnPhase-.35);
  float orbit=cos(angle-.18*(1.-cos(angle)));
  float forward=.5+.5*orbit;
  float stroke=.925*orbit+.145;
  vec2 bankSlope=vec2(bankUnits(east.r)-bankUnits(west.r),bankUnits(south.r)-bankUnits(north.r));
  float exposure=-dot(incoming,bankSlope/max(.35,length(bankSlope)));
  // The rock shadows its downstream wake, while the oblique return current
  // still carries the painted foam away between successive crests.
  float lee=smoothstep(.04,.79,-exposure)*(1.-smoothstep(.50*reach,1.28*reach,bank));
  float curvature=max(length(east.ba-west.ba),length(north.ba-south.ba));
  float excursion=min(.19*reach,6.*sqrt(scale))*strength*activity
                 *(1.-.33*lee)*(1.-.43*(1.-smoothstep(2.,12.,bank))*smoothstep(.18,.65,curvature));
  float crossRoll=sin(1.08*clock+dot(plane,vec2(.010,-.008))+.42*sin(.39*clock));
  vec2 edgeFlow=(incoming*stroke*1.18+crosswind*.50*crossRoll)*excursion;
  vec2 freeFlow=(incoming*stroke+crosswind*.24*crossRoll)*excursion;
  vec2 first=rockyFlow(field,freeFlow,edgeFlow,scale);
  // Trace through the midpoint so foam turns with a small boulder instead
  // of drawing long straight tangents across its corners.
  vec4 midpoint=texture(bankImage,uv-.5*first*unitUV);
  vec2 offset=rockyFlow(midpoint,freeFlow,edgeFlow,scale);
  float incident=clamp(exposure,0.,1.);
  offset+=incoming*(1.3*scale*forward*incident*(1.-smoothstep(1.,7.,bank))*strength);
  vec3 carried=rockyWaterSample(uv,offset,unitUV,original);
  float slip=dot(incoming,tangent);

  // A rising dark face rolls into a broken crest. It then fans sideways;
  // the same drifting eddies open holes as the thin return sheet drains.
  vec2 across=vec2(-incoming.y,incoming.x);
  vec2 run=normal*.68+tangent*slip;
  vec2 wetInk=(plane-offset-run*(6.*scale*drain))/scale;
  vec2 bend=vec2(noise(wetInk/10.),noise(wetInk/10.+14.));
  float pores=noise(vec2(dot(wetInk,across)*.25,dot(wetInk,incoming)*.34)+1.35*bend);
  float lace=1.-smoothstep(.050,.155+fwidth(pores)*.40,abs(pores-.49));
  float variation=noise(foot/(12.*scale)+vec2(localCycle*1.3,1.));
  float lipAge=u + .030*(bend.x-.5)+.024*(variation-.5);
  float lip=smoothstep(-.136,-.052,lipAge)*(1.-smoothstep(-.030,.103,lipAge));
  float face=smoothstep(-.231,-.158,lipAge)*(1.-smoothstep(-.137,-.061,lipAge));
  float spread=smoothstep(.001,.51,contactAge);
  float radius=reach*mix(.09,.68,spread);
  float sheet=drain*(1.-smoothstep(.65*radius,radius,d))*(.11+.76*lace);
  float breakUp=mix(.30,1.,smoothstep(.26,.74,.66*bend.y+.34*variation));
  float crest=lip*breakUp*(.35+.65*smoothstep(.23,.62,pores));
  float white=band*head*foam*(.92*crest+.74*sheet);
  float dark=band*head*surfaceDetail*.26*face;

  // Keep the transported painted surface visible through the return current.
  vec3 froth=seaFoamColor(carried)*vec3(.97,1.,1.035);
  vec3 surface=mix(carried*(1.-dark*strength),froth,clamp(white*strength,0.,1.));
  return vec4(surface,mask*opacity*smoothstep(0.,.28,strength)*activity);
}

vec4 waterPixel(vec2 uv, float mask, vec3 original, vec2 backgroundFlow) {
  vec2 unitUV = min(imageSize.x, imageSize.y) / (960.0 * imageSize);
  vec2 plane = uv / unitUV;
  if (brushProfile == 3) {
    if (rockyShore) return rockySurfPixel(uv,plane,unitUV,mask,original,backgroundFlow);
    return shorePixel(uv,plane,unitUV,mask,original);
  }
  vec2 tangent = runningDirection(uv, backgroundFlow);
  if (brushProfile == 2) return swellPixel(uv,plane,unitUV,tangent,mask,original);
  float scale = max(featureScale, .1);
  bool stream = brushProfile == 1;
  float clockPhase = clock / (stream ? 1.38 : 1.8);
  float localPhase = noise(plane / 104.0);
  // A bounded speed variation stays monotonic for any local phase. Changing
  // frequency per pixel directly would accumulate spatial shear over a long game.
  float time = clockPhase + .5 + .64 * (localPhase - .5)
      + .14*sin(.81*clockPhase + localPhase*TAU)
      + .09*sin(1.57*clockPhase + localPhase*3.7);
  vec2 lanes = vec2(time, time + .5), phase = fract(lanes);
  float influence = smoothstep(.30, .94, mask);
  float bank = bankUnits(texture(bankImage,uv).r);
  float margin = stream ? (4.0 + bankWidth*47.0) : (1.0 + bankWidth*bankWidth*49.0);
  float shear = mix(stream ? .30 : .77,1.0,smoothstep(0.0,margin,bank));
  float span = (stream ? 118.0 : 90.0) * strength * influence * pow(scale, .30) * shear;
  vec3 water = original;
  if (span > .001) {
    // Each copy starts at a different spot on the same streamline while it
    // is completely invisible. A half-cycle can no longer swap two identical
    // samples and put every painted foam detail back at the same pixel.
    vec2 generation = 2.0*floor(lanes) - vec2(0.,1.);
    vec2 seed = vec2(hash(vec2(generation.x,17.3)), hash(vec2(generation.y,17.3)));
    vec2 origin = .5 + .42*(seed-.5) + .25*(vec2(
        noise(plane/137.0 + seed.x*vec2(19.1,7.7)),
        noise(plane/137.0 + seed.y*vec2(19.1,7.7))) - .5);
    vec2 extent = 2.0*max(origin, 1.-origin)*span;
    vec3 a = sampleWaterPath(uv, (phase.x-origin.x)*span, extent.x, unitUV, tangent, backgroundFlow, original);
    vec3 b = sampleWaterPath(uv, (phase.y-origin.y)*span, extent.y, unitUV, tangent, backgroundFlow, original);
    float blend = .5 - .5 * cos(TAU * phase.x);
    water = mix(b, a, blend);
  }

  if (surfaceDetail > .001 || foam > .001) {
    // Small surface cues on top of the transported color. Use local patches
    // so crests turn with the channel instead of shearing at abrupt bends.
    vec2 surface = plane / (stream ? scale*.68 : scale);
    vec2 tile = floor(surface/52.0), f = fract(surface/52.0);
    vec2 w = f*f*(3.0-2.0*f);
    vec2 across = vec2(-tangent.y,tangent.x);
    float wave = 0.0, flecks = 0.0;
    for (int j=0; j<2; ++j) for (int i=0; i<2; ++i) {
      vec2 corner = vec2(float(i),float(j)), key = tile + corner;
      vec2 q = (f-corner)*52.0;
      float seed = hash(key+13.7);
      float along = dot(q,tangent) - clock * 44.0 / scale;
      float crosswind = dot(q,across);
      float packet = .5 + .5*sin(.092*crosswind + seed*17.0 + .033*along);
      float crest = cos(along*mix(.31,.50,seed) + .94*sin(crosswind*.14+seed*11.0) + seed*TAU);
      float weight = mix(1.0-w.x,w.x,corner.x)*mix(1.0-w.y,w.y,corner.y);
      wave += weight * packet * smoothstep(.40,.98,crest);
      flecks += weight * smoothstep(.67,.96,packet) * smoothstep(.85,1.0,crest);
    }
    water = mix(water, vec3(.76,.85,.86), wave * surfaceDetail * .36);
    if (foam > .001) {
      float bank = 1.0 - safeEdge(uv, unitUV * 8.0);
      water = mix(water, vec3(.86,.90,.87), foam * flecks * (.20 + .70*bank));
    }
  }
  return vec4(water, mask * opacity * texture(artwork, uv).a);
}
`;
