const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,'),context);
const core=context.ZargotaToyBattleCore,find=core.findTarget;
const create=(stageId='approach',role='wizard',aspect=1.6)=>{const s=core.create(role,9,false,aspect,'interception',{stageId});s.houses=[];s.props=[];s.meadow.openingPending=false;return s;};
const act=(state,action)=>{const result=core.act(state,action);assert.equal(result.error,null,JSON.stringify(action));return result;};
const copy=value=>JSON.parse(JSON.stringify(value));

test('spearman legally interposes in a resident route threatened by either wizard or spirit',()=>{
  for(const kind of ['wizard','minion'])for(const aspect of [1.6,2.8]){
    let state=create('village','knight',aspect);state.entities=state.entities.filter(e=>['knight','wizard','villager','spearman-north','minion'].includes(e.id));
    const resident=find(state,'villager'),spear=find(state,'spearman-north'),threat=find(state,kind);
    Object.assign(resident,{x:40,y:50});Object.assign(spear,{x:48,y:68});Object.assign(threat,{x:58,y:50});Object.assign(find(state,'knight'),{x:25,y:24});
    if(kind==='minion')Object.assign(find(state,'wizard'),{x:88,y:20});
    else Object.assign(find(state,'minion'),{x:88,y:80});
    const action=core.tacticalAction(state,'knight');assert.equal(action.actorId,spear.id);assert.equal(action.type,'move');
    const result=act(state,action);state=result.state;const moved=find(state,spear.id);
    assert(Math.abs(moved.y-50)<3,'the spear moves onto the observed enemy-to-resident line');
    assert(moved.x>resident.x&&moved.x<threat.x,'the spear stays between the threatened resident and pursuer');
    const enemyStep=core.resolveMove(state,threat.id,resident);
    assert(!enemyStep||enemyStep.x>moved.x,'the same physical collision system blocks a straight rush through the spear');
    assert.equal(moved.movesLeft,0);assert.equal(moved.actionsLeft,1);assert.equal(find(state,'knight').movesLeft,1);
  }
});

test('two spearmen use distinct legal positions then press a distant caster once residents are safe',()=>{
  let state=create('village','knight');state.entities=state.entities.filter(e=>['knight','wizard','villager','spearman-north','spearman-south'].includes(e.id));
  Object.assign(find(state,'villager'),{x:40,y:50});Object.assign(find(state,'wizard'),{x:65,y:50});Object.assign(find(state,'knight'),{x:25,y:22});
  Object.assign(find(state,'spearman-north'),{x:50,y:30});Object.assign(find(state,'spearman-south'),{x:50,y:70});
  const moves=[];
  for(let i=0;i<12&&state.phase==='player';i++){
    const action=core.tacticalAction(state,'knight');if(!action)break;
    const result=act(state,action);state=result.state;
    if(action.type==='move'&&action.actorId.startsWith('spearman'))moves.push(action);
  }
  assert.equal(moves.length,2);assert(core.distance(moves[0],moves[1],state.fieldAspect)>=6);
  const quiet=create('village','knight');quiet.entities=quiet.entities.filter(e=>['knight','wizard','villager','spearman-north'].includes(e.id));
  Object.assign(find(quiet,'villager'),{x:18,y:50});Object.assign(find(quiet,'wizard'),{x:88,y:50});Object.assign(find(quiet,'spearman-north'),{x:30,y:50});
  assert.equal(core.tacticalAction(quiet,'knight')?.actorId,'spearman-north','a numerical advantage lets the rear guard press the isolated wizard');
});

test('archer shoots then takes one short legal retreat from a close spirit, with no idle oscillation',()=>{
  let state=create('approach','knight');state.entities=state.entities.filter(e=>['knight','wizard','villager','archer-north','minion'].includes(e.id));
  Object.assign(find(state,'archer-north'),{x:50,y:50});Object.assign(find(state,'minion'),{x:57,y:50,hp:5,maxHp:5});
  Object.assign(find(state,'villager'),{x:25,y:75});Object.assign(find(state,'knight'),{x:25,y:25});Object.assign(find(state,'wizard'),{x:88,y:20});
  let action=core.tacticalAction(state,'knight');assert.equal(action.type,'shoot');assert.equal(action.actorId,'archer-north');state=act(state,action).state;
  const before=copy(find(state,'archer-north')),beforeDistance=core.distance(before,find(state,'minion'),1.6);
  action=core.tacticalAction(state,'knight');assert.equal(action.type,'move');assert.equal(action.actorId,'archer-north');state=act(state,action).state;
  const archer=find(state,'archer-north');assert(core.distance(before,archer,1.6)<=8.001);assert(core.distance(archer,find(state,'minion'),1.6)>beforeDistance+2);
  assert.equal(archer.movesLeft,0);assert.equal(archer.actionsLeft,0);
  state.turn++;archer.movesLeft=1;archer.actionsLeft=1;
  action=core.tacticalAction(state,'knight');assert.equal(action.type,'shoot');state=act(state,action).state;
  assert.notEqual(core.tacticalAction(state,'knight')?.actorId,'archer-north','a now-safe archer holds instead of shuffling every round');
});

