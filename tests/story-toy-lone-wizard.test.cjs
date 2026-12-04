const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction, resetSide,'),ctx);
const core=ctx.ZargotaToyBattleCore,get=core.findTarget;
function setup(stageId='village'){
 const s=core.create('knight',17,false,1.6,'interception',{stageId});s.meadow.openingPending=false;s.skipOpening=true;s.houses=[];s.props=[];s.combatHope=1;
 s.entities=s.entities.filter(e=>['knight','wizard','villager'].includes(e.id));
 Object.assign(get(s,'knight'),{x:28,y:50});Object.assign(get(s,'wizard'),{x:80,y:22,hp:5});
 Object.assign(get(s,'villager'),{x:75,y:75,houseId:'refuge',actionsLeft:0,movesLeft:0});
 s.houses=[{id:'refuge',kind:'house',team:'neutral',status:'active',x:75,y:75,hp:3,maxHp:3}];return s;
}
for(const stageId of ['meadow','approach','village','outskirts'])test(`knight pursues and kills the lone wizard on ${stageId}, even without numerical advantage`,()=>{
 let s=setup(stageId),hit=false;s.role='wizard';
 for(let turn=0;turn<12&&s.phase!=='ended';turn++){
  const result=core.endTurn(s);s=result.state;
  hit||=result.events.some(e=>e.type==='strike'&&e.actorId==='knight'&&e.targetId==='wizard');
 }
 assert(hit);assert.equal(get(s,'wizard').status,'fallen');
});
test('pursuing knight routes around scenery instead of staying in the village central lane',()=>{
 const s=setup();Object.assign(get(s,'wizard'),{x:80,y:50});s.props=[{id:'hay',kind:'haystack',x:39,y:50,bodyRadius:8,blocking:true}];
 const action=core.tacticalAction(s,'knight');assert.equal(action.type,'move');assert.equal(action.actorId,'knight');assert(action.path.length>2);
 assert.equal(core.act(s,action).error,null);
});
for(const kind of ['spearman','archer'])test(`${kind} abandons a holding position to approach and attack the lone caster`,()=>{
 let s=setup();Object.assign(get(s,'wizard'),{x:80,y:50,hp:20,maxHp:20});
 Object.assign(get(s,'villager'),{houseId:null,x:24,y:50});
 s.entities.push({id:'defender',kind,team:'knight',status:'active',hp:3,maxHp:3,x:39,y:50,movesLeft:1,actionsLeft:1});
 let hits=0;
 for(let turn=0;turn<6&&!hits;turn++){
  core.resetSide(s,'knight',[]);Object.assign(get(s,'knight'),{actionsLeft:0,movesLeft:0,guardUsedThisTurn:true});Object.assign(get(s,'villager'),{actionsLeft:0,movesLeft:0});
  for(let i=0;i<3;i++){
   const action=core.tacticalAction(s,'knight');if(!action)break;
   assert.equal(action.actorId,'defender');const result=core.act(s,action);assert.equal(result.error,null);s=result.state;
   if(action.targetId==='wizard')hits++;
  }
 }
 assert(hits,'defender must close the distance and attack');
 if(kind==='archer')assert(core.distance(get(s,'defender'),get(s,'wizard'),s.fieldAspect)>20,'archer retains a firing position');
});
test('the actual enemy turn advances all remaining defenders towards an isolated wizard',()=>{
 const s=setup('village');s.role='wizard';
 for(const [id,kind,x,y] of [['spear','spearman',30,65],['bow','archer',20,35]])s.entities.push({id,kind,team:'knight',status:'active',hp:3,maxHp:3,x,y,movesLeft:1,actionsLeft:1});
 const result=core.endTurn(s);
 for(const id of ['knight','spear','bow']){
  const moves=result.events.filter(e=>e.type==='move'&&e.actorId===id);assert.equal(moves.length,1,id+' advances once in the enemy turn');
  assert(core.distance(get(result.state,id),get(s,'wizard'),s.fieldAspect)<core.distance(get(s,id),get(s,'wizard'),s.fieldAspect));
 }
});
for(const kind of ['spearman','archer'])test(`knight keeps contact with supporting ${kind} instead of charging a full move ahead`,()=>{
 const s=setup();Object.assign(get(s,'knight'),{x:30,y:50,guard:true,guardUsedThisTurn:true});Object.assign(get(s,'wizard'),{x:80,y:50});
 s.entities.push({id:'support',kind,team:'knight',status:'active',hp:3,maxHp:3,x:38,y:50,movesLeft:0,actionsLeft:0});
 const action=core.tacticalAction(s,'knight');assert.equal(action?.actorId,'knight');assert.equal(action.type,'move');
 const result=core.act(s,action);assert.equal(result.error,null);
 const knight=get(result.state,'knight'),front=get(s,'support'),wizard=get(s,'wizard');
 const advance=core.distance(front,wizard,s.fieldAspect)-core.distance(knight,wizard,s.fieldAspect);
 if(kind==='spearman')assert(advance<=-3+1e-6,'knight stays behind the spearman');
 else assert(advance<=12+1e-6,'knight remains close enough to screen the archer');
 assert(knight.x>30);
});
test('support formation never suppresses an already available finishing strike',()=>{
 const s=setup();Object.assign(get(s,'knight'),{x:74,y:22});
 s.entities.push({id:'support',kind:'spearman',team:'knight',status:'active',hp:3,maxHp:3,x:32,y:50,movesLeft:0,actionsLeft:0});
 const action=core.tacticalAction(s,'knight');assert.equal(action.type,'strike');assert.equal(action.targetId,'wizard');
});
