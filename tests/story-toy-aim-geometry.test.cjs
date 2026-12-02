const test = require('node:test');
const assert = require('node:assert/strict');
require('../story-toy-aim-geometry.js');
const { paths, layout } = globalThis.ZargotaToyAimGeometry;
const base = { start: { x: 100, y: 100 }, end: { x: 600, y: 100 }, sourceRadius: 30, targetRadius: 30, unitSize: 60 };
function finiteTree(value) {
  if (typeof value === 'number') assert(Number.isFinite(value));
  else if (value && typeof value === 'object') Object.values(value).forEach(finiteTree);
}
function projected(point, state) {
  const a = state.angle * Math.PI / 180;
  return (point.x - state.start.x) * Math.cos(a) + (point.y - state.start.y) * Math.sin(a);
}

test('movement reaches the destination with paired footprints and no arrow or other artwork', () => {
  const input = structuredClone({ ...base, mode: 'move' }), before = JSON.stringify(input);
  const state = layout(input);
  assert.equal(JSON.stringify(input), before);
  assert(state.visible); assert(state.footprints.length >= 4 && state.footprints.length <= 24);
  assert.equal(state.head, null); assert.equal(state.end.x, base.end.x); assert.equal(state.end.y, base.end.y);
  assert.equal(state.limitMark, null); assert(state.footprints.every(point => !point.invalid));
  const terminal = state.footprints[0];
  assert.equal(projected(terminal, state) + 20 * terminal.scaleX, state.span);
  assert.equal(state.swing, null); assert.equal(state.cuts.length, 0); assert.equal(state.swirls.length, 0);
  for (const point of state.footprints) {
    assert.equal(point.scale, state.scale * .65, 'footprint pairs retain the reference proportion');
    const scaleX = point.scaleX ?? point.scale;
    assert(projected(point, state) - 21 * scaleX >= -.01);
    assert(projected(point, state) + 20 * scaleX <= state.span + .01);
  }
  assert.deepEqual(Object.keys(paths).sort(), ['footprints', 'head', 'slash', 'swing', 'tail']);
});

test('even a short movement route has an endpoint pair with readable height and no token overlap', () => {
  for (const gap of [1, 6, 18, 26.65, 45, 120, 100000]) {
    const state = layout({ ...base, mode: 'move', end: { x: 133 + gap, y: 100 } });
    assert(state.visible); assert.equal(state.head, null);
    assert(state.footprints.length >= 1 && state.footprints.length <= 24);
    const terminal = state.footprints[0];
    assert.equal(terminal.scaleY, state.scale * .65);
    assert.equal(terminal.scale, state.scale * .65);
    assert(terminal.opacity > 0);
    assert(Math.abs(projected(terminal, state) + 20 * terminal.scaleX - state.span) < .001);
    for (const foot of state.footprints) {
      const scaleX = foot.scaleX ?? foot.scale;
      assert(projected(foot, state) - 21 * scaleX >= -.001);
      assert(projected(foot, state) + 20 * scaleX <= state.span + .001);
    }
    finiteTree(state);
  }
});

test('melee stays a broad constant crescent around the attacker with the pointer inside, adjacent or distant', () => {
  let previous = null;
  for (const length of [0, .0001, 1, 15, 30, 32, 60, 62, 120, 300]) {
    const state = layout({ ...base, mode: 'strike', end: { x: 100 + length, y: 100 } });
    assert(state.visible); assert(state.swing); assert.equal(state.cuts.length, 0);
    assert.equal(state.head, null); assert.equal(state.footprints.length, 0);
    assert.equal(state.swirls.length, 0); assert.equal(state.dust.length, 0);
    assert.equal(state.swing.x, base.start.x); assert.equal(state.swing.y, base.start.y);
    assert.equal(state.swing.scaleX, state.swing.scaleY, 'the arc is never flattened to fit a gap');
    assert.equal(state.swing.opacity, 1);
    if (previous) assert.deepEqual(state.swing, previous, 'moving the pointer closer never changes the shape or offset');
    previous = state.swing;
    finiteTree(state);
  }
});

test('crescent rotates around the source center in every direction and its artwork clears the token', () => {
  // Independently sample the exported SVG outline; this catches a shape whose
  // transform is correct but whose painted inner edge still covers the portrait.
  const tokens = paths.swing.match(/[MCZ]|-?\d+(?:\.\d+)?/g), outline = [];
  let cursor = 0, current;
  while (cursor < tokens.length) {
    const command = tokens[cursor++];
    if (command === 'Z') break;
    if (command === 'M') { current = [Number(tokens[cursor++]), Number(tokens[cursor++])]; outline.push(current); continue; }
    assert.equal(command, 'C');
    const p1 = [Number(tokens[cursor++]), Number(tokens[cursor++])], p2 = [Number(tokens[cursor++]), Number(tokens[cursor++])], p3 = [Number(tokens[cursor++]), Number(tokens[cursor++])];
    for (let i = 1; i <= 100; i++) {
      const t = i / 100, u = 1 - t;
      outline.push([0, 1].map(axis => u ** 3 * current[axis] + 3 * u * u * t * p1[axis] + 3 * u * t * t * p2[axis] + t ** 3 * p3[axis]));
    }
    current = p3;
  }
  for (const end of [{ x: 102, y: 100 }, { x: 98, y: 100 }, { x: 100, y: 102 }, { x: 100, y: 98 }]) {
    const state = layout({ ...base, mode: 'strike', end });
    assert(state.visible); assert.equal(state.cuts.length, 0);
    assert.equal(state.swing.x, base.start.x); assert.equal(state.swing.y, base.start.y);
    assert.equal(state.swing.angle, state.angle);
    assert(outline.every(([x, y]) => Math.hypot(x, y) * state.swing.scale >= base.sourceRadius + 2), 'visible gap surrounds the portrait');
    finiteTree(state);
  }
});

