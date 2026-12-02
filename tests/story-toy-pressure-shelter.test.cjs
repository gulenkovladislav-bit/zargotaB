const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction, pressingAttack, resetSide,'),ctx);
const core=ctx.ZargotaToyBattleCore,get=core.findTarget;
function setup(){
 const s=core.create('knight',12,false,1.6,'interception',{stageId:'village'});
 s.meadow.openingPending=false;s.props=[];s.houses=[];s.combatHope=3;
 s.entities=s.entities.filter(e=>['wizard','knight','villager','spearman-north','archer-north'].includes(e.id));
 s.entities.push({id:'archer-north',kind:'archer',team:'knight',status:'active',hp:2,maxHp:2,damage:1,actionsLeft:1,movesLeft:1});
 Object.assign(get(s,'wizard'),{x:86,y:50,hp:12,maxHp:12});Object.assign(get(s,'knight'),{x:30,y:25});
 Object.assign(get(s,'spearman-north'),{x:35,y:65});Object.assign(get(s,'archer-north'),{x:25,y:45});
 Object.assign(get(s,'villager'),{x:22,y:80,actionsLeft:0});return s;
}
const act=(s,a)=>{const r=core.act(s,a);assert.equal(r.error,null,JSON.stringify(a));return r;};
function shelter(cover=true){
 const s=setup();s.entities=s.entities.filter(e=>['wizard','knight','villager'].includes(e.id));
 Object.assign(get(s,'knight'),{x:cover?32:15,y:cover?43:16,actionsLeft:0,movesLeft:0,guardUsedThisTurn:true});
 Object.assign(get(s,'villager'),{x:40,y:50,houseId:'hut',houseEnteredTurn:1,actionsLeft:1});
 s.houses=[{id:'hut',kind:'house',team:'neutral',x:40,y:50,hp:3,maxHp:3,bodyRadius:5,status:'active'}];return s;
}
test('pressure counts living combatants, excludes residents and corpses and requires a knight',()=>{
 const s=setup();assert(core.pressingAttack(s));
 for(let i=0;i<2;i++)s.entities.push({...get(s,'wizard'),kind:'minion',id:'spirit-'+i});
 assert(!core.pressingAttack(s),'equal armies stay defensive');
 s.entities.push({...get(s,'villager'),id:'extra-resident'});assert(!core.pressingAttack(s));
 get(s,'spirit-0').status='fallen';assert(core.pressingAttack(s),'loss triggers pressure immediately');
 get(s,'archer-north').status='fallen';assert(!core.pressingAttack(s),'dead defenders do not count');
 get(s,'spirit-1').status='fallen';get(s,'knight').status='retreated';assert(!core.pressingAttack(s),'no offensive command from a departed knight');
});
test('outnumbered wizard is approached by the knight and rear defenders with normal move budgets',()=>{
 let s=setup();const before=JSON.parse(JSON.stringify(s)),moves=new Map();
 for(let i=0;i<16&&s.phase==='player';i++){
  const a=core.tacticalAction(s,'knight');if(!a)break;s=act(s,a).state;
  if(a.type==='move')moves.set(a.actorId,(moves.get(a.actorId)||0)+1);
 }
 for(const id of ['knight','spearman-north','archer-north']){
  assert.equal(moves.get(id),1,id+' advances once');
  assert(core.distance(get(s,id),get(s,'wizard'),1.6)<core.distance(get(before,id),get(before,'wizard'),1.6));
  assert(core.distance(get(before,id),get(s,id),1.6)<=core.moveRange(before,get(before,id))+.001);
 }
});
test('equal armies do not trigger a distant offensive just because many residents remain',()=>{
 const s=setup();s.entities=s.entities.filter(e=>e.id!=='archer-north');
 s.entities.push({...get(s,'wizard'),id:'spirit',kind:'minion',x:85,y:80});
 const a=core.tacticalAction(s,'knight');assert(!a||a.actorId!=='spearman-north');
});
test('house stay lasts one round with cover or two without it, survives serialization',()=>{
 for(const covered of [true,false]){
  let s=shelter(covered);assert.notEqual(core.tacticalAction(s,'knight')?.type,'leave');
  s.turn=2;s=JSON.parse(JSON.stringify(s));
  assert.equal(core.tacticalAction(s,'knight')?.type==='leave',covered);
  s.turn=3;assert.equal(core.tacticalAction(s,'knight')?.type,'leave');
 }
});
test('close enemies keep residents sheltered; burning houses evacuate immediately',()=>{
 const s=shelter();s.turn=4;Object.assign(get(s,'wizard'),{x:48,y:50});
 assert.notEqual(core.tacticalAction(s,'knight')?.type,'leave');
 s.turn=1;s.houses[0].burning={sourceId:'wizard'};
 assert.equal(core.tacticalAction(s,'knight')?.type,'leave');
});
test('covered exit grants exactly one short step, not another hide or entry, and expires next turn',()=>{
 let s=shelter();s.turn=2;s=act(s,{type:'leave',actorId:'villager'}).state;
 let r=get(s,'villager');assert.equal(r.actionsLeft,0);assert(r.houseExitStep);
 assert(core.actionAvailable(s,r,'move'));assert(!core.actionAvailable(s,r,'hide'));assert(!core.actionAvailable(s,r,'enter'));
 assert.equal(core.moveRange(s,r),core.rules.shelterBonusRange);
 const persisted=JSON.parse(JSON.stringify(s));core.resetSide(persisted,'knight',[]);assert(!get(persisted,'villager').houseExitStep);
 assert.equal(core.moveRange(persisted,get(persisted,'villager')),core.rules.residentRange);
 const route=core.planMove(s,r.id,{x:12,y:r.y});assert(route);assert(route.length<=core.rules.shelterBonusRange+.001);
 const result=act(s,{type:'move',actorId:r.id,...route});s=result.state;r=get(s,r.id);
 assert.equal(r.actionsLeft,0);assert(!r.houseExitStep);assert(!core.actionAvailable(s,r,'move'));
 assert(!core.check(s,{type:'move',actorId:r.id,x:r.x-1,y:r.y}).ok);
});
test('direct move out of a house also grants a covered step; no ally means no bonus',()=>{
 for(const covered of [true,false]){
  let s=shelter(covered);const r=get(s,'villager'),route=core.planMove(s,r.id,{x:12,y:50});assert(route);
  s=act(s,{type:'move',actorId:r.id,...route}).state;assert.equal(!!get(s,r.id).houseExitStep,covered);
 }
});
test('AI exits, uses its free short move and continues escaping instead of reentering a quiet house',()=>{
 let s=shelter();s.turn=2;const departure=core.tacticalAction(s,'knight');assert.equal(departure.type,'leave');s=act(s,departure).state;
 const next=core.tacticalAction(s,'knight');assert.equal(next.actorId,'villager');assert.equal(next.type,'move');
 s=act(s,next).state;const r=get(s,'villager');assert(!r.houseId);assert.equal(r.actionsLeft,0);assert(!r.houseExitStep);
 s.turn++;r.actionsLeft=1;Object.assign(get(s,'wizard'),{x:72,y:50});
 assert.equal(core.tacticalAction(s,'knight')?.type,'move');
});
test('advancing knight can strike the exposed wizard, and loses that permission when forces become equal',()=>{
 let s=setup();Object.assign(get(s,'knight'),{x:80,y:50});
 const strike={type:'strike',actorId:'knight',targetId:'wizard'};
 assert.equal(core.tacticalAction(s,'knight')?.actorId,'spearman-north');
 const result=act(s,strike);assert.equal(get(result.state,'wizard').hp,10);assert.equal(get(result.state,'knight').actionsLeft,0);
 for(let i=0;i<2;i++)s.entities.push({...get(s,'wizard'),id:'reinforcement-'+i,kind:'minion',x:70,y:20+i*50});
 assert.equal(core.check(s,strike).error,'invalid-target','no ordinary duel while the forces are equal');
});
test('a lethal defender hit ends the player wizard battle instead of silently rescuing the wizard',()=>{
 let s=setup();s.role='wizard';Object.assign(get(s,'wizard'),{hp:1,x:60,y:50});Object.assign(get(s,'archer-north'),{x:45,y:50});
 // Use the real opponent turn, not a player action spoofed as an enemy.
 const result=core.endTurn(s);s=result.state;
 assert.equal(get(s,'wizard').hp,0);assert.equal(s.phase,'ended');assert.equal(s.outcome.reason,'wizard-fallen');assert(core.playerDefeated(s));
 assert(result.events.some(e=>e.type==='fall'&&e.targetId==='wizard'));assert(!result.events.some(e=>e.type==='wizard-retreat'));
});
