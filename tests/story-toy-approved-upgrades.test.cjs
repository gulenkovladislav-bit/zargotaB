const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,'),ctx);
const core=ctx.ZargotaToyBattleCore,find=core.findTarget,copy=v=>JSON.parse(JSON.stringify(v));
function setup(role='knight',knight=[],wizard=[]){
  const s=core.create(role,9,false,1.6,'interception',{stageId:'approach',deferFinale:true,upgrades:{knight,wizard}});
  s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','other','minion'].includes(e.id));s.houses=[];s.props=[];s.meadow.openingPending=false;
  Object.assign(find(s,'knight'),{x:35,y:50});Object.assign(find(s,'wizard'),{x:82,y:78});Object.assign(find(s,'minion'),{x:41,y:50});
  Object.assign(find(s,'villager'),{x:22,y:25});Object.assign(find(s,'mother'),{x:22,y:75});Object.assign(find(s,'other'),{x:25,y:40});
  return s;
}
function act(s,a){const result=core.act(s,a);assert.equal(result.error,null,JSON.stringify(a));return result;}
function troop(id,kind,x,y,hp=3){return {id,kind,team:kind==='minion'?'wizard':'knight',x,y,hp,maxHp:hp,damage:kind==='spearman'?2:1,status:'active',movesLeft:1,actionsLeft:1,reactionReady:kind==='minion'};}

test('double strike grants exactly two separate free strikes, without lending an action to another skill',()=>{
  let s=setup('knight',['double-strike']);s.combatHope=1;Object.assign(find(s,'minion'),{hp:6,maxHp:6});
  s=act(s,{type:'strike',actorId:'knight',targetId:'minion'}).state;
  assert.equal(find(s,'minion').hp,4);assert.equal(find(s,'knight').actionsLeft,0);assert.equal(s.combatHope,1);
  assert.equal(core.check(s,{type:'guard',actorId:'knight',targetId:'other'}).error,'insufficient-hope');
  s=act(s,{type:'strike',actorId:'knight',targetId:'minion'}).state;
  assert.equal(find(s,'minion').hp,2);assert.equal(find(s,'knight').actionsLeft,0);assert.equal(s.combatHope,1);
  assert.equal(core.check(s,{type:'strike',actorId:'knight',targetId:'minion'}).error,'unit-action-spent');
});

test('ordinary walking and attacks work at one hope; guard, banner and sweep preserve that reserve',()=>{
  let s=setup('knight',['inspire','sweep']);s.combatHope=1;
  assert.equal(core.check(s,{type:'guard',actorId:'knight',targetId:'other'}).error,'insufficient-hope');
  assert.equal(core.hopeRequired(s,'guard',find(s,'knight')),2);
  for(const type of ['inspire','sweep']){s.combatHope=2;assert.equal(core.check(s,{type,actorId:'knight'}).error,'insufficient-hope');}
  s.combatHope=1;s=act(s,{type:'move',actorId:'knight',x:35,y:60}).state;
  assert.equal(s.combatHope,1);assert.equal(core.hopeCost('strike',find(s,'knight')),0);
  s.entities.push({id:'test-archer',kind:'archer',team:'knight',status:'active',hp:2,maxHp:2,x:38,y:60});s.combatHope=4;s=act(s,{type:'inspire',actorId:'knight'}).state;assert.equal(s.combatHope,1);
});

