(function (w) {
  'use strict';

  // Approved concept 1. All artwork points along local +X; 60 units equal one token.
  // Only shapes and screen-space layout live here: no game rules or animation clock.
  const paths = Object.freeze({
    footprints: 'M -8 -8 L -5 -12 L 7 -16 Q 15 -17 19 -13 L 20 -10 L 16 -7 L 7 -5 L 3 -6 L -5 -3 L -9 -4 Z M -20 -1 L -18 -4 L -12 -5 L -10 -2 L -11 1 L -17 4 L -20 2 Z M -7 10 L -4 6 L 9 2 Q 17 1 19 6 L 18 9 L 13 12 L 6 14 L 2 12 L -6 15 L -9 13 Z M -20 17 L -18 13 L -12 11 L -10 14 L -11 17 L -18 20 Z',
    head: 'M -25 -13 L 0 0 L -25 13 L -16 0 Z',
    swing: 'M 0 -42 C 26 -39 45 -22 45 0 C 45 22 26 39 0 42 C 20 33 34 18 34 0 C 34 -18 20 -33 0 -42 Z',
    slash: 'M -13 15 L 1 -6 L 13 -15 L -1 6 Z',
    tail: 'M 0 0 C -3 -3 -9 -3 -14 1 C -9 -1 -4 -1 0 0 Z'
  });
  const finite = Number.isFinite;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const isPoint = p => p && finite(p.x) && finite(p.y);
  const fade = (distance, width) => { const t = clamp(distance / width, 0, 1); return t * t * (3 - 2 * t); };

  function routeLayout(options) {
    const scale=clamp(options.unitSize || 60,24,180)/60, points=options.path;
    const segments=points.slice(1).map((b,i)=>({a:points[i],b,length:Math.hypot(b.x-points[i].x,b.y-points[i].y)})).filter(s=>s.length>.001);
    const total=segments.reduce((n,s)=>n+s.length,0), source=(options.sourceRadius || 0)+3*scale;
    const at=d=>{let left=d;for(const s of segments){if(left<=s.length)return {x:s.a.x+(s.b.x-s.a.x)*left/s.length,y:s.a.y+(s.b.y-s.a.y)*left/s.length,angle:Math.atan2(s.b.y-s.a.y,s.b.x-s.a.x)*180/Math.PI};left-=s.length;}return {...points.at(-1),angle:segments.length?Math.atan2(segments.at(-1).b.y-segments.at(-1).a.y,segments.at(-1).b.x-segments.at(-1).a.x)*180/Math.PI:0};};
    const limit=Number.isFinite(options.reachableDistance)?options.reachableDistance:total;
    const result={visible:total>.001,angle:at(0).angle,scale,start:at(Math.min(source,total)),end:points.at(-1),span:Math.max(0,total-source),footprints:[],head:null,limitMark:null,swing:null,cuts:[],swirls:[],dust:[]};
    const step=55*scale, size=.65*scale;
    const stamp=(d,sx,invalid)=>{
      const p=at(d),a=at(Math.max(0,d-12*scale)),b=at(Math.min(total,d+12*scale));
      p.angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
      result.footprints.push({...p,distance:d,scale:size,scaleX:sx,scaleY:size,opacity:1,invalid});
    };
    // Never paint a whole pair red because only its toe crosses the limit.
    // Fit separate opaque stamps entirely inside the legal and illegal spans.
    const stamps=(from,to,invalid)=>{
      if(to-from<=.5)return;
      const first=from+21*size;
      let last=null;
      for(let d=first;d+20*size<=to+.001&&result.footprints.length<23;d+=step){stamp(d,size,invalid);last=d;}
      if(last===null){const sx=Math.min(size,(to-from)/41);stamp(from+21*sx,sx,invalid);}
    };
    const legalEnd=Math.min(total,limit), available=legalEnd-source;
    if(available>.001){
      const terminalScale=Math.min(size,available/41),terminalDistance=legalEnd-20*terminalScale;
      stamp(terminalDistance,terminalScale,false);
      const tip=at(legalEnd),rear=at(Math.max(0,legalEnd-.01)),angle=Math.atan2(tip.y-rear.y,tip.x-rear.x);
      Object.assign(result.footprints[0],{terminal:true,x:tip.x-Math.cos(angle)*20*terminalScale,y:tip.y-Math.sin(angle)*20*terminalScale,angle:angle*180/Math.PI});
      // Keep a dedicated endpoint stamp, with earlier pairs anchored to their stride.
      stamps(source,Math.max(source,terminalDistance-21*terminalScale-6*scale),false);
    }
    stamps(Math.max(source,limit+5*scale),total,true);
    return result;
  }
  function layout(options = {}) {
    if(options.mode === 'move' && Array.isArray(options.path) && options.path.length>1 && options.path.every(isPoint))return routeLayout(options);
    const unitSize = finite(options.unitSize) ? clamp(options.unitSize, 24, 180) : 60;
    const scale = unitSize / 60;
    const result = {
      visible: false, angle: 0, scale, start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, span: 0,
      footprints: [], head: null, limitMark: null, swing: null, cuts: [], swirls: [], dust: []
    };
    if (!['move', 'strike', 'cast'].includes(options.mode) || !isPoint(options.start) || !isPoint(options.end)) return result;
    const { start, end, mode } = options;
    const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
    if (!finite(length) || length < .001 && mode !== 'strike') return result;
    const ux = length > .001 ? dx / length : 1, uy = length > .001 ? dy / length : 0;
    const sourceRadius = finite(options.sourceRadius) ? Math.max(0, options.sourceRadius) : unitSize / 2;
    const targetRadius = finite(options.targetRadius) ? Math.max(0, options.targetRadius) : 0;
    const padding = mode === 'strike' ? 0 : 3 * scale;
    const sourceInset = sourceRadius + padding;
    // Movement follows the pointer even over another token; the rule resolver
    // supplies reachability separately. Spells still stop at the target rim.
    const targetInset = mode !== 'move' && targetRadius > 0 ? targetRadius + padding : 0;
    const span = length - sourceInset - targetInset;
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    result.angle = angle;
    result.start = { x: start.x + ux * sourceInset, y: start.y + uy * sourceInset };
    result.end = { x: end.x - ux * targetInset, y: end.y - uy * targetInset };
    if (mode === 'strike') {
      // The crescent belongs to the attacker, not the empty space between two
      // figures. It keeps its shape even when the pointer crosses the portrait.
      // Its inner edge clears the source rim; foreground tokens may occlude it.
      const swingScale = (sourceRadius + 4 * scale) / 34;
      result.span = Math.max(0, span); result.visible = true;
      result.swing = { x: start.x, y: start.y, angle, scale: swingScale, scaleX: swingScale, scaleY: swingScale, opacity: 1 };
      return result;
    }
    if (span <= .5) return result;
    result.span = span; result.visible = true;
    const at = (distance, side = 0) => ({ x: result.start.x + ux * distance - uy * side, y: result.start.y + uy * distance + ux * side });
    const pose = (distance, shapeScale = scale, side = 0) => ({ ...at(distance, side), angle, scale: shapeScale });

    if (mode === 'move') {
      const footScale = scale * .65, terminalX = Math.min(footScale, span / 41);
      const reachable = finite(options.reachableDistance) ? Math.max(0, options.reachableDistance) : Infinity;
      const invalid = (distance, scaleX) => sourceInset + distance + 20 * scaleX > reachable + .001;
      // Keep the last pair at the destination, even when there is room for only
      // one. Narrow gaps shorten its stride without shrinking its visible height.
      result.footprints.push({ ...pose(span - 20 * terminalX, footScale), scaleX: terminalX, scaleY: footScale, opacity: 1, invalid: invalid(span - 20 * terminalX, terminalX) });
      const terminalRear = span - 41 * terminalX;
      // Anchor each pair to its own stride. Extending the route reveals the next
      // pair instead of moving every existing footprint when a count rounds up.
      // The terminal pair stays first so every rendered slot keeps its identity.
      for (let i = 0; i < 23; i++) {
        const distance = (21 + i * 60) * scale;
        const opacity = terminalRear - distance - 20 * footScale > 0 ? 1 : 0;
        if (!opacity) break;
        result.footprints.push({ ...pose(distance, footScale), opacity, invalid: invalid(distance, footScale) });
      }
    } else {
      // Separate motes, never rings. Source slots stay fixed; the denser ending
      // follows the target. Stable indices retain animation phase across updates.
      const mote = (index, distance, side, r, opacity) => {
        if (opacity <= 0) return;
        const reach = finite(options.reachableDistance) ? options.reachableDistance : Infinity;
        result.dust.push({ ...at(distance, side), r, opacity, index, invalid: sourceInset + distance + r > reach + .001,
          phase: (index * .618033988749895) % 1,
          travel: Math.min(12 * scale, Math.max(0, span - distance - r)) });
      };
      // Once the fixed source pool is full, spread it continuously to meet the
      // target pool; long out-of-range previews must not develop an empty gap.
      const stride=Math.max(18*scale,(span-104*scale)/31.5);
      for (let i = 0; i < 32; i++) {
        const distance = i === 0 ? Math.min(9 * scale, span / 2) : (i + .5) * stride;
        const r = i === 0 ? Math.min(1.25 * scale, span / 4) : (1.15 + (i % 4) * .24) * scale;
        const opacity = i === 0 ? .95 * fade(span, 8 * scale) : (.8 + (i % 5) * .04) * fade(span - distance - r, 16 * scale);
        mote(i, distance, Math.sin(i * 2.39996) * 6 * scale, r, opacity);
      }
      for (let i = 0; i < 16; i++) {
        const distance = span - (i + 1) * 6.5 * scale, r = (1.3 + (i % 4) * .24) * scale;
        const opacity = (.85 + (i % 4) * .05) * fade(distance - r, 16 * scale);
        if (!opacity) break;
        mote(32 + i, distance, Math.sin((32 + i) * 2.39996) * (4 + i * .5) * scale, r, opacity);
      }
    }
    return result;
  }

  w.ZargotaToyAimGeometry = Object.freeze({ paths, layout });
})(typeof window !== 'undefined' ? window : globalThis);
