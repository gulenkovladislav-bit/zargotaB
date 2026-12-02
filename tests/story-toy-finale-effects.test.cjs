const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function preview(effects={},concept=false,reduced=false,interactive=false){let control;const clock={paused:false};const h=harness(reduced,'wizard','ru',null,false,'interception',false,false,null,{stageId:'finale',finale:true,cinematicFinale:true,finaleEffectsPreview:true,interactiveFinalePreview:interactive,finaleEffects:effects,finaleEffectsConcept:concept?'a3-b1':null,previewClock:clock,onEffectsPreviewReady(c){control=c;}});return {h,control};}
test('preview uses real tokens, adjustable trails, pauses without drifting and cancels cleanly',async()=>{
 const {h,control}=preview({dashMs:1600,echoes:2,strands:4});const play=control.play('dash');await h.advance(200);
 assert.equal(h.host.querySelectorAll('.zg-toy-charge-echo').length,2);assert.equal(h.byClass('zg-toy-finale-strands').children.length,4);
 control.pause(true);const position=[h.token('knight').style.left,h.token('knight').style.top];await h.advance(3000);assert.deepEqual([h.token('knight').style.left,h.token('knight').style.top],position);
 control.pause(false);await h.advance(2200);await play;assert.equal(control.phase,'complete');assert.equal(h.result,null);assert.equal(h.host.querySelectorAll('.zg-toy-charge-echo').length,0);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('soul preview changes count, destroys the army and can be closed during flight',async()=>{
 for(const cancel of [false,true]){const {h,control}=preview({soulsPerTarget:5,orbitMs:300,convergeMs:150,shatterMs:200});const spirits=h.host.all().filter(n=>n.dataset.kind==='minion'&&n.dataset.entity);
 const play=control.play('souls');await h.advance(50);assert.equal(h.host.querySelectorAll('.zg-toy-finale-soul').length,spirits.length*5);
 if(cancel){h.stop();await play;}else{await h.advance(1200);await play;assert.equal(control.phase,'complete');assert(spirits.every(n=>n.dataset.status==='fallen'));assert.equal(h.token('knight').dataset.status,'active');assert.equal(h.result,null);h.stop();}
 await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
 }
});
test('A3 B1 full take orders the three effects and finishes without ending the campaign',async()=>{
 const {h,control}=preview({dashMs:760,echoes:0,strands:7,orbitMs:2100,convergeMs:620,shatterMs:780},true);
 const play=control.play('all'),beats=[];
 for(let t=0;t<22000&&control.phase!=='complete';t+=80){await h.advance(80);if(beats.at(-1)!==control.phase)beats.push(control.phase);}
 await play;
 for(const [a,b] of [['charge','souls-released'],['army-shattered','knight-prepares'],['knight-prepares','soul-rupture'],['soul-rupture','knight-fallen']])assert(beats.indexOf(a)>=0&&beats.indexOf(a)<beats.indexOf(b),`${a} precedes ${b}`);
 assert.equal(h.token('knight').dataset.status,'fallen');assert.equal(h.token('wizard').dataset.status,'active');assert.equal(h.result,null);
 assert.equal(h.host.querySelectorAll('.zg-toy-finale-energy').length,0);h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('final spell can pause mid-wave, cancel, and does not fire the charge or soul release',async()=>{
 for(const cancel of [false,true]){
  const {h,control}=preview({},true),play=control.play('rupture');await h.advance(2400);
  const wave=h.byClass('is-smoke-wave');assert(wave);assert.equal(control.phase,'knight-fallen');
  assert.equal(h.host.querySelectorAll('.zg-toy-charge-echo').length,0);assert.equal(h.host.querySelectorAll('.zg-toy-soul-trails').length,0);
  control.pause(true);const progress=wave.dataset.progress;await h.advance(2000);assert.equal(wave.dataset.progress,progress);
  if(cancel)h.stop();else{control.pause(false);await h.advance(6500);assert.equal(control.phase,'complete');assert.equal(h.token('knight').dataset.status,'fallen');h.stop();}
  await play;await settle();assert.equal(h.result,null);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.host.querySelectorAll('.zg-toy-finale-energy').length,0);
 }
});
test('reduced-motion concept preview completes without a lingering flash or smoke layer',async()=>{
 const {h,control}=preview({},true,true);await control.play('all');assert.equal(control.phase,'complete');assert.equal(h.token('knight').dataset.status,'fallen');assert.equal(h.host.querySelectorAll('.zg-toy-finale-energy').length,0);h.stop();await settle();assert.equal(h.frames.size,0);
});
test('magic packets strike hosts before ghost silhouettes emerge and spiral upward',async()=>{
 for(const cancel of [false,true]){
 const {h,control}=preview({},true),play=control.play('souls');await h.advance(100);
 assert.equal(control.phase,'crown-release');
 const souls=h.host.querySelectorAll('.zg-toy-freed-soul'),layer=h.byClass('is-soul-release');
 const spirits=h.host.all().filter(n=>n.dataset.kind==='minion'&&n.dataset.entity);
 assert.equal(souls.length,spirits.length);assert(layer);
 assert.equal(h.host.querySelectorAll('.zg-toy-soul-veils').length,0);
 assert.equal(h.host.querySelectorAll('.is-root-head').length,0);
 assert(spirits.every(n=>!n.classList.contains('is-soul-freed')));
 await h.advance(300);assert.equal(control.phase,'souls-released');
 assert(souls.every(n=>Number(n.style.opacity)>.1&&n.dataset.flight==='returning'&&n.dataset.appearance==='magic'),'textured magic travels from the crown before any ghost appears');
 souls.forEach(n=>assert.equal(n.style.transformOrigin,'100% 50%','magic is anchored by its leading edge'));
 const progress=layer.dataset.progress,flightPoses=souls.map(n=>[n.style.left,n.style.top]);
 control.pause(true);await h.advance(1000);assert.equal(layer.dataset.progress,progress);
 assert.deepEqual(souls.map(n=>[n.style.left,n.style.top]),flightPoses);
 control.pause(false);await h.advance(150);
 assert.equal(souls[0].dataset.flight,'entering');
 assert.equal(souls[0].dataset.appearance,'magic');
 assert(Number(h.host.querySelectorAll('.zg-toy-soul-impact')[0].style.opacity)>.5,'the struck host flashes before its ghost emerges');
 assert(Number(souls[0].dataset.absorbed)>0&&Number(souls[0].dataset.absorbed)<1,'texture progressively crosses the absorption plane');
 assert.notEqual(souls[0].style.left,h.token(souls[0].dataset.target).style.left,'the texture keeps moving through the target instead of shrinking at its centre');
 await h.advance(1200);assert.equal(control.phase,'souls-ascend');
 assert(souls.every(n=>n.dataset.flight==='ascending'&&n.dataset.appearance==='ghost'));
 souls.forEach(n=>assert.match(n.style.transform,/scale\([\d.]+\)$/));
 assert(spirits.every(n=>n.classList.contains('is-soul-freed')),'hosts fade after contact');
 assert(souls.every(n=>Number(n.style.opacity)>.1));
 souls.forEach(n=>assert(parseFloat(n.style.top)<parseFloat(h.token(n.dataset.target).style.top),'released figures rise from their own hosts'));
 const poses=souls.map(n=>[n.style.left,n.style.top,n.style.transform]);
 control.pause(true);await h.advance(1200);assert.deepEqual(souls.map(n=>[n.style.left,n.style.top,n.style.transform]),poses);
 if(cancel)h.stop();else{control.pause(false);await h.advance(6500);await play;assert.equal(control.phase,'complete');assert(spirits.every(n=>n.dataset.status==='fallen'&&n.hidden&&n.dataset.soulReleased==='true'),'released hosts stay hidden after the final render');h.stop();}
 await play;await settle();assert.equal(h.host.querySelectorAll('.is-soul-release').length,0);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
 }
});
test('rupture whiteout remains through the held flash and resolves into smoke',async()=>{
 const {h,control}=preview({},true),play=control.play('rupture');await h.advance(2200);
 const wave=h.byClass('is-smoke-wave');assert(wave);assert.equal(wave.dataset.smokeStage,'flash');
 await h.advance(300);assert.equal(wave.dataset.smokeStage,'flash');await h.advance(400);assert.equal(wave.dataset.smokeStage,'wave');
 h.stop();await play;await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('interactive finale waits for selecting the existing skill and then the knight',async()=>{
 const {h,control}=preview({dashMs:620},true,false,true),play=control.play('all');
 const beats=[];
 for(let t=0;t<16000&&control.phase!=='choose-rupture';t+=80){await h.advance(80);if(beats.at(-1)!==control.phase)beats.push(control.phase);}
 assert.equal(control.phase,'choose-rupture');
 assert(beats.indexOf('army-shattered')<beats.indexOf('knight-prepares'));
 assert(h.host.all().filter(n=>n.dataset.kind==='minion'&&n.dataset.entity).every(n=>n.dataset.status==='fallen'));
 assert.equal(h.host.querySelectorAll('.zg-toy-gather-mote').length,24);
 for(const action of ['move','cast','summon'])assert.equal(h.action(action).disabled,true);
 assert.equal(h.action('soul-rupture').disabled,false);
 h.token('knight').click();await h.advance(10000);assert.equal(control.phase,'choose-rupture');assert.equal(h.token('knight').dataset.status,'active');
 h.action('soul-rupture').click();assert.equal(control.phase,'select-knight');
 const aim=h.byClass('zg-toy-stage-aim'),board=h.byClass('zg-toy-stage-field');
 assert.equal(aim.dataset.mode,'cast');assert.equal(aim.dataset.valid,'true');assert.equal(aim.style.display,'');
 assert(h.token('knight').classList.contains('is-aim-valid'));
 assert(aim.querySelectorAll('.zg-toy-aim-dust').some(n=>n.parent.style.display!=='none'),'uses the existing spell reticle pool');
 board.dispatch('pointermove',{clientX:20,clientY:20});await h.advance(16);assert.equal(aim.dataset.aimState,'free');assert(!h.token('knight').classList.contains('is-aim-valid'));
 board.dispatch('click',{clientX:20,clientY:20});assert.equal(control.phase,'select-knight');
 board.dispatch('pointermove',{target:h.token('knight'),clientX:864,clientY:530});await h.advance(16);assert.equal(aim.dataset.valid,'true');assert(h.token('knight').classList.contains('is-aim-valid'));
 h.token('wizard').click();await h.advance(1000);assert.equal(control.phase,'select-knight');
 h.token('knight').click();assert.equal(aim.style.display,'none');assert(!h.token('knight').classList.contains('is-aim-valid'));h.token('knight').click();await h.advance(10000);await play;
 assert.equal(control.phase,'complete');assert.equal(h.token('knight').dataset.status,'fallen');
 assert.equal(h.host.querySelectorAll('.zg-toy-gather-mote').length,0);assert.equal(h.result,null);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('closing while a final spell target is pending cancels the light and the pending cast',async()=>{
 const {h,control}=preview({},true,false,true),play=control.play('rupture');await h.advance(2000);
 assert.equal(control.phase,'choose-rupture');h.action('soul-rupture').click();h.stop();await play;await settle();
 assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.host.querySelectorAll('.zg-toy-gather-mote').length,0);assert.equal(h.result,null);
});

test('ending zoom and viewport blackout pause and clean up on close',async()=>{
 const {h,control}=preview({},true),play=control.play('rupture');
 for(let t=0;t<9000&&control.phase!=='finale-darkening';t+=80)await h.advance(80);
 assert.equal(control.phase,'finale-darkening');await h.advance(400);
 const cover=h.byClass('zg-toy-preview-blackout'),board=h.byClass('zg-toy-stage-field');
 assert(cover);assert.equal(cover.style.position,'fixed');assert.equal(cover.style.inset,'0');
 const transform=board.style.transform,opacity=cover.style.opacity;
 control.pause(true);await h.advance(1000);assert.equal(board.style.transform,transform);assert.equal(cover.style.opacity,opacity);
 h.stop();await play;await settle();assert.equal(h.host.querySelectorAll('.zg-toy-preview-blackout').length,0);assert.equal(h.frames.size,0);
});
