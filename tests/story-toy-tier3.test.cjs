const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { resetSide, tacticalAction, tickBurning, dealAttack,'),ctx);
const c=ctx.ZargotaToyBattleCore,get=c.findTarget;
function setup(role='wizard',wizard=['wide-magic','burn'],knight=[]){const s=c.create(role,9,false,1.6,'interception',{stageId:'outskirts',deferFinale:true,upgrades:{wizard,knight}});s.houses=[];s.props=[];delete s.arrivals;s.entities=s.entities.filter(e=>['wizard','knight','villager','mother','other','minion'].includes(e.id));Object.assign(get(s,'wizard'),{x:70,y:50});Object.assign(get(s,'knight'),{x:25,y:25,hp:8,maxHp:8});for(const [i,id] of ['villager','mother','other'].entries())Object.assign(get(s,id),{x:50,y:42+i*8,hp:4,maxHp:4});Object.assign(get(s,'minion'),{x:70,y:75});return s;}
function act(s,a){const r=c.act(s,a);assert.equal(r.error,null,JSON.stringify(a));return r.state;}

test('area preview and impact share the circle across field aspects; one cast spends one action',()=>{for(const aspect of [1.2,1.6,2.4]){let s=setup();s.fieldAspect=aspect;const a={type:'cast',actorId:'wizard',x:50,y:50},ids=c.areaTargets(s,a).map(e=>e.id);assert.equal(ids.length,3);s=act(s,a);for(const id of ids)assert.equal(get(s,id).hp,3);assert.equal(get(s,'wizard').actionsLeft,0);assert.equal(get(s,'minion').hp,2);assert.equal(get(s,'knight').hp,8);}});
test('area fire consumes one charge, ignites all victims and structures but never the knight',()=>{let s=setup();Object.assign(get(s,'knight'),{x:51,y:50});s.houses.push({id:'hut',kind:'house',team:'neutral',status:'active',hp:3,maxHp:3,x:54,y:51});s=act(s,{type:'burn',actorId:'wizard',x:50,y:50});for(const id of ['villager','mother','other']){assert.equal(get(s,id).hp,2);assert(get(s,id).burning);}assert.equal(get(s,'hut').hp,1);assert(get(s,'hut').burning);assert(!get(s,'knight').burning);assert.equal(c.skillCharges(s,get(s,'wizard'),'burn'),2);});
test('area resurrection uses nearby free spaces without duplicating already raised bodies',()=>{let s=setup();for(const id of ['villager','mother','other'])Object.assign(get(s,id),{hp:0,status:'fallen'});get(s,'other').raised=true;Object.assign(get(s,'minion'),{x:50,y:42});s=act(s,{type:'summon',actorId:'wizard',x:53,y:50});const raised=s.entities.filter(e=>e.id.startsWith('summoned-'));assert.equal(raised.length,2);assert(raised.every(e=>c.distance(e,get(s,'minion'))>=6));assert(c.distance(raised[0],raised[1])>=6);assert.equal(get(s,'wizard').actionsLeft,0);});
test('life drain grows maximum only through excess healing, caps at eight and two per turn',()=>{let s=setup('wizard',['life-drain','doublecast','burn']);const cast={type:'cast',actorId:'wizard',targetId:'mother'};s=act(s,cast);assert.equal(get(s,'wizard').hp,6);assert.equal(get(s,'wizard').maxHp,6);s=act(s,cast);assert.equal(get(s,'wizard').hp,7);get(s,'wizard').actionsLeft=1;s=act(s,{type:'burn',actorId:'wizard',targetId:'mother'});assert.equal(get(s,'wizard').hp,7);c.resetSide(s,'wizard',[]);get(s,'other').hp=4;s=act(s,{type:'burn',actorId:'wizard',targetId:'other'});assert.equal(get(s,'wizard').hp,8);assert.equal(get(s,'wizard').maxHp,8);const next=c.create('wizard',1,false,1.6,'interception',{stageId:'outskirts',carry:c.campaignCarry(s),upgrades:s.upgrades});assert.equal(get(next,'wizard').maxHp,8);});
test('life drain ignores minion attacks, buildings and burn ticks',()=>{let s=setup('wizard',['life-drain','burn']);s.houses.push({id:'hut',kind:'house',status:'active',team:'neutral',x:60,y:50,hp:8,maxHp:8});s=act(s,{type:'burn',actorId:'wizard',targetId:'hut'});assert.equal(get(s,'wizard').hp,5);Object.assign(get(s,'minion'),{x:52,y:58});s=act(s,{type:'strike',actorId:'minion',targetId:'other'});assert.equal(get(s,'wizard').hp,5);get(s,'mother').burning={sourceId:'wizard'};c.tickBurning(s,[]);assert.equal(get(s,'wizard').hp,5);});
test('catapult spends four hope per shot, preserves the reserve and has three charges',()=>{
 let s=setup('knight',[],['bombard']);Object.assign(get(s,'minion'),{x:55,y:50,hp:20,maxHp:20});Object.assign(get(s,'wizard'),{x:59,y:50,hp:20,maxHp:20});
 const a={type:'bombard',actorId:'knight',x:56,y:50};s.combatHope=4;assert.equal(c.check(s,a).error,'insufficient-hope');
 for(let shot=0;shot<3;shot++){s.combatHope=5;get(s,'knight').actionsLeft=1;s=act(s,a);assert.equal(s.combatHope,1);assert.equal(c.skillCharges(s,get(s,'knight'),'bombard'),2-shot);}
 assert.equal(get(s,'minion').hp,11);assert.equal(get(s,'wizard').hp,11);assert.equal(get(s,'mother').hp,4);
 s.combatHope=6;get(s,'knight').actionsLeft=1;assert.equal(c.check(s,a).error,'skill-used');
});
test('AI prioritizes an available catapult shot over melee abilities',()=>{
 const s=setup('wizard',[],['bombard','sweep']);s.turn='knight';s.combatHope=6;
 Object.assign(get(s,'minion'),{x:30,y:25});s.entities.push({...get(s,'minion'),id:'second-spirit',x:32,y:27});
 assert.equal(c.tacticalAction(s,'knight').type,'bombard');
});

test('catapult reaches opposite corners on every field aspect with the approved larger impact area',()=>{
 for(const aspect of [.7,1.6,2.4])for(const reverse of [false,true]){
  const s=setup('knight',[],['bombard']);s.fieldAspect=aspect;s.combatHope=6;
  const b=c.fieldBounds(s),from={x:b.left+1,y:b.top+1},to={x:b.right-1,y:b.bottom-1};
  Object.assign(get(s,'knight'),reverse?to:from);
  Object.assign(get(s,'minion'),reverse?from:to,{hp:8,maxHp:8});
  const a={type:'bombard',actorId:'knight',targetId:'minion'},target=get(s,'minion');
  assert(c.distance(get(s,'knight'),target,aspect)>62,'beyond the old range');
  assert(c.abilityRange(s,'bombard',get(s,'knight'))>=c.distance(get(s,'knight'),target,aspect),'aim preview reaches target');
  assert.equal(c.areaRadius(s,get(s,'knight'),'bombard'),16.2);
  assert.equal(c.check(s,{...a,x:b.right+1,y:b.bottom}).error,'out-of-bounds');
  const next=act(s,a);assert.equal(get(next,'minion').hp,5);assert.equal(next.combatHope,2);
  assert.equal(get(next,'knight').actionsLeft,0);assert.equal(c.skillCharges(next,get(next,'knight'),'bombard'),2);
 }
});

test('AI can call a catapult shot across the whole field',()=>{
 const s=setup('wizard',[],['bombard']);s.combatHope=6;
 const b=c.fieldBounds(s);Object.assign(get(s,'knight'),{x:b.left+1,y:b.top+1});Object.assign(get(s,'minion'),{x:b.right-1,y:b.bottom-1});
 get(s,'wizard').status='retreated';
 s.entities.push({...get(s,'minion'),id:'second-target',x:b.right-5,y:b.bottom-9});
 const a=c.tacticalAction(s,'knight');assert.equal(a.type,'bombard');assert.equal(c.areaTargets(s,a).length,2);
});

test('renewal boosts the whole allied map, revives only unconverted residents and spends one charge',()=>{let s=setup('knight',[],['renewal']);Object.assign(get(s,'villager'),{hp:0,maxHp:1,status:'fallen',x:50,y:42});Object.assign(get(s,'mother'),{hp:0,maxHp:1,status:'fallen',raised:true});Object.assign(get(s,'other'),{hp:1,maxHp:1,houseId:'safe'});s.lost=2;s.entities.push({id:'fallen-bow',kind:'archer',team:'knight',status:'fallen',hp:0,maxHp:2,x:40,y:50});s=act(s,{type:'renewal',actorId:'knight'});assert.equal(get(s,'villager').hp,2);assert.equal(get(s,'villager').status,'active');assert.equal(get(s,'mother').status,'fallen');assert.equal(get(s,'fallen-bow').status,'fallen');assert.equal(get(s,'other').hp,2);assert.equal(get(s,'other').maxHp,2);assert.equal(get(s,'knight').maxHp,9);assert.equal(get(s,'wizard').maxHp,5);assert.equal(s.lost,1);get(s,'knight').actionsLeft=1;assert.equal(c.check(s,{type:'renewal',actorId:'knight'}).error,'skill-used');});