test('resurrection accepts fallen civilians and defenders regardless of the killing attacker, once only',()=>{
  for(const [kind,killer]of[['villager','minion'],['archer','minion'],['spearman','wizard']]){
    let state=create(kind==='spearman'?'village':'approach');
    Object.assign(find(state,'knight'),{x:25,y:20});
    const victim=state.entities.find(e=>e.kind===kind),attacker=find(state,killer);
    Object.assign(victim,{x:50,y:50,hp:1});Object.assign(attacker,{x:55,y:50});
    if(killer!=='wizard')Object.assign(find(state,'wizard'),{x:65,y:50});
    const result=act(state,{type:killer==='wizard'?'cast':'strike',actorId:attacker.id,targetId:victim.id});state=result.state;
    assert.equal(core.isRaisable(find(state,victim.id)),true);assert.equal(state.souls,1);
    find(state,'wizard').actionsLeft=1;
    const raised=act(state,{type:'summon',actorId:'wizard',targetId:victim.id});state=raised.state;
    assert.equal(raised.events.find(e=>e.type==='summon').corpseId,victim.id);
    assert.equal(core.isRaisable(find(state,victim.id)),false);assert.equal(state.souls,1,'summoning does not spend or collect another soul');
    find(state,'wizard').actionsLeft=1;
    assert.equal(core.check(state,{type:'summon',actorId:'wizard',targetId:victim.id}).error,'corpse-required');
  }
});

test('burn collects its victim once and leaves a usable corpse; fallen undead give neither souls nor a corpse',()=>{
  let state=create();state.upgrades.wizard=['burn'];
  const resident=find(state,'villager');Object.assign(resident,{x:50,y:50,houseId:'house'});Object.assign(find(state,'wizard'),{x:65,y:50});
  state.houses=[{id:'house',kind:'house',team:'neutral',x:50,y:50,hp:2,maxHp:3,bodyRadius:5,status:'active'}];
  state=act(state,{type:'burn',actorId:'wizard',targetId:'house'}).state;
  assert.equal(state.souls,1);assert.equal(core.isRaisable(find(state,resident.id)),true);assert.equal(state.lost,1);
  find(state,'wizard').actionsLeft=1;
  state=act(state,{type:'summon',actorId:'wizard',targetId:resident.id}).state;assert.equal(state.souls,1);
  let other=create('approach','knight');Object.assign(find(other,'knight'),{x:50,y:50});Object.assign(find(other,'minion'),{x:55,y:50});
  other.souls=7;other=act(other,{type:'strike',actorId:'knight',targetId:'minion'}).state;
  assert.equal(other.souls,7);assert.equal(core.isRaisable(find(other,'minion')),false);
  for(const kind of ['knight','wizard'])assert.equal(core.isRaisable({kind,team:kind,status:'fallen',hp:0}),false);
  const forbidden=create();Object.assign(find(forbidden,'minion'),{status:'fallen',hp:0});
  assert.equal(core.check(forbidden,{type:'summon',actorId:'wizard',targetId:'minion'}).error,'corpse-required');
});

test('wizard AI and the action validator share the defender resurrection predicate',()=>{
  const state=create();state.entities=state.entities.filter(e=>['knight','wizard','villager','archer-north'].includes(e.id));
  Object.assign(find(state,'knight'),{x:15,y:20});Object.assign(find(state,'villager'),{x:15,y:80});
  Object.assign(find(state,'wizard'),{x:65,y:50});Object.assign(find(state,'archer-north'),{x:55,y:50,status:'fallen',hp:0});state.souls=1;
  const action=core.tacticalAction(state,'wizard');assert.equal(action.type,'summon');assert.equal(action.targetId,'archer-north');
  const raised=act(state,action);assert.equal(raised.state.souls,1);assert.equal(raised.state.entities.filter(e=>e.kind==='minion').length,1);
});

test('soul totals survive saves and stage carry independently of the surviving undead army',()=>{
  const source=create();source.souls=6;
  const serialized=copy(source),carried=core.campaignCarry(serialized);assert.equal(carried.souls,6);
  carried.spirits=[];
  const next=core.create('wizard',1,false,1.6,'interception',{stageId:'village',carry:carried});
  assert.equal(next.souls,6);assert.equal(next.entities.filter(e=>e.kind==='minion').length,0);
  const legacy=copy(source);delete legacy.souls;legacy.previousLost=2;legacy.lost=1;
  Object.assign(find(legacy,'villager'),{status:'fallen',hp:0});Object.assign(find(legacy,'archer-north'),{status:'fallen',hp:0});
  assert.equal(core.soulCount(legacy),4);assert.equal(core.soulCount({lost:3}),3);assert.equal(core.campaignCarry(legacy).souls,4);
  const victim=find(legacy,'archer-south');Object.assign(victim,{x:55,y:50,hp:1});Object.assign(find(legacy,'wizard'),{x:65,y:50});
  const killed=act(legacy,{type:'cast',actorId:'wizard',targetId:victim.id});assert.equal(killed.state.souls,5,'legacy derivation is taken before adding the new fall');
  const training=create();training.practice=true;Object.assign(find(training,'wizard'),{x:65,y:50});Object.assign(find(training,'archer-north'),{x:55,y:50,hp:1});
  assert.equal(act(training,{type:'cast',actorId:'wizard',targetId:'archer-north'}).state.souls,0);
});