test('directed guard intercepts only its selected resident and consumes one charge',()=>{
  let s=setup('knight',[],['doublecast']);Object.assign(find(s,'villager'),{x:40,y:43});Object.assign(find(s,'mother'),{x:40,y:60});Object.assign(find(s,'wizard'),{x:58,y:50});find(s,'minion').x=78;
  assert.equal(core.check(s,{type:'guard',actorId:'knight'}).error,'invalid-target');
  let result=act(s,{type:'guard',actorId:'knight',targetId:'villager'});s=result.state;
  assert.equal(result.events.find(e=>e.type==='guard').targetId,'villager');assert(core.protects(s,find(s,'knight'),find(s,'villager')));assert(!core.protects(s,find(s,'knight'),find(s,'mother')));
  s.role='wizard';result=act(s,{type:'cast',actorId:'wizard',targetId:'mother'});s=result.state;
  assert.equal(find(s,'mother').status,'fallen');assert.equal(find(s,'knight').guard,true);assert.equal(s.combatHope,1,'casualty cannot erase the last hope');
  result=act(s,{type:'cast',actorId:'wizard',targetId:'villager'});s=result.state;
  assert.equal(find(s,'villager').hp,1);assert.equal(find(s,'knight').hp,5);assert.equal(find(s,'knight').guardTargetId,null);assert.equal(result.events.filter(e=>e.type==='block').length,1);
  find(s,'wizard').actionsLeft=1;result=act(s,{type:'cast',actorId:'wizard',targetId:'villager'});assert.equal(find(result.state,'villager').status,'fallen');
});

test('directed protection fails outside its radius, rather than following a resident across the map',()=>{
  let s=setup('knight');s=act(s,{type:'guard',actorId:'knight',targetId:'other'}).state;
  Object.assign(find(s,'other'),{x:67,y:50});Object.assign(find(s,'wizard'),{x:80,y:50});s.role='wizard';
  const result=act(s,{type:'cast',actorId:'wizard',targetId:'other'});assert.equal(find(result.state,'other').status,'fallen');assert.equal(find(result.state,'knight').hp,6);assert(!result.events.some(e=>e.type==='block'));
});

test('horse grants two moves, absorbs damage before the rider and remains dead across stages',()=>{
  let s=setup('knight',['horse']);assert.equal(find(s,'knight').movesLeft,2);
  s=act(s,{type:'move',actorId:'knight',x:35,y:60}).state;s=act(s,{type:'move',actorId:'knight',x:35,y:70}).state;
  assert.equal(find(s,'knight').mount.hp,1,'passing the spirit spends one mount HP');
  assert.equal(core.check(s,{type:'move',actorId:'knight',x:35,y:80}).error,'unit-action-spent');
  s.role='wizard';Object.assign(find(s,'wizard'),{x:50,y:70,damage:3});
  const hit=act(s,{type:'cast',actorId:'wizard',targetId:'knight'});s=hit.state;
  assert.equal(find(s,'knight').mount.hp,0);assert.equal(find(s,'knight').mount.status,'fallen');assert.equal(find(s,'knight').hp,4);
  assert.deepEqual(Array.from(hit.events.filter(e=>['mount-hit','mount-fall','hit'].includes(e.type)),e=>[e.type,e.amount]),[['mount-hit',1],['mount-fall',undefined],['hit',2]]);
  const next=core.create('knight',1,false,1.6,'interception',{stageId:'village',upgrades:s.upgrades,carry:core.campaignCarry(s)});
  assert.equal(find(next,'knight').mount.hp,0);assert.equal(find(next,'knight').movesLeft,1);assert.equal(find(next,'knight').hp,7);
});

test('a wounded mount carries its real remaining health and shields directed interception previews',()=>{
  let s=setup('knight',['horse']);Object.assign(find(s,'other'),{x:30,y:50});Object.assign(find(s,'minion'),{x:22,y:50});
  s=act(s,{type:'guard',actorId:'knight',targetId:'other'}).state;find(s,'knight').hp=1;find(s,'minion').damage=2;
  const preview=core.interceptionPreview(s,'other',[{x:30,y:50},{x:20,y:50}]);assert.equal(preview.protectedBy,'knight');assert.equal(preview.lethal,false);
  s.role='wizard';Object.assign(find(s,'wizard'),{x:50,y:50});s=act(s,{type:'cast',actorId:'wizard',targetId:'knight'}).state;
  assert.equal(find(s,'knight').mount.hp,1);assert.equal(find(s,'knight').hp,1);
  const next=core.create('knight',1,false,1.6,'interception',{stageId:'village',upgrades:s.upgrades,carry:core.campaignCarry(s)});assert.equal(find(next,'knight').mount.hp,1);assert.equal(find(next,'knight').movesLeft,2);
});