test('spell consists only of individual moving particles, bounded away from both tokens', () => {
  for (const length of [67, 90, 250, 500, 100000]) {
    const state = layout({ ...base, mode: 'cast', end: { x: 100 + length, y: 100 } });
    assert(state.visible); assert.equal(state.head, null); assert.equal(state.swing, null);
    assert.equal(state.footprints.length, 0); assert.equal(state.cuts.length, 0);
    assert.equal(state.swirls.length, 0); assert(state.dust.length >= 1 && state.dust.length <= 48);
    assert.equal(new Set(state.dust.map(mote => mote.index)).size, state.dust.length);
    for (const mote of state.dust) {
      const distance = projected(mote, state);
      assert(distance - mote.r >= -.001); assert(distance + mote.travel + mote.r <= state.span + .001);
      assert(mote.travel >= 0); assert(mote.phase >= 0 && mote.phase < 1);
    }
    finiteTree(state);
  }
});

test('spell particles stay legible and switch to invalid only beyond their actual reach', () => {
  const state=layout({...base,mode:'cast',end:{x:800,y:100},reachableDistance:300});
  assert(state.dust.some(p=>p.invalid));assert(state.dust.some(p=>!p.invalid));
  for(const p of state.dust){
    assert.equal(p.invalid,base.sourceRadius+3+projected(p,state)+p.r>300+.001);
    if(projected(p,state)>30&&projected(p,state)<state.span-30){assert(p.r>=1.15);assert(p.opacity>=.8);}
  }
});

test('long spell previews keep particles across the whole path instead of two disconnected clusters', () => {
  for(const length of [900,1100,1500]){
    const state=layout({...base,mode:'cast',end:{x:100+length,y:100}});
    const positions=state.dust.map(p=>projected(p,state)).sort((a,b)=>a-b);
    const largest=Math.max(...positions.slice(1).map((p,i)=>p-positions[i]));
    assert(largest<state.span/20,'bounded pool covers the entire long preview');
    assert(state.dust.length<=48);
  }
});

test('movement keeps the raw pointer and distinguishes unreachable footprints without a crossing bar', () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    const end = { x: base.start.x + Math.cos(angle) * 700, y: base.start.y + Math.sin(angle) * 700 };
    const state = layout({ ...base, mode: 'move', end, reachableDistance: 250 });
    assert.deepEqual(state.end, end);
    assert.equal(state.limitMark, null);
    assert(state.footprints[0].invalid, 'destination pair remains visible beyond the limit');
    assert(state.footprints.some(foot => !foot.invalid));
    assert(state.footprints.some(foot => foot.invalid));
    for (const foot of state.footprints) {
      const front = base.sourceRadius + 3 + projected(foot, state) + 20 * (foot.scaleX ?? foot.scale);
      assert.equal(foot.invalid, front > 250 + .001);
    }
  }
  for (const reach of [500, 600, undefined, NaN, Infinity]) {
    const state = layout({ ...base, mode: 'move', reachableDistance: reach });
    assert.equal(state.limitMark, null); assert(state.footprints.every(foot => !foot.invalid));
  }
});

test('long routes retain footprint density and spells gather more motes near the destination', () => {
  const move = layout({ ...base, mode: 'move', end: { x: 1400, y: 100 } });
  assert(move.footprints.length > 15 && move.footprints.length <= 24);
  const positions = move.footprints.slice(1).map(foot => projected(foot, move));
  const gaps = positions.slice(1).map((position, i) => position - positions[i]);
  assert(Math.max(...gaps) - Math.min(...gaps) < .001, 'interior spacing is even');
  assert(Math.max(...gaps) < base.unitSize * 1.25, 'long routes do not leave giant blank intervals');
  const cast = layout({ ...base, mode: 'cast' });
  const nearStart = cast.dust.filter(mote => projected(mote, cast) < cast.span / 3).length;
  const nearEnd = cast.dust.filter(mote => projected(mote, cast) > cast.span * 2 / 3).length;
  assert(nearEnd > nearStart * 1.5, 'the stream visibly gathers toward its target');
});

