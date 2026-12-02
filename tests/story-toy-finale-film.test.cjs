const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function open(lang='ru',dialogue=null,setup=null,review=false,testControls=false,finaleTestEntry=null){return harness(false,'wizard',lang,setup,false,'interception',false,false,dialogue||{project:{nodes:[]},render(p,n,host,api,done){if(!api.automatic){api.complete?.('home-toy-final-response-doubt');done();}return ()=>{};}},{finale:true,cinematicFinale:true,finaleFilm:true,finaleReview:review,testControls,finaleTestEntry,stageId:'finale',testScripts:['tests/helpers/toy-film-platform.js','story-toy-finale-film.js']});}
function chooseFinale(h){h.byClass('zg-final-soul-card')?.click();const response=h.byClass('zg-toy-finale-response');response?.querySelector('button')?.click();h.byClass('zg-toy-finale-cast')?.click();const phase=h.byClass('zg-toy-stage')?.dataset.finaleBeat;if(phase==='choose-rupture')h.action('soul-rupture')?.click();else if(phase==='select-knight')h.token('knight')?.click();}
test('film preserves live entrance, shows the distant wizard before token approach and a close-up afterwards, and reaches impact then clean completion',async()=>{
 const h=open();await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');await settle();
 const shots=[],art=[];let previous;let movingOverlap=false;
 for(let i=0;i<240000&&!h.result;i+=80){await h.advance(80);chooseFinale(h);const panel=h.byClass('zg-toy-stage');if(!panel)break;const shot=panel.dataset.filmShot;
  if(shot!==previous){shots.push(shot);previous=shot;if(/^S0[4-9]$|^S10$/.test(shot))assert.equal(h.token('wizard').hidden,true,'wizard must wait behind art montage');}
  const layers=h.host.querySelectorAll('.zg-final-film-layer');
  if(layers.length===2&&layers[1].dataset.transition==='dissolve'){
   assert(layers[1].classList.contains('moving'),'camera must start while image is appearing');
   assert(!layers[0].classList.contains('camera-frozen'),'outgoing camera must keep flowing through ordinary dissolves');
   movingOverlap=true;
  }
  if(shot==='S10-approach'){assert.equal(h.token('wizard').hidden,true,'distant wizard must precede his token approach');assert.equal(layers.at(-1).dataset.art,'09');}
  if(shot==='S11'){assert.equal(h.token('wizard').hidden,false,'close-up follows the token approach');assert.equal(layers.at(-1).dataset.art,'10');}
  if(!h.token('wizard').hidden)assert(!layers.some(n=>n.dataset.art==='09'),'never return to the distant wizard after he has approached');
  const img=h.byClass('zg-final-film-layer')?.querySelector('img');if(img?.src&&!art.includes(img.src))art.push(img.src);
 }
 assert(h.result?.state?.finaleComplete,'must finish without old 29-second timer');
 assert.equal(typeof h.result.finaleMusic?.fade,'function','music hands off to bedside without restarting');h.result.finaleMusic.stop();
 assert(shots.indexOf('S10-approach')>shots.indexOf('S10'));assert(shots.indexOf('S11')>shots.indexOf('S10-approach'));
 assert(movingOverlap);assert(shots.includes('S17'));assert(shots.includes('impact'));
 assert(art.some(x=>x.endsWith('/09.png')));assert(art.some(x=>x.endsWith('/impact-v2.png')));assert(!art.some(x=>x.endsWith('/12.png')),'withdrawn impact illustration must not appear');
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('closing during media gate and during art wait resolves pending work',async()=>{
 for(const ms of [0,50000]){const h=open('uk');await settle();if(ms){assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');await h.advance(ms);}h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.byClass('zg-final-film'),null);}
});

test('film uses existing portraitless dialogue renderer and disposes it on close',async()=>{
 const calls=[];let active=0;
 const project={nodes:[]};
 const h=open('uk',{project,render(p,node,host,api){calls.push({p,node,api});active++;return ()=>active--;}},state=>state.campaignTotals={saved:1,lost:0});
 await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');await h.advance(500);
 assert.equal(calls.length,1);assert.equal(calls[0].p,project);
 assert.equal(calls[0].node.showPortrait,false);assert.equal(calls[0].api.automatic,true);
 assert.equal(calls[0].api.lang,'uk');assert.equal(calls[0].node.textUk,'Тримайтеся разом. Ідіть.');
 assert.equal(h.byClass('zg-final-film-caption').hidden,true,'custom caption must not compete with story renderer');
 h.stop();await settle();assert.equal(active,0);assert.equal(h.frames.size,0);
});

// Sample actual overlap, rather than just checking a configured transition name.
test('head poses reveal an opaque lower plate with a stationary, fading upper plate',async()=>{
 const h=open();await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');
 const seen=new Set();
 for(let elapsed=0;elapsed<90000&&seen.size<2;elapsed+=80){
  await h.advance(80);
  const layers=h.host.querySelectorAll('.zg-final-film-layer');
  const lower=layers.find(n=>n.dataset.transition==='pose-reveal'&&!n.classList.contains('moving'));
  const upper=layers.find(n=>n!==lower);
  if(!lower||!upper||Number(upper.style.opacity)>=.9||Number(upper.style.opacity)<=.1)continue;
  assert.equal(lower.style.opacity,'1','new pose must already be fully drawn below');
  assert(Number(upper.style.zIndex)>Number(lower.style.zIndex));
  for(const n of [lower,upper]){
   assert.equal(n.style.getPropertyValue('--film-from'),'none');
   assert.equal(n.style.getPropertyValue('--film-to'),'none');
  }
  assert.equal(upper.classList.contains('camera-frozen'),true);
  seen.add(lower.dataset.art);
 }
 assert.deepEqual([...seen],['03','07']);
 h.stop();await settle();assert.equal(h.frames.size,0);
});

test('rewritten dialogue finishes every bilingual page before release for both outcomes',async()=>{
 const draft=require('../output/finale-storyboard-20261120/dialogue-review-v3.json');
 for(const saved of [true,false]){
  const pages=[];let active=0;
  const h=open('uk',{project:{nodes:[]},render(project,node,host,api,done){
   if(!api.automatic){api.complete('home-toy-final-response-doubt');done();return ()=>{};}
   assert.equal(active,0,'previous dialogue must close before the next line');active++;
   pages.push(node);return ()=>active--;
  }},state=>state.campaignTotals={saved:saved?1:0,lost:saved?0:1});
  await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');
  for(let elapsed=0;elapsed<420000&&!h.result;elapsed+=80){await h.advance(80);chooseFinale(h);}
  assert(h.result?.state?.finaleComplete,'longer dialogue must finish before musical release');
  const expected=saved?draft.lines:draft.lossPages;
  assert.deepEqual(pages.map(p=>[p.text,p.textUk]),expected.map(p=>[p.text,p.textUk]));
  assert.equal(pages.at(-1).text,expected.at(-1).text);assert.equal(active,0);
  h.stop();await settle();assert.equal(h.frames.size,0);
 }
});

test('manual review waits for clicks, revisits the matching art and preserves edited text',async()=>{
 let current;const h=open('ru',{project:{nodes:[]},render(project,node,host,api){current={node,api};return ()=>{};}},state=>state.campaignTotals={saved:1,lost:0},true);
 await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');await h.advance(80000);
 assert.equal(h.byClass('zg-final-soul-card'),null,'spell was already learned between battles');
 assert(h.byClass('zg-final-review-controls'));assert.equal(h.byClass('zg-final-film-layer').dataset.art,'10');const first=current.node.id;
 await h.advance(60000);assert.equal(current.node.id,first);assert(!h.result);
 const controls=()=>h.byClass('zg-final-review-controls').children;
 controls()[2].click();await h.advance(1000);const second=current.node;
 assert.equal(h.byClass('zg-final-film-layer').dataset.art,'04');
 const text='Edit persistence check';assert(current.api.textEditing.save({nodeId:second.id,field:'text',expected:second.text,value:text}));second.text=text;
 controls()[2].click();await h.advance(100);controls()[0].click();await h.advance(100);
 assert.equal(current.node.text,text);assert.equal(current.node.id,second.id);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.byClass('zg-final-review-controls'),null);
});

test('last reply uses story portrait dialogue and restores full stats for targeted cast',async()=>{
 let response,finishReply;const h=open('uk',{project:{nodes:[]},render(project,node,host,api,done){
  if(!api.automatic){response={project,node,api};finishReply=done;}return ()=>{};
 }});
 for(let i=0;i<240000&&!response;i+=160)await h.advance(160);
 assert(response);assert.equal(response.node.showPortrait,true);assert.equal(response.node.links.length,2);assert.equal(response.node.textUk,'Гідна магія.');assert.equal(response.node.slides.at(-1).speaker,'esteros-toy-knight');assert.equal(response.node.slides.at(-1).text,'…');assert.equal(response.api.choose(),true);
 assert(response.project.speakers['esteros-toy-wizard'].portrait);
 assert(h.byClass('zg-toy-stage').classList.contains('is-final-story-dialogue'));
 assert.equal(h.byClass('zg-toy-finale-response'),null);
 response.api.complete('home-toy-final-response-anger');finishReply();await settle();
 assert.equal(h.byClass('zg-toy-stage').dataset.finaleBeat,'choose-rupture');
 assert.equal(h.byClass('zg-toy-stage-unit-meta').style.visibility,'visible');
 assert.equal(h.byClass('zg-toy-stage-actions').style.visibility,'visible');
 h.action('soul-rupture').click();assert.equal(h.byClass('zg-toy-stage').dataset.finaleBeat,'select-knight');
 assert.equal(h.byClass('zg-toy-stage-aim').style.display,'none','selecting the skill must not aim at the knight automatically');
 h.stop();await settle();assert.equal(h.frames.size,0);
});

test('test dialogue skip reaches the charge once and cleans up the dialogue and button',async()=>{
 const h=open('uk',null,null,false,true);await settle();
 for(let ms=0;ms<130000&&!h.byClass('zg-toy-test-skip');ms+=100)await h.advance(100);
 const skip=h.byClass('zg-toy-test-skip');assert(skip);assert.equal(skip.textContent,'Тест · До ривка');skip.click();skip.click();
 await h.advance(7000);
 assert.equal(h.byClass('zg-toy-test-skip'),null);assert.equal(h.byClass('zg-toy-stage').classList.contains('is-auto-dialogue'),false);
 assert(h.byClass('zg-toy-stage').dataset.finaleBeat!=='film-dialogue');
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('direct charge test entry skips the opening and dialogue but preserves the impact',async()=>{
 const h=open('ru',null,null,false,true,'charge');await settle();
 await h.advance(6500);
 assert.equal(h.byClass('zg-toy-stage').dataset.filmShot,'impact');assert.equal(h.byClass('zg-toy-test-skip'),null);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