test('inspiration increases only nearby living defenders damage and expires at next knight turn',()=>{
  let s=setup('knight',['inspire']);s.entities.push(troop('archer','archer',35,65,2),troop('spear','spearman',37,60));Object.assign(find(s,'minion'),{x:46,y:65,hp:6,maxHp:6});s.combatHope=5;
  s=act(s,{type:'inspire',actorId:'knight'}).state;
  assert.equal(core.damageOf(s,find(s,'archer')),2);assert.equal(core.damageOf(s,find(s,'spear')),3);assert.equal(core.damageOf(s,find(s,'knight')),2);
  s=act(s,{type:'shoot',actorId:'archer',targetId:'minion'}).state;assert.equal(find(s,'minion').hp,4);
  find(s,'spear').x=80;assert.equal(core.damageOf(s,find(s,'spear')),2,'leaving the banner radius removes the bonus');
  s=core.endTurn(s).state;assert.equal(find(s,'knight').inspiring,false);assert.equal(core.damageOf(s,find(s,'archer')),1);
});

test('sweep hits each nearby minion once, keeps distant enemies and civilians untouched, and costs two hope',()=>{
  let s=setup('knight',['sweep']);s.entities.push(troop('near','minion',35,63,3),troop('far','minion',70,30,3));s.combatHope=3;
  const result=act(s,{type:'sweep',actorId:'knight'});s=result.state;
  assert.equal(find(s,'minion').status,'fallen');assert.equal(find(s,'near').hp,1);assert.equal(find(s,'far').hp,3);assert.equal(find(s,'other').hp,1);assert.equal(s.combatHope,1);
  assert.equal(result.events.filter(e=>e.type==='sweep').length,1);assert.equal(result.events.filter(e=>e.type==='area-impact').length,2);
});

test('automatic raising is ready immediately and preserves corpse, soul and army accounting',()=>{
  let s=setup('wizard',[],['auto-raise']);Object.assign(find(s,'knight'),{x:15,y:18});Object.assign(find(s,'wizard'),{x:75,y:50});Object.assign(find(s,'other'),{x:60,y:50});Object.assign(find(s,'minion'),{x:82,y:80});
  const killed=act(s,{type:'cast',actorId:'wizard',targetId:'other'});s=killed.state;
  const event=killed.events.find(e=>e.type==='summon');assert(event&&event.automatic);assert.equal(event.corpseId,'other');assert.equal(s.souls,1);assert.equal(s.lost,1);assert.equal(core.isRaisable(find(s,'other')),false);
  const spirit=find(s,event.targetId);assert.equal(spirit.movesLeft,1);assert.equal(spirit.actionsLeft,1);assert.equal(spirit.reactionReady,true);assert.equal(core.actionAvailable(s,spirit,'move'),true);
  const step=core.act(s,{type:'move',actorId:spirit.id,x:spirit.x,y:spirit.y+5});assert.equal(step.error,null);s=step.state;
  s=core.endTurn(s).state;assert.equal(find(s,spirit.id).movesLeft,1);assert.equal(find(s,spirit.id).actionsLeft,1);assert.equal(find(s,spirit.id).reactionReady,true);assert.equal(s.souls,1);
});

test('automatic raising works above the old army cap and only raises human victims',()=>{
  let s=setup('wizard',[],['auto-raise']);Object.assign(find(s,'wizard'),{x:65,y:50});Object.assign(find(s,'other'),{x:55,y:50});s.entities.push(troop('cap2','minion',78,25),troop('cap3','minion',78,75));
  const capped=act(s,{type:'cast',actorId:'wizard',targetId:'other'});assert(capped.events.some(e=>e.type==='summon'));assert(!core.isRaisable(find(capped.state,'other')));assert.equal(capped.state.entities.filter(e=>e.kind==='minion'&&e.hp>0).length,4);assert.equal(capped.state.souls,1);
  s=setup('wizard',[],['auto-raise']);Object.assign(find(s,'minion'),{x:55,y:50});s.entities.push(troop('spearman','spearman',50,50,1));
  const hit=act(s,{type:'strike',actorId:'minion',targetId:'spearman'});assert.equal(hit.events.find(e=>e.type==='summon').corpseId,'spearman');assert.equal(hit.state.souls,1);
  s=setup('knight',[],['auto-raise']);const fallen=act(s,{type:'strike',actorId:'knight',targetId:'minion'});assert(!fallen.events.some(e=>e.type==='summon'));assert.equal(fallen.state.souls,0);
});