test('reverse and vertical layouts rotate together and scale from token size', () => {
  for (const mode of ['move', 'strike', 'cast']) {
    const straight = layout({ ...base, mode });
    const backwards = layout({ ...base, mode, start: base.end, end: base.start });
    const vertical = layout({ ...base, mode, end: { x: 100, y: 600 } });
    assert.equal(backwards.angle, 180); assert.equal(vertical.angle, 90);
    assert.equal(backwards.span, straight.span); assert.equal(vertical.span, straight.span);
    if (mode === 'move') for (const state of [straight, backwards, vertical]) {
      const terminal = state.footprints[0];
      assert(Math.abs(projected(terminal, state) + 20 * terminal.scaleX - state.span) < .001);
      assert.equal(state.head, null);
    }
    for (const state of [straight, backwards, vertical]) finiteTree(state);
    const doubled = layout({ mode, start: { x: 200, y: 200 }, end: { x: 1200, y: 200 }, sourceRadius: 60, targetRadius: 60, unitSize: 120 });
    assert.equal(doubled.scale, straight.scale * 2); assert.equal(doubled.span, straight.span * 2);
    assert.equal(doubled.footprints.length, straight.footprints.length); assert.equal(doubled.swirls.length, straight.swirls.length);
  }
});

test('zero-length, overlapping, malformed and unsupported previews safely hide', () => {
  for (const options of [{}, { ...base, mode: 'summon' }, { ...base, mode: 'move', end: base.start }, { ...base, mode: 'cast', end: { x: 110, y: 100 } }, { ...base, mode: 'strike', start: { x: NaN, y: 20 } }, { ...base, mode: 'move', end: { x: Infinity, y: 100 } }]) {
    const result = layout(options); assert.equal(result.visible, false); finiteTree(result);
    assert.equal(result.head, null); assert.equal(result.swirls.length, 0);
  }
});

test('extending a route keeps particle identities and foot slots stable across count thresholds', () => {
  for (const mode of ['move', 'cast']) for (const direction of [1, -1]) {
    let previous = layout({ ...base, mode, end: { x: 100 + direction * 67, y: 100 } });
    for (let length = 67.5; length < 700; length += .5) {
      const current = layout({ ...base, mode, end: { x: 100 + direction * length, y: 100 } });
      for (const key of ['footprints', 'dust']) {
        for (let i = 0; i < previous[key].length; i++) {
          const before = previous[key][i], after = key === 'dust' ? current.dust.find(mote => mote.index === before.index) : current[key][i];
          assert(after, key + ' entries keep their identity');
          const terminal = mode === 'move' && key === 'footprints' && i === 0;
          const targetMote = key === 'dust' && before.index >= 32;
          assert(Math.abs(after.x - before.x) <= (terminal || targetMote ? .501 : .251), key + ' follows its anchor without redistribution');
          assert(Math.abs(after.y - before.y) < .001);
          if (after.scale !== undefined) assert(Math.abs(after.scale - before.scale) < .01);
          if (key === 'dust') assert.equal(after.phase, before.phase);
          assert(Math.abs(after.opacity - before.opacity) < .1, key + ' opacity stays continuous');
        }
        const additions = key === 'dust' ? current.dust.filter(mote => !previous.dust.some(old => old.index === mote.index)) : current[key].slice(previous[key].length);
        for (const added of additions) {
          assert(key === 'footprints' ? added.opacity === 1 : added.opacity < .01, key + ' uses stable opacity');
        }
      }
      previous = current;
    }
  }
});

test('curved movement stamps are opaque and the limit follows path length, not a projected straight line', () => {
  const path=[{x:100,y:100},{x:130,y:50},{x:220,y:50},{x:300,y:100}];
  const state=layout({mode:'move',path,start:path[0],end:path.at(-1),sourceRadius:20,unitSize:60,reachableDistance:140});
  assert(state.visible);assert(state.footprints.every(f=>f.opacity===1));
  assert(state.footprints.some(f=>f.invalid));assert(state.footprints.some(f=>!f.invalid));
  assert.equal(state.limitMark,null,'no transverse line overlaps either valid or invalid footprints');
  assert.equal(state.end,path.at(-1));
});

test('movement stamps never straddle the reach boundary or paint reachable ground red',()=>{
  const path=[{x:0,y:0},{x:120,y:0},{x:220,y:70},{x:420,y:70}];
  for(let limit=85;limit<350;limit+=.7){
    const s=layout({mode:'move',path,sourceRadius:30,unitSize:60,reachableDistance:limit});
    for(const foot of s.footprints){
      if(foot.invalid)assert(foot.distance-21*foot.scaleX>=limit-.001);
      else assert(foot.distance+20*foot.scaleX<=limit+.001);
      assert.equal(foot.opacity,1);
    }
  }
});

test('route endpoint stamp stays exactly at the reachable stop, including a bend',()=>{
  for(const path of [[{x:0,y:0},{x:200,y:0}],[{x:0,y:0},{x:160,y:0},{x:160,y:8}]]){
    const s=layout({mode:'move',path,sourceRadius:30,unitSize:60});const foot=s.footprints.find(f=>f.terminal),end=path.at(-1),a=foot.angle*Math.PI/180;
    assert(foot&&!foot.invalid);assert(Math.hypot(foot.x+20*foot.scaleX*Math.cos(a)-end.x,foot.y+20*foot.scaleX*Math.sin(a)-end.y)<.001);
  }
});
