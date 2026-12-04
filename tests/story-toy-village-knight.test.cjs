const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction, villageKnightStep,'),ctx);
const core=ctx.ZargotaToyBattleCore,get=core.findTarget;
function setup(){
 const s=core.create('knight',1,false,1.6,'interception',{stageId:'village'});s.skipOpening=true;s.meadow.openingPending=false;s.houses=[];s.props=[];
 s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','minion'].includes(e.id));
 Object.assign(get(s,'knight'),{x:40,y:50,guard:true,guardUsedThisTurn:true});Object.assign(get(s,'wizard'),{x:88,y:84});
 for(const [id,x]of [['villager',50],['mother',65]])Object.assign(get(s,id),{x,y:18,movesLeft:0,actionsLeft:0,hideUsed:true});
 Object.assign(get(s,'minion'),{x:58,y:18});return s;
}
test('village knight holds the middle instead of pursuing a northern spirit for successive turns',()=>{
 let s=setup();
 for(let i=0;i<5;i++){
  get(s,'knight').movesLeft=1;get(s,'knight').actionsLeft=1;
  const action=core.tacticalAction(s,'knight');
  if(action){assert.equal(action.actorId,'knight');const result=core.act(s,action);assert.equal(result.error,null);s=result.state;}
  assert(get(s,'knight').y>=40&&get(s,'knight').y<=60,'a flank threat must not draw the knight to the top');
 }
});
test('a knight already at the northern edge returns to the central lane',()=>{
 const s=setup();Object.assign(get(s,'knight'),{x:35,y:16});get(s,'minion').status='fallen';get(s,'wizard').status='fallen';
 const action=core.tacticalAction(s,'knight');assert.equal(action?.type,'move');assert.equal(action.actorId,'knight');assert(action.y>30);
 assert.equal(core.act(s,action).error,null);
});
test('central advance follows a legal detour around scenery and reaches its destination',()=>{
 let s=setup();get(s,'minion').status='fallen';Object.assign(get(s,'knight'),{x:28,y:50});
 s.props=[{id:'blocking-hay',kind:'haystack',x:39,y:50,bodyRadius:8,blocking:true}];
 let curved=false;
 for(let i=0;i<6;i++){
  get(s,'knight').movesLeft=1;const action=core.villageKnightStep(s,get(s,'knight'),{x:62,y:50});if(!action)break;
  curved ||= action.path.length>2;
  const result=core.act(s,action);assert.equal(result.error,null);s=result.state;
 }
 assert(curved,'the route must bend around the haystack');assert(core.distance(get(s,'knight'),{x:62,y:50},s.fieldAspect)<1);
});
test('central positioning does not suppress an available melee strike at the edge',()=>{
 const s=setup();Object.assign(get(s,'knight'),{x:50,y:18});Object.assign(get(s,'minion'),{x:56,y:18});
 const action=core.tacticalAction(s,'knight');assert.equal(action.type,'strike');assert.equal(action.targetId,'minion');assert.equal(core.act(s,action).error,null);
});