test('barricades block movement, cannot shelter residents and can be struck or burned',()=>{
  let s=setup('wizard',[],['burn']);s.houses=[{id:'barrier',kind:'barricade',team:'neutral',x:55,y:50,hp:3,maxHp:3,bodyRadius:5,status:'active'}];Object.assign(find(s,'minion'),{x:45,y:50});Object.assign(find(s,'wizard'),{x:70,y:50});
  assert.equal(core.check(s,{type:'move',actorId:'minion',x:57,y:50}).error,'occupied');
  assert.equal(core.planEnter(s,'other','barrier'),null);assert.equal(core.occupant(s,s.houses[0]),undefined);
  s=act(s,{type:'strike',actorId:'minion',targetId:'barrier'}).state;assert.equal(s.houses[0].hp,2);
  const burned=act(s,{type:'burn',actorId:'wizard',targetId:'barrier'});s=burned.state;assert.equal(s.houses[0].status,'ruined');assert.equal(s.souls,0);assert.equal(burned.events.find(e=>e.type==='house-destroyed').kind,'barricade');
  assert.equal(core.check(s,{type:'move',actorId:'minion',x:57,y:50}).ok,true);
});

test('undead break a barricade across a closed route instead of remaining permanently idle',()=>{
  const s=setup('wizard');s.bounds={left:12,right:88,top:44,bottom:56};s.entities=s.entities.filter(e=>['knight','wizard','villager','minion'].includes(e.id));
  Object.assign(find(s,'wizard'),{x:85,y:50,movesLeft:0,actionsLeft:0});Object.assign(find(s,'knight'),{x:15,y:50});Object.assign(find(s,'villager'),{x:25,y:50});Object.assign(find(s,'minion'),{x:55,y:50});
  s.houses=[{id:'barrier',kind:'barricade',team:'neutral',x:45,y:50,hp:3,maxHp:3,bodyRadius:7,status:'active'}];
  const choice=core.tacticalAction(s,'wizard');assert.equal(choice.type,'strike');assert.equal(choice.targetId,'barrier');assert.equal(act(s,choice).state.houses[0].hp,2);
});

test('burn plus automatic raising collects one resident soul and creates one ready spirit at the ruin',()=>{
  const s=setup('wizard',[],['burn','auto-raise']);Object.assign(find(s,'wizard'),{x:65,y:50});Object.assign(find(s,'other'),{x:55,y:50,houseId:'house'});
  s.houses=[{id:'house',kind:'house',team:'neutral',x:55,y:50,hp:2,maxHp:3,bodyRadius:5,status:'active'}];
  const result=act(s,{type:'burn',actorId:'wizard',targetId:'house'}),summons=result.events.filter(e=>e.type==='summon');assert.equal(summons.length,1);assert.equal(summons[0].corpseId,'other');assert.equal(result.state.souls,1);assert.equal(result.state.lost,1);assert.equal(find(result.state,summons[0].targetId).actionsLeft,1);assert.equal(find(result.state,'other').raised,true);
});

