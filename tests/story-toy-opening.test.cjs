const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,'),context);
const c=context.ZargotaToyBattleCore,get=c.findTarget;
const create=(role='wizard',aspect=1.6,upgrades={knight:[],wizard:[]})=>c.create(role,1,false,aspect,'interception',{stageId:'meadow',upgrades});
test('five residents start alive, three hesitate, one spirit beside wizard, no free deployment',()=>{
 for(const aspect of [1.6,2.8]){
 const s=create('wizard',aspect),res=s.entities.filter(e=>e.team==='civilian');
 assert.equal(res.length,5);assert(res.every(e=>e.status==='active'));assert.equal(s.rescued,0);assert(!s.deployment);
 assert.equal(s.entities.filter(e=>e.kind==='minion').length,1);assert(c.distance(get(s,'wizard'),get(s,'minion'),aspect)<24);
 assert.equal(res.filter(e=>c.moveRange(s,e)===6).length,3);assert.equal(res.filter(e=>c.moveRange(s,e)===10).length,2);
 s.turn=3;assert(res.every(e=>c.moveRange(s,e)===10));
 }
});
test('resurrection requires an unused resident corpse, consumes it once, new spirit waits',()=>{
 let s=create();s.props=[];delete s.meadow.openingPending;
 assert.equal(c.check(s,{type:'summon',actorId:'wizard',x:80,y:70}).error,'corpse-required');
 const body=get(s,'other');Object.assign(body,{x:83,y:70,hp:0,status:'fallen'});s.lost++;
 let r=c.act(s,{type:'summon',actorId:'wizard',targetId:body.id});assert.equal(r.error,null);s=r.state;
 const spirit=get(s,'summoned-1');assert.equal(spirit.x,body.x);assert.equal(spirit.y,body.y);assert.equal(spirit.movesLeft,0);assert.equal(spirit.actionsLeft,0);assert.equal(spirit.reactionReady,false);
 get(s,'wizard').actionsLeft=1;assert.equal(c.check(s,{type:'summon',actorId:'wizard',targetId:body.id}).error,'corpse-required');
 assert.equal(get(s,body.id).raised,true);assert.equal(c.campaignCarry(s).survivorIds.includes(body.id),false);
});
test('spirit manual strike leaves its independent reaction; next wizard turn restores the action',()=>{
 let s=create();s.props=[];s.entities=s.entities.filter(e=>['wizard','knight','minion','villager','mother'].includes(e.id));
 Object.assign(get(s,'minion'),{x:50,y:50});Object.assign(get(s,'villager'),{x:55,y:50});Object.assign(get(s,'mother'),{x:40,y:80});Object.assign(get(s,'knight'),{x:15,y:20});
 let r=c.act(s,{type:'strike',actorId:'minion',targetId:'villager'});assert.equal(r.error,null);s=r.state;
 assert.equal(get(s,'villager').status,'fallen');assert.equal(get(s,'minion').reactionReady,true);assert.equal(get(s,'minion').actionsLeft,0);assert.equal(get(s,'minion').movesLeft,1);
 s=c.endTurn(s).state;assert.equal(get(s,'minion').reactionReady,true);assert.equal(get(s,'minion').actionsLeft,1);
});
test('first-stage upgrades offer sturdy spirits or two casts, not two arbitrary abilities',()=>{
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-campaign.js'),'utf8'),ctx);
 assert.deepEqual(Array.from(ctx.window.ZargotaToyCampaign.choices('wizard',[],0)),['sturdy','doublecast']);
 let s=create('wizard',1.6,{knight:[],wizard:['doublecast']});Object.assign(get(s,'wizard'),{x:70,y:48});Object.assign(get(s,'knight'),{x:60,y:48,hp:5});
 for(let i=0;i<2;i++){const r=c.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(r.error,null);s=r.state;}
 assert.equal(get(s,'knight').hp,3);assert.equal(get(s,'wizard').actionsLeft,0);assert.equal(get(s,'wizard').movesLeft,1);
 assert.equal(c.check(s,{type:'cast',actorId:'wizard',targetId:'knight'}).error,'unit-action-spent');
 assert.equal(c.actionAvailable(s,get(s,'wizard'),'summon'),false);
 const carry=c.campaignCarry(create());carry.spirits[0].hp=1;
 const next=c.create('wizard',1,false,1.6,'interception',{stageId:'approach',carry,upgrades:{knight:[],wizard:['sturdy']}});
 assert.equal(get(next,'minion').maxHp,3);assert.equal(get(next,'minion').hp,2);
 const again=c.create('wizard',1,false,1.6,'interception',{stageId:'village',carry:c.campaignCarry(next),upgrades:next.upgrades});assert.equal(get(again,'minion').hp,2,'upgrade heals once');
 carry.spirits=[];const empty=c.create('wizard',1,false,1.6,'interception',{stageId:'approach',carry});assert(!empty.entities.some(e=>e.kind==='minion'),'no free replacement between stages');
});
test('both sides play a real multi-turn meadow; two front residents survive the baseline pursuit',()=>{
 for(const role of ['wizard','knight'])for(const aspect of [1.6,2.8]){
 let s=c.begin(create(role,aspect)).state;
 for(let turn=0;turn<15&&s.phase!=='ended';turn++){
 for(let i=0;i<32&&s.phase!=='ended';i++){const action=c.tacticalAction(s,role);if(!action)break;const r=c.act(s,action);assert.equal(r.error,null);s=r.state;}
 if(s.phase!=='ended')s=c.endTurn(s).state;
 }
 assert(s.outcome);assert(s.turn>=3);assert.equal(s.rescued,2);assert.equal(s.rescued+s.lost+(s.outcome.remaining||0),5);
 }
});
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('cinematic reveals wizard then spirit then knight, uses story dialogue and locks actions',async()=>{
 let resume,cancelled=0;const seen=[];
 const dialogue={project:{nodes:[{id:'home-toy-meadow-arrival-wizard'},{id:'home-toy-meadow-arrival-knight'}]},render(p,n,host,api,done){seen.push(n.id);resume=done;return()=>cancelled++;}};
 const h=harness(true,'wizard','ru',null,false,'interception',false,true,dialogue,{stageId:'meadow'});
 await settle();assert.deepEqual(seen,['home-toy-meadow-arrival-wizard']);assert.equal(h.token('wizard').hidden,false);assert.equal(h.token('knight').hidden,true);assert.equal(h.token('minion').hidden,true);assert(h.action('cast').disabled);
 resume();await settle();assert.equal(seen[1],'home-toy-meadow-arrival-knight');assert.equal(h.token('minion').hidden,false);assert.equal(h.token('knight').hidden,false);assert(h.action('cast').disabled);
 resume();await settle();assert.equal(h.state.initialResidents,5);assert.equal(h.state.rescued,0);assert.equal(h.action('cast').disabled,false);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(cancelled,0);
 const closing=harness(true,'wizard','ru',null,false,'interception',false,true,dialogue,{stageId:'meadow'});await settle();closing.stop();await settle();assert.equal(cancelled,1);assert.equal(closing.state,undefined);assert.equal(closing.frames.size,0);
});
test('corpse can be targeted by summon with pointer and a living civilian cannot',async()=>{
 const h=harness(true,'wizard','ru',s=>{s.props=[];s.meadow.cinematic=false;s.meadow.openingPending=false;Object.assign(get(s,'other'),{x:83,y:70,hp:0,status:'fallen'});s.lost=1;},false,'interception',false,true,null,{stageId:'meadow'});
 await settle();h.action('summon').click();assert.equal(h.token('other').disabled,false);h.token('other').click();await settle();assert.equal(get(h.state,'other').raised,true);assert.equal(get(h.state,'summoned-1').x,83);h.stop();
});
test('animated opening keeps five residents visible and cancels every motion during panic',async()=>{
 let resume;const dialogue={project:{nodes:[{id:'home-toy-meadow-arrival-wizard'},{id:'home-toy-meadow-arrival-knight'}]},render(p,n,host,api,done){resume=done;return()=>{};}};
 const h=harness(false,'wizard','uk',null,false,'interception',false,true,dialogue,{stageId:'meadow'});
 assert.equal(h.host.all().filter(e=>e.dataset.team==='civilian'&&!e.hidden&&e.tag==='button').length,5);
 assert.equal(h.token('wizard').hidden,true);await h.advance(3000);assert(resume);assert.equal(h.token('knight').hidden,true);
 resume();await h.advance(1300);assert.equal(h.token('minion').hidden,false);assert(h.byClass('zg-toy-panic-line'));assert(h.action('move').disabled);
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.host.children.length,0);
});
test('three carried spirits have separate arrival positions and retain wounds',()=>{
 const carry=c.campaignCarry(create());carry.spirits=[{id:'minion',hp:1,maxHp:2},{id:'summoned-1',hp:2,maxHp:2},{id:'summoned-2',hp:1,maxHp:2}];carry.summons=2;
 for(const stageId of ['approach','village','outskirts'])for(const aspect of [1.6,2.8]){
 const s=c.create('wizard',1,false,aspect,'interception',{stageId,carry});const spirits=s.entities.filter(e=>e.kind==='minion');assert.equal(spirits.length,3);
 assert.deepEqual(Array.from(spirits,e=>e.hp),[1,2,1]);
 for(let i=0;i<spirits.length;i++)for(let j=i+1;j<spirits.length;j++)assert(c.distance(spirits[i],spirits[j],aspect)>=6);
 }
});
