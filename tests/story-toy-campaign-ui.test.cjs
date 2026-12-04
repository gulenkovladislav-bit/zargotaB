const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
const campaign=(stageId,upgrades={},extra={})=>({stageId,upgrades:{knight:[],wizard:[],...upgrades},...extra});
const skipOpening=s=>{s.meadow.openingPending=false;};
const entity=(s,id)=>s.entities.find(e=>e.id===id);

test('later stage keeps full field and localized metadata with carried residents',async()=>{
  const h=harness(true,'knight','uk',skipOpening,false,'interception',false,false,null,campaign('village',{}, {
    stage:{name:['Деревня','Село'],objective:['Прикрыть жителей','Прикрити жителів'],exit:['К окраине','До околиці'],background:'assets/stories/esteros/toy-stage-backgrounds-v1/village.png'},
    carry:{survivorIds:['mother','other'],knightHp:4,wizardHp:3,combatHope:2,lost:1}
  }));
  assert(h.byClass('zg-toy-stage-surface'));
  assert.equal(h.byClass('zg-toy-stage-field').style.width,undefined,'field stays flex-sized instead of shrinking into a fixed board');
  assert.match(h.byClass('zg-toy-stage-field').style.backgroundImage,/village\.png/);
  assert.match(h.byClass('zg-toy-stage').getAttribute('aria-label'),/Село/);
  assert(!h.token('villager'));assert(h.host.all().some(n=>n.textContent==='Прикрити жителів'));
  assert(h.host.all().some(n=>/0\/2/.test(n.textContent)));
  h.stop();await settle();
});

test('hellfire card shows three charges and a standing house burning after the first hit',async()=>{
  const h=harness(true,'wizard','ru',s=>{
    skipOpening(s);const house=s.houses[0];Object.assign(entity(s,'wizard'),{x:house.x+12,y:house.y});
    Object.assign(entity(s,'villager'),{x:house.x,y:house.y,houseId:house.id});
  },false,'interception',false,false,null,campaign('approach',{wizard:['burn']}));
  const card=h.action('burn');assert(card);assert.match(card.querySelector('img').src,/toy-upgrades-v2\/hellfire\.png$/);assert(!card.disabled);
  card.click();h.token('house-0').click();await settle();
  assert.equal(h.state.houses[0].status,'active');assert.equal(h.state.houses[0].hp,1);assert(h.state.houses[0].burning);
  assert.equal(entity(h.state,'villager').status,'active');assert(h.token('house-0').querySelector('.zg-toy-sustained-fire'));
  assert(h.action('burn').disabled,'first shot spends the main action');
  assert(h.action('burn').all().some(n=>n.textContent==='2/3'));
  h.stop();await settle();assert.equal(h.frames.size,0);
});

test('dash preview commits same reachable endpoint and spends ability, not normal move',async()=>{
  const h=harness(true,'knight','ru',s=>{skipOpening(s);s.entities=s.entities.filter(e=>e.kind!=='minion');Object.assign(entity(s,'knight'),{x:30,y:50});},false,'interception',false,false,null,campaign('outskirts',{knight:['dash']}));
  assert(!h.action('dash').disabled);h.action('dash').click();const board=h.byClass('zg-toy-stage-field');
  board.dispatch('pointermove',{clientX:1400,clientY:500});await h.advance(16);
  const aim=h.byClass('zg-toy-stage-aim'),reachableX=Number(aim.dataset.reachableX);
  board.dispatch('click',{clientX:1400,clientY:500});await settle();
  assert(Math.abs(entity(h.state,'knight').x*16-reachableX)<1e-6);
  assert.equal(entity(h.state,'knight').movesLeft,1);assert.equal(entity(h.state,'knight').actionsLeft,0);
  assert.equal(h.state.combatHope,2);h.stop();await settle();
});

test('snare aims at resident and rally applies immediately without a target',async()=>{
  const h=harness(true,'wizard','uk',s=>{skipOpening(s);Object.assign(entity(s,'wizard'),{x:70,y:50});Object.assign(entity(s,'mother'),{x:55,y:50});},false,'interception',false,false,null,campaign('village',{wizard:['snare']}));
  h.action('snare').click();h.token('mother').click();await settle();
  assert(entity(h.state,'mother').slowed);assert(h.action('snare').disabled);h.stop();await settle();
  const k=harness(true,'knight','uk',skipOpening,false,'interception',false,false,null,campaign('approach',{knight:['rally']}));
  k.action('rally').click();await settle();assert.equal(k.state.combatHope,5);assert(k.action('rally').disabled);k.stop();await settle();
});