test('fourth battle hands off without a charge; fifth dismounts and spends the last hope exactly once',()=>{
  for(const role of ['knight','wizard']){
    let s=core.create(role,1,false,1.6,'interception',{stageId:'outskirts',deferFinale:true,upgrades:{knight:['horse'],wizard:[]}});s.houses=[];s.props=[];s.meadow.openingPending=false;
    for(const resident of s.entities.filter(e=>e.team==='civilian')){resident.status='escaped';s.rescued++;}s.entities.push(troop('witness','archer',30,30));
    Object.assign(find(s,'wizard'),{x:45,y:30});Object.assign(find(s,'knight'),{x:25,y:70});s.role='wizard';
    const handoff=act(s,{type:'cast',actorId:'wizard',targetId:'witness'});assert.equal(handoff.state.outcome.reason,'finale-ready');assert(!handoff.events.some(e=>e.type==='last-charge'));assert.equal(handoff.state.combatHope,3);
    const carry=core.campaignCarry(handoff.state),input=copy(carry);const finale=core.create(role,1,false,1.6,'interception',{stageId:'finale',finale:true,carry,upgrades:s.upgrades});
    assert.equal(find(finale,'knight').mount.status,'dismounted');assert.equal(find(finale,'knight').mount.hp,2);assert.equal(finale.combatHope,1);assert.equal(finale.finaleInitialHope,3);
    assert.equal(finale.entities.filter(e=>e.team==='civilian'&&e.status==='active').length,0);assert.equal(finale.entities.filter(e=>e.kind==='minion'&&e.status==='active').length,9);
    const charged=act(finale,{type:'last-charge',actorId:'knight',targetId:'wizard'});assert.equal(charged.state.combatHope,0);assert.equal(charged.state.outcome.reason,'last-charge');assert.equal(charged.events.filter(e=>e.type==='last-charge').length,1);assert.equal(charged.state.outcome.campaignTotals.saved,5);
    assert.deepEqual(copy(charged.state.outcome.carry),input,'cinematic extras and movement never rewrite campaign accounting');assert.equal(core.act(charged.state,{type:'last-charge',actorId:'knight'}).error,'ended');
  }
});

test('a lethal fourth-stage hit forces handoff with real stranded survivors; a truly dead input knight is never revived',()=>{
  let s=core.create('wizard',1,false,1.6,'interception',{stageId:'outskirts',deferFinale:true});s.props=[];s.houses=[];s.meadow.openingPending=false;Object.assign(find(s,'knight'),{x:45,y:50,hp:1});Object.assign(find(s,'wizard'),{x:60,y:50});
  const result=act(s,{type:'cast',actorId:'wizard',targetId:'knight'});s=result.state;assert.equal(s.outcome.reason,'finale-ready');assert.equal(s.outcome.knightFallen,false);assert.equal(find(s,'knight').hp,1);assert.equal(s.rescued,0);assert.equal(s.outcome.remaining,5);assert(s.entities.filter(e=>e.team==='civilian').every(e=>e.status==='retreated'));
  assert(result.events.every(e=>find(e.state,'knight').hp>=1),'staged retreat never emits a false zero-health snapshot');assert(result.events.some(e=>e.type==='cast'&&e.lastHopeGuard));assert(!result.events.some(e=>e.type==='hit'&&e.targetId==='knight'),'blocked finishing hit does not animate false damage');
  const carry=core.campaignCarry(s);assert.equal(carry.remaining,5);assert.equal(carry.survivorIds.length,5);
  const finale=core.create('wizard',1,false,1.6,'interception',{stageId:'finale',carry});assert.equal(finale.campaignTotals.saved,0);assert.equal(finale.campaignTotals.stranded,5);
  const escaped=core.finaleEscape(finale,carry.survivorIds[0]);assert.equal(finale.campaignTotals.saved,0,'escape does not mutate the source');assert.equal(escaped.state.campaignTotals.saved,1);assert.equal(escaped.state.campaignTotals.stranded,4);assert.equal(escaped.events[0].type,'save');assert.equal(core.finaleEscape(escaped.state,carry.survivorIds[0]).events.length,0);assert.equal(core.finaleEscape(escaped.state,'wizard').error,'invalid-target');
  const dead=core.create('wizard',1,false,1.6,'interception',{stageId:'finale',carry:{...carry,knightHp:0}});assert.equal(find(dead,'knight').hp,0);assert.equal(dead.phase,'ended');assert.equal(dead.outcome.knightFallen,true);assert.equal(core.act(dead,{type:'last-charge',actorId:'knight'}).error,'ended');
});

