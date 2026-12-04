const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tickBurning, tacticalAction,'),ctx);
const core=ctx.ZargotaToyBattleCore,get=core.findTarget;
function setup(){
 const s=core.create('wizard',12,false,1.6,'interception',{stageId:'approach',upgrades:{knight:[],wizard:['burn']}});
 s.meadow.openingPending=false;s.props=[];s.houses=[];
 Object.assign(get(s,'wizard'),{x:75,y:50});Object.assign(get(s,'knight'),{x:15,y:10});
 s.entities=s.entities.filter(e=>e.kind!=='minion');
 s.entities.push({id:'victim',kind:'spearman',team:'knight',x:60,y:50,hp:8,maxHp:8,status:'active',actionsLeft:0,movesLeft:0});
 return s;
}
function burn(s,id){const r=core.act(s,{type:'burn',actorId:'wizard',targetId:id});assert.equal(r.error,null);return r.state;}
test('three projectiles deal two each, burn never stacks and ticks only once per round',()=>{
 let s=burn(setup(),'victim');assert.equal(get(s,'victim').hp,6);assert(get(s,'victim').burning);
 assert.equal(core.check(s,{type:'burn',actorId:'wizard',targetId:'victim'}).error,'unit-action-spent');
 get(s,'wizard').actionsLeft=1;s=burn(s,'victim');assert.equal(get(s,'victim').hp,4);
 get(s,'wizard').actionsLeft=1;s=burn(s,'victim');assert.equal(get(s,'victim').hp,2);
 get(s,'wizard').actionsLeft=1;assert.equal(core.check(s,{type:'burn',actorId:'wizard',targetId:'victim'}).error,'skill-used');
 const events=[];core.tickBurning(s,events);core.tickBurning(s,events);assert.equal(get(s,'victim').hp,1);assert.equal(events.filter(e=>e.type==='burn-tick').length,1);
 s.turn++;core.tickBurning(s,events);assert.equal(get(s,'victim').hp,0);
 const next=core.create('wizard',12,false,1.6,'interception',{stageId:'village',upgrades:s.upgrades,carry:core.campaignCarry(s)});
 assert.equal(core.skillCharges(next,get(next,'wizard'),'burn'),3);
});
test('standing building burns down at round boundary and ordinary hut destruction also leaves fire',()=>{
 for(const type of ['burn','cast']){
  let s=setup();s.houses=[{id:'hut',kind:'house',team:'neutral',x:58,y:50,hp:type==='burn'?3:1,maxHp:3,status:'active',bodyRadius:5}];
  const r=core.act(s,{type,actorId:'wizard',targetId:'hut'});assert.equal(r.error,null);s=r.state;
  if(type==='burn'){assert.equal(get(s,'hut').hp,1);s=core.endTurn(s).state;}
  assert.equal(get(s,'hut').status,'ruined');assert.equal(get(s,'hut').burned,true);assert.equal(get(s,'hut').fireKind,type==='burn'?'hellfire':'ordinary');
 }
});
test('burn death collects one soul, supports automatic raising and does not consume a shelter roll',()=>{
 let s=setup();s.upgrades.wizard.push('auto-raise');Object.assign(get(s,'victim'),{hp:3,maxHp:3});s=burn(s,'victim');
 get(s,'victim').sheltered=true;const events=[];core.tickBurning(s,events);
 assert.equal(get(s,'victim').status,'fallen');assert.equal(s.souls,1);assert.equal(get(s,'victim').raised,true);
 assert.equal(events.filter(e=>e.type==='summon').length,1);assert(!events.some(e=>e.type==='miss'));
});
test('shield redirects direct damage to knight without igniting him',()=>{
 let s=setup();Object.assign(get(s,'knight'),{x:58,y:48,guard:true,guardTargetId:'villager'});Object.assign(get(s,'villager'),{x:60,y:50});
 const before=get(s,'knight').hp;s=burn(s,'villager');assert.equal(get(s,'knight').hp,before-2);assert(!get(s,'knight').burning);assert(!get(s,'villager').burning);const hp=get(s,'knight').hp;
 core.tickBurning(s,[]);assert.equal(get(s,'knight').hp,hp);assert.equal(get(s,'villager').hp,1);
});
test('practice keeps infinite casts and no periodic health loss; old one-use saves retain two unused charges',()=>{
 let s=setup();s.skillUses={'wizard:burn':true};assert.equal(core.skillCharges(s,get(s,'wizard'),'burn'),2);
 s=setup();s.practice=true;s=burn(s,'victim');core.tickBurning(s,[]);assert.equal(get(s,'victim').hp,8);assert.equal(core.skillCharges(s,get(s,'wizard'),'burn'),3);
});

test('direct hellfire and legacy burning never leave ongoing damage on the knight',()=>{
 let s=setup();Object.assign(get(s,'knight'),{x:60,y:50,hp:8,maxHp:8});s=burn(s,'knight');assert.equal(get(s,'knight').hp,6);assert(!get(s,'knight').burning);
 get(s,'knight').burning={sourceId:'wizard'};core.tickBurning(s,[]);assert.equal(get(s,'knight').hp,6);assert(!get(s,'knight').burning);
});
test('a burning barricade keeps its purple fire when finished by a normal hit',()=>{
 let s=setup();s.houses=[{id:'wall',kind:'barricade',team:'neutral',x:58,y:50,hp:3,maxHp:3,status:'active',bodyRadius:5}];s=burn(s,'wall');assert.equal(get(s,'wall').fireKind,'hellfire');get(s,'wizard').actionsLeft=1;
 const r=core.act(s,{type:'cast',actorId:'wizard',targetId:'wall'});assert.equal(r.error,null);assert.equal(get(r.state,'wall').fireKind,'hellfire');assert.equal(r.events.find(e=>e.type==='house-destroyed').fireKind,'hellfire');
});