test('last charge starts finale audio and passes the complete final state in receipt',async()=>{
  let finalCalls=0,audioCalls=0,stops=0;
  const h=harness(true,'knight','uk',s=>{
    skipOpening(s);s.rescued=3;s.finaleReady=true;
    s.entities.filter(e=>e.team==='civilian').forEach(e=>e.status='escaped');
    entity(s,'knight').actionsLeft=0;
  },false,'interception',false,false,null,campaign('outskirts',{}, {onFinalCharge:()=>finalCalls++,audio:{finale(){audioCalls++;},unlock(){},setMuted(){},play(){},stop(){stops++;}}}));
  assert(h.action('last-charge'));assert(!h.action('last-charge').disabled);
  h.action('last-charge').click();h.token('wizard').click();await settle();
  assert.equal(h.state.finaleComplete,true);assert.equal(finalCalls,1);assert.equal(audioCalls,1);
  assert.equal(h.byClass('zg-toy-stage-outcome').dataset.result,'last-charge');
  h.byClass('zg-toy-stage-outcome').querySelector('button').click();await settle();
  assert.equal(h.result.state.finaleComplete,true);assert.equal(h.result.carry.survivorIds.length,5);
  assert.equal(stops,0,'campaign owns its shared audio session');assert.equal(h.frames.size,0);
});

test('empty carry ends immediately without an opening animation or interactive turn',async()=>{
  const h=harness(true,'wizard','ru',null,false,'interception',false,false,null,campaign('village',{}, {carry:{survivorIds:[],knightHp:2,wizardHp:4,combatHope:0,lost:3}}));
  assert(h.byClass('zg-toy-stage-outcome'));assert(h.action('cast').disabled);h.stop();await settle();
});

test('last resident escape reveals knight finale once and only wizard is targetable',async()=>{
  const h=harness(true,'knight','ru',s=>{
    skipOpening(s);s.rescued=2;s.entities=s.entities.filter(e=>e.kind!=='minion');
    s.entities.filter(e=>e.team==='civilian'&&e.id!=='mother').forEach(e=>e.status='escaped');
    Object.assign(entity(s,'mother'),{x:18,y:50});
  },false,'interception',false,false,null,campaign('outskirts'));
  h.token('mother').click();h.action('move').click();h.byClass('zg-toy-stage-field').dispatch('click',{clientX:128,clientY:500});await settle();
  assert(h.state.finaleReady);assert(h.token('knight').classList.contains('is-selected'));
  assert(h.action('last-charge'));assert.match(h.byClass('zg-toy-stage-hint').textContent,/Последний выпад/);
  h.action('last-charge').click();
  assert(h.token('wizard').classList.contains('is-targetable'));
  assert(!h.token('knight').classList.contains('is-targetable'));
  assert(!h.token('mother').classList.contains('is-targetable'));
  h.token('wizard').click();await settle();assert(h.state.finaleComplete);h.stop();await settle();
});