test('forced early retreat shows only actual lost hearts while a mounted lethal hit still breaks the horse first',()=>{
  let s=setup('wizard',['horse']);Object.assign(find(s,'knight'),{hp:2});Object.assign(find(s,'wizard'),{x:50,y:50,damage:5});
  const result=act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(result.state.outcome.retreatCause,'forced-back');assert.equal(find(result.state,'knight').hp,1);assert.equal(find(result.state,'knight').mount.status,'fallen');
  const hit=result.events.find(e=>e.type==='hit');assert.equal(hit.damage,1);assert.equal(find(hit.state,'knight').hp,1);assert(result.events.every(e=>find(e.state,'knight').hp>=1));assert(!result.events.some(e=>e.type==='fall'&&e.targetId==='knight'));
});


test('hellfire hits a defender for two, rejects allies, respects range and has three charges',()=>{
 const s=setup('wizard',[],['burn']);Object.assign(find(s,'wizard'),{x:70,y:50});
 s.entities.push(troop('guard','spearman',55,50,3));
 assert.equal(core.check(s,{type:'burn',actorId:'wizard',targetId:'minion'}).error,'invalid-target');
 Object.assign(find(s,'mother'),{x:5,y:5});assert.equal(core.check(s,{type:'burn',actorId:'wizard',targetId:'mother'}).error,'out-of-range');
 const hit=act(s,{type:'burn',actorId:'wizard',targetId:'guard'});assert.equal(find(hit.state,'guard').hp,1);
 assert(hit.events.some(e=>e.type==='cast'&&e.burn&&e.damage===2));assert.equal(find(hit.state,'wizard').actionsLeft,0);
 assert.equal(core.skillCharges(hit.state,find(hit.state,'wizard'),'burn'),2);
 find(hit.state,'wizard').actionsLeft=1;const second=act(hit.state,{type:'burn',actorId:'wizard',targetId:'guard'});
 find(second.state,'wizard').actionsLeft=1;Object.assign(find(second.state,'knight'),{x:60,y:45});const third=act(second.state,{type:'burn',actorId:'wizard',targetId:'knight'});find(third.state,'wizard').actionsLeft=1;assert.equal(core.check(third.state,{type:'burn',actorId:'wizard',targetId:'knight'}).error,'skill-used');
});


test('inspiration costs three hope, has two charges per battle and cannot stack',()=>{
  let s=setup('knight',['inspire']);s.entities.push(troop('archer','archer',35,65,2));
  const action={type:'inspire',actorId:'knight'};
  s.combatHope=3;assert.equal(core.check(s,action).error,'insufficient-hope');
  assert.equal(core.skillCharges(s,find(s,'knight'),'inspire'),2);
  s.combatHope=4;s=act(s,action).state;assert.equal(s.combatHope,1);
  assert.equal(core.skillCharges(s,find(s,'knight'),'inspire'),1);
  find(s,'knight').actionsLeft=1;s.combatHope=6;
  const before=JSON.stringify(s);assert.equal(core.act(s,action).error,'already-inspired');assert.equal(JSON.stringify(s),before);
  assert.equal(core.damageOf(s,find(s,'archer')),2);
  s=core.endTurn(s).state;
  assert.equal(find(s,'knight').inspiring,false);s.combatHope=6;
  s=act(s,action).state;assert.equal(s.combatHope,3);
  s=core.endTurn(s).state;s.combatHope=6;
  assert.equal(core.skillCharges(s,find(s,'knight'),'inspire'),0);
  assert.equal(core.actionAvailable(s,find(s,'knight'),'inspire'),false);
  assert.equal(core.check(s,action).error,'skill-used');
  const next=core.create('knight',1,false,1.6,'interception',{stageId:'village',upgrades:s.upgrades,carry:core.campaignCarry(s)});
  assert.equal(core.skillCharges(next,find(next,'knight'),'inspire'),2);
});
