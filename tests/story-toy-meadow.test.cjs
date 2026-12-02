const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore;
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
const rawCreate=(role='wizard',aspect=1.6,practice=false)=>core.create(role,1,practice,aspect,'interception',{meadow:true});
const create=(...args)=>core.begin(rawCreate(...args)).state;
const unit=(s,id)=>s.entities.find(e=>e.id===id);
function deploy(s,y){const b=s.meadow.deploymentBounds;return core.act(s,{type:'deploy',actorId:'wizard',x:b.left+.5,y});}
test('initial summons are optional and do not block movement, casting or ending the turn',()=>{
  const s=create();assert.equal(s.houses.length,0);assert.equal(unit(s,'minion').status,'unmanifested');
  for(const type of ['move','cast','summon'])assert(core.actionAvailable(s,unit(s,'wizard'),type));
  const route=core.planMove(s,'wizard',{x:68,y:50});assert(route);
  assert.equal(core.act(s,{type:'move',actorId:'wizard',...route}).error,null);
  const skipped=core.endTurn(s);assert.equal(skipped.error,null);assert(!skipped.state.deployment);
  assert(!skipped.state.entities.some(e=>e.status==='unmanifested'));assert(s.deployment,'input was not mutated');
  const first=deploy(s,26);assert.equal(first.error,null);assert.equal(first.state.deployment.length,1);
  const second=deploy(first.state,74);assert.equal(second.error,null);assert(!second.state.deployment);
  assert.equal(second.state.turn,1);assert.equal(unit(second.state,'wizard').actionsLeft,1);
  assert(!second.events.some(e=>e.type==='turn'),'placing a spirit does not force a turn');
  const one=core.endTurn(first.state);assert.equal(one.error,null);assert(!one.state.deployment);
  assert(one.state.entities.some(e=>e.id==='minion'));assert(!one.state.entities.some(e=>e.id==='minion2'));
});
test('knight and unlimited test start with spirits on the retreat route, without placement gate',()=>{
  for(const [role,practice] of [['knight',false],['wizard',true]]){
    const s=create(role,1.6,practice);assert(!s.deployment);assert.equal(s.houses.length,0);
    for(const spirit of s.entities.filter(e=>e.kind==='minion')){
      assert.equal(spirit.status,'active');assert(spirit.x<unit(s,'villager').x);
      for(const resident of s.entities.filter(e=>e.team==='civilian'))assert(core.distance(spirit,resident,s.fieldAspect)>core.rules.interceptRadius);
    }
  }
});
test('knight opens once before the wizard gets unrestricted control, without regeneration',()=>{
  const r=core.begin(rawCreate());const s=r.state;
  assert(r.events.some(e=>e.type==='turn'&&e.team==='knight'));
  assert(!r.events.some(e=>e.type==='cast'));
  assert(!r.events.some(e=>e.type==='hope'&&e.cause==='residents'));
  assert.equal(s.turn,1);assert.equal(s.lost,0);assert.equal(r.events.at(-1).team,'wizard');
  assert.equal(core.begin(s).events.length,0);
  const end=core.endTurn(s);assert.equal(end.state.turn,2);
  assert.equal(end.events.filter(e=>e.type==='hope'&&e.cause==='residents').length,1);
});
test('meadow does not silently end on round six',()=>{
  let s=create('knight');s.turn=6;
  s.entities=s.entities.filter(e=>['knight','villager'].includes(e.id));
  const r=core.endTurn(s);assert.equal(r.state.phase,'player');assert.equal(r.state.turn,7);assert(!r.state.outcome);
});
test('meadow fills the available field and keeps token size controlled by the existing stylesheet',async()=>{
  const h=harness(true,'knight','uk',null,true,'interception',false,true);await settle();
  h.token('villager').click();h.action('hide').click();await settle();h.token('knight').click();
  const positions=h.state.entities.map(e=>({id:e.id,x:e.x,y:e.y}));
  for(const [width,height] of [[1700,585],[800,950],[2000,700]]){
    h.setFieldSize(width,height);await settle();const board=h.byClass('zg-toy-stage-field'),r=board.getBoundingClientRect();
    assert.equal(r.width,width);assert.equal(r.height,height);
    assert(!board.style.width);assert(!board.style.height);assert(!h.token('knight').style.width);
    assert.deepEqual(h.state.entities.map(e=>({id:e.id,x:e.x,y:e.y})),positions);
    const knight=h.state.entities.find(e=>e.id==='knight');
    const unitPx=height/100*core.metricScale(width/height);
    assert(Math.abs(knight.bodyRadius*2*unitPx-h.token('knight').offsetWidth)<1e-9);
  }
  h.stop();await settle();
});
test('meadow starts without token overlap at wide desktop proportions',()=>{
  for(const aspect of [1.6,2.5,3.2]){
    const s=create('knight',aspect),entries=s.entities;
    for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++)assert(core.distance(entries[i],entries[j],aspect)>=10);
  }
});
test('wide-screen movement uses the same planned endpoint at the edge of the full-width field',async()=>{
  const h=harness(true,'knight','uk',s=>{s.entities=s.entities.filter(e=>['knight','villager'].includes(e.id));Object.assign(unit(s,'knight'),{x:50,y:50});Object.assign(unit(s,'villager'),{x:20,y:80});},true,'interception',false,true);
  await settle();h.token('villager').click();h.action('hide').click();await settle();h.token('knight').click();h.setFieldSize(2000,700);await settle();
  h.action('move').click();await settle();
  const surface=h.byClass('zg-toy-stage-surface'),r=h.byClass('zg-toy-stage-field').getBoundingClientRect();
  const target={x:(1990-r.left)/r.width*100,y:(350-r.top)/r.height*100};
  const expected=core.planMove(h.state,'knight',target);assert(expected);
  surface.dispatch('pointermove',{clientX:1990,clientY:350});await h.advance(16);
  surface.dispatch('click',{clientX:1990,clientY:350});await settle();
  assert(Math.abs(unit(h.state,'knight').x-expected.x)<1e-6);
  assert(Math.abs(unit(h.state,'knight').y-expected.y)<1e-6);
  h.stop();await settle();
});
test('residents start five unopposed steps from safety across supported board aspects',()=>{
  for(const aspect of [.8,1.6,2.5,3.2]){
    let s=create('knight',aspect);s.entities=s.entities.filter(e=>['villager','knight'].includes(e.id));Object.assign(unit(s,'knight'),{x:80,y:80});
    let steps=0;
    while(unit(s,'villager').status==='active'&&steps<7){
      const actor=unit(s,'villager'),p=core.planMove(s,actor.id,{x:12,y:actor.y});assert(p);
      const r=core.act(s,{type:'move',actorId:actor.id,...p});assert.equal(r.error,null);s=r.state;steps++;
      if(unit(s,'villager').status==='active')unit(s,'villager').actionsLeft=1;
    }
    assert.equal(unit(s,'villager').status,'escaped');assert.equal(steps,5);
  }
});
test('meadow UI shows story hope art, validates preview and restores all skills after second placement',async()=>{
  for(const lang of ['ru','uk']){
    const h=harness(true,'wizard',lang,null,false,'interception',false,true);await settle();
    assert(!h.byClass('zg-toy-stage-end-turn').disabled);assert(h.token('minion').hidden);assert(h.action('move'));assert(h.action('cast'));
    assert(h.byClass('zg-toy-opening-note').hidden);assert(h.byClass('zg-toy-deployment-area').hidden);
    assert(!h.host.all().some(e=>e.dataset.action&&e.getAttribute('aria-pressed')==='true'));h.action('summon').click();await settle();
    assert(h.host.all().filter(e=>e.src==='assets/stories/ui/esteros-resolve/hope.png').length>=6);
    const board=h.byClass('zg-toy-stage-field');
    board.dispatch('pointermove',{clientX:320,clientY:260});await h.advance(16);
    assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid,'true');
    board.dispatch('click',{clientX:320,clientY:260});await settle();assert.equal(h.state.deployment.length,1);
    h.action('summon').click();await settle();board.dispatch('click',{clientX:1200,clientY:500});await settle();assert.equal(h.state.deployment.length,1);
    board.dispatch('click',{clientX:320,clientY:740});await settle();assert(!h.state.deployment);
    assert(h.action('move'));assert(h.action('cast'));assert(!h.byClass('zg-toy-stage-end-turn').disabled);
    assert(!h.token('minion').hidden);assert(!h.token('minion2').hidden);assert(h.byClass('zg-toy-deployment-area').hidden);
    h.stop();await settle();assert.equal(h.frames.size,0);
  }
});
test('animated placement reveals each spirit and closing mid-summon cleans up',async()=>{
  const h=harness(false,'wizard','uk',null,false,'interception',false,true);await h.advance(15000);h.action('summon').click();await settle();
  const board=h.byClass('zg-toy-stage-field');board.dispatch('click',{clientX:320,clientY:260});await h.advance(2400);
  assert.equal(h.state.deployment.length,1);assert(!h.token('minion').hidden);assert(h.sounds.includes('summon'));
  board.dispatch('click',{clientX:320,clientY:740});await h.advance(160);h.stop();await h.advance(4000);
  assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.stopped,1);
});
test('default story rules and test rules both reach a first-stage outcome and can restart',async()=>{
  for(const role of ['knight','wizard']){
    const h=harness(true,role,'uk',null,false,null,false,true);await settle();
    if(role==='wizard'){
      h.action('summon').click();await settle();const board=h.byClass('zg-toy-stage-field');
      board.dispatch('click',{clientX:320,clientY:260});await settle();
      board.dispatch('click',{clientX:320,clientY:740});await settle();
    }
    for(let i=0;i<16&&!h.byClass('zg-toy-stage-outcome');i++){h.byClass('zg-toy-stage-end-turn').click();await settle();}
    assert.equal(h.state.ruleset,'interception');assert(h.byClass('zg-toy-stage-outcome'));
    h.byClass('zg-toy-stage-retry').click();await settle();
    assert(!h.byClass('zg-toy-stage-outcome'));
    assert.equal(h.byClass('zg-toy-stage-end-turn').disabled,false);
    assert.equal(h.token('minion').hidden,role==='wizard');h.stop();await settle();
  }
});

test('summon introduction pulses once without selecting the skill or replaying on later selections',async()=>{
  const h=harness(false,'wizard','uk',null,false,'interception',false,true);
  let shown=false;
  for(let i=0;i<240&&!shown;i++){await h.advance(80);shown=!!h.byClass('is-intro-hint');}
  assert(shown);assert.equal(h.action('summon').getAttribute('aria-pressed'),'false');
  assert(!h.byClass('zg-toy-stage-end-turn').disabled);
  await h.advance(2200);assert(!h.byClass('is-intro-hint'));
  h.action('move').click();await settle();h.action('summon').click();await settle();assert(!h.byClass('is-intro-hint'));
  h.stop();await h.advance(3000);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