test('finale hint pulses once without locking selection, and closes cleanly',async()=>{
  const h=harness(false,'knight','uk',s=>{
    skipOpening(s);s.finaleReady=true;s.rescued=3;s.entities=s.entities.filter(e=>e.kind!=='minion');
    s.entities.filter(e=>e.team==='civilian').forEach(e=>e.status='escaped');
  },false,'interception',false,false,null,campaign('outskirts'));
  await h.advance(1000);assert(h.action('last-charge').classList.contains('is-intro-hint'));
  h.token('wizard').click();assert(h.token('wizard').classList.contains('is-selected'),'one-time reveal does not seize later inspection');
  h.token('knight').click();assert(!h.action('last-charge').classList.contains('is-intro-hint'),'returning to knight never replays introduction');
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('physical hay props render without action targets, while fire is exclusive to the finale',async()=>{
 for(const stageId of ['meadow','outskirts']){
  const h=harness(true,'wizard','uk',skipOpening,false,'interception',false,false,null,campaign(stageId));
  await settle();
  const prop=h.byClass('zg-toy-haystack'),fire=h.byClass('zg-toy-burning-edge');
  assert.equal(!!prop,stageId==='meadow');assert.equal(!!fire,stageId==='outskirts');
  if(prop){assert.match(prop.getAttribute('aria-label'),/Стіг сіна/);assert.equal(prop.tag,'div');}
  if(fire){assert.equal(fire.getAttribute('aria-hidden'),'true');assert.equal(fire.children.length,6,'separate fires at buildings and right fence');}
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
 }
});


test('hellfire can aim at an enemy token and visibly land two damage',async()=>{
 const h=harness(true,'wizard','ru',s=>{
  skipOpening(s);s.houses=[];s.props=[];Object.assign(entity(s,'wizard'),{x:70,y:50});Object.assign(entity(s,'knight'),{x:15,y:15});
  s.entities.push({id:'fire-target',kind:'spearman',team:'knight',x:55,y:50,hp:3,maxHp:3,damage:2,status:'active',actionsLeft:1,movesLeft:1});
 },false,'interception',false,false,null,campaign('approach',{wizard:['burn']}));
 h.action('burn').click();h.token('fire-target').click();await settle();
 assert.equal(entity(h.state,'fire-target').hp,1);assert(h.sounds.includes('fire-launch'));assert(h.sounds.includes('fire-impact'));h.stop();await settle();
});

test('hope meter and restored checkpoint retain the expanded location capacity',async()=>{
 const h=harness(true,'knight','uk',s=>{skipOpening(s);s.combatHope=8;},false,'interception',false,false,null,campaign('village'));
 assert.equal(h.byClass('zg-toy-stage-hope').getAttribute('aria-valuemax'),'8');
 assert.equal(h.byClass('zg-toy-stage-embers').children.length,8);
 assert(h.host.all().some(n=>n.textContent==='8/8'));h.stop();await settle();
});

test('rescued resident waits for hope flight and shield, then walks a full route instead of dashing',async()=>{
 const h=harness(false,'wizard','ru',s=>{
  skipOpening(s);s.houses=[];s.props=[];Object.assign(entity(s,'wizard'),{x:70,y:50});Object.assign(entity(s,'knight'),{x:20,y:25});
  Object.assign(entity(s,'villager'),{x:55,y:50,hp:1,escapeShield:true});
 },false,'interception',false,false,null,campaign('outskirts'));
 await h.advance(3000);h.action('cast').click();h.token('villager').click();
 for(let i=0;i<50&&!h.byClass('zg-toy-hope-flight');i++)await h.advance(50);
 assert(h.byClass('zg-toy-hope-flight'),'hope is visibly in flight before the shield');
 assert.notEqual(h.token('villager').dataset.moving,'true');
 for(let i=0;i<30&&!h.byClass('zg-toy-last-hope-shield');i++)await h.advance(50);
 assert(h.byClass('zg-toy-last-hope-shield'),'shield lands before escape');
 for(let i=0;i<30&&h.token('villager').dataset.moving!=='true';i++)await h.advance(50);
 await h.advance(1200);assert.equal(h.token('villager').dataset.moving,'true');
 const x=parseFloat(h.token('villager').style.left);assert(x>5&&x<55,'resident is still crossing the field after the old dash would have ended');
 await h.advance(9000);assert.notEqual(h.token('villager').dataset.moving,'true');assert.equal(entity(h.state,'villager').status,'escaped');
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('loading a checkpoint does not clamp eight hope back to six',async()=>{
 require('../story-toy-battle-core.js');
 const saved=globalThis.ZargotaToyBattleCore.create('knight',19,false,1.6,'interception',{stageId:'village'});saved.combatHope=8;skipOpening(saved);
 const h=harness(true,'knight','ru',null,false,'interception',false,false,null,campaign('village',{}, {resumeState:saved}));
 await settle();assert.equal(h.byClass('zg-toy-stage-hope-count').textContent,'8/8');assert.equal(h.byClass('zg-toy-stage-embers').children.filter(n=>n.classList.contains('is-lit')).length,8);
 h.stop();await settle();
});
