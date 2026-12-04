const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,'),ctx);
const c=ctx.ZargotaToyBattleCore,get=c.findTarget;
const create=(stageId='approach',upgrades={knight:[],wizard:[]},carry)=>{
 const s=c.create('wizard',19,false,1.6,'interception',{stageId,upgrades,carry,deferFinale:true});delete s.meadow.openingPending;return s;
};
test('last guard spends exactly one hope, including zero reserve, in early and last battles',()=>{
 for(const stage of ['approach','outskirts'])for(const hope of [1,2,4,6]){
  const s=create(stage);s.combatHope=hope;const k=get(s,'knight'),w=get(s,'wizard');k.hp=1;w.x=k.x+8;w.y=k.y;
  const r=c.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});
  assert.equal(r.error,null);assert.equal(r.state.combatHope,hope-1);
  assert.equal(r.state.outcome.carry.combatHope,hope-1);
  assert.deepEqual(Array.from(r.events.filter(e=>e.type==='hope'),e=>e.cause),['last-guard']);
 }
});
test('hope capacity grows by location, survives carry/resume and never changes the daily role meter',()=>{
 let carry;
 for(const [i,stage] of ['meadow','approach','village','outskirts'].entries()){
  const s=create(stage,{knight:['rally'],wizard:[]},carry);s.role='knight';s.deferFinale=false;
  assert.equal(c.hopeMax(s),6+i);s.combatHope=c.hopeMax(s)-1;
  const r=c.act(s,{type:'rally',actorId:'knight'});assert.equal(r.error,null);assert.equal(r.state.combatHope,6+i);
  carry=c.campaignCarry(r.state);const resumed=JSON.parse(JSON.stringify(r.state));assert.equal(c.hopeMax(resumed),6+i);
  get(resumed,'knight').actionsLeft=1;resumed.skillUses={};assert.equal(c.check(resumed,{type:'rally',actorId:'knight'}).error,'hope-full');
 }
 assert.equal(c.hopeMax({stageId:'finale'}),9);assert.equal(c.hopeMax({stageId:'village',practice:true}),6);assert.equal(c.hopeMax({}),6);
});
test('expanded catapult and inspiration have inclusive radius boundaries; wizard magic stays unchanged',()=>{
 const s=create('outskirts',{knight:['inspire','bombard'],wizard:['wide-magic']});const k=get(s,'knight'),w=get(s,'wizard');
 assert(Math.abs(c.areaRadius(s,k,'bombard')-12*1.35)<1e-8);assert.equal(c.areaRadius(s,w,'cast'),12);
 assert(Math.abs(c.abilityRange(s,'inspire',k)-26*1.35)<1e-8);
 const spirit=get(s,'minion');Object.assign(spirit,{x:50,y:50+16.2});
 assert(c.areaTargets(s,{type:'bombard',actorId:k.id,x:50,y:50}).some(e=>e.id===spirit.id));spirit.y+=.01;
 assert(!c.areaTargets(s,{type:'bombard',actorId:k.id,x:50,y:50}).some(e=>e.id===spirit.id));
});
function tactics(upgrades){const s=create('approach',{knight:upgrades,wizard:[]});s.combatHope=7;s.houses=[];s.props=[];Object.assign(get(s,'knight'),{x:40,y:50});Object.assign(get(s,'wizard'),{x:85,y:25});s.entities=s.entities.filter(e=>e.team!=='civilian'||e.id==='mother');Object.assign(get(s,'mother'),{x:25,y:75});return s;}
test('AI saves catapult on a single target and aims between separated enemies to hit two',()=>{
 const s=tactics(['bombard']);s.entities=s.entities.filter(e=>e.kind!=='minion');assert.notEqual(c.tacticalAction(s,'knight')?.type,'bombard');
 const spirit={...get(s,'wizard'),id:'test-spirit',kind:'minion',hp:3,maxHp:3,x:65,y:50};s.entities.push(spirit);Object.assign(get(s,'wizard'),{x:65,y:80});
 const action=c.tacticalAction(s,'knight');assert.equal(action.type,'bombard');assert.equal(c.check({...s,role:'knight'},action).ok,true);assert.equal(c.areaTargets(s,action).length,2);
});
test('AI does not inspire a lone ally, inspires two, and repositions to include a third',()=>{
 const s=tactics(['inspire']);Object.assign(get(s,'wizard'),{x:65,y:45});s.entities=s.entities.filter(e=>e.kind!=='minion');
 const a=get(s,'archer-north'),b=get(s,'archer-south');Object.assign(a,{x:50,y:42});Object.assign(b,{x:80,y:80});
 assert.notEqual(c.tacticalAction(s,'knight')?.type,'inspire');
 Object.assign(b,{x:50,y:62});assert.equal(c.tacticalAction(s,'knight').type,'inspire');
 s.entities.push({...a,id:'third-archer',x:66,y:56});
 const step=c.tacticalAction(s,'knight');assert.equal(step.type,'move');assert.equal(step.actorId,'knight');
 const moved=c.act({...s,role:'knight'},step);assert.equal(moved.error,null);const buff=c.tacticalAction(moved.state,'knight');assert.equal(buff.type,'inspire');
 const result=c.act(moved.state,buff);assert.equal(result.error,null);assert.equal(result.events.find(e=>e.type==='inspire').targetIds.length,3);
});
test('rescue shield originates at the knight, never at the attacker',()=>{
 const s=create('outskirts'),target=s.entities.find(e=>e.escapeShield),w=get(s,'wizard'),k=get(s,'knight');Object.assign(target,{x:55,y:50,hp:1});Object.assign(w,{x:65,y:50});
 const r=c.act(s,{type:'cast',actorId:w.id,targetId:target.id});assert.equal(r.error,null);
 const shield=r.events.find(e=>e.type==='rescue-shield');assert.equal(shield.actorId,k.id);assert.equal(shield.from.x,k.x);assert.equal(shield.from.y,k.y);
 assert.equal(r.state.rescued,1);assert.equal(get(r.state,target.id).status,'escaped');
 assert.equal(get(r.state,target.id).x,r.events.find(e=>e.type==='resident-escape').to.x,'rendered state must not snap an escaped token back onto the field');
});
test('household preambles remove figurine speech while preserving in-play dialogue and daily hope',()=>{
 const x={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-stage-core.js'),'utf8'),x);const stage=x.window.ZargotaToyStageCore;
 const toy={speaker:'esteros-toy-wizard',text:'Authored encounter',textUk:'Authored encounter UK'},mother={speaker:'esteros-mother',text:'Mother',textUk:'Mother UK'};
 const project={minigames:{strawStory:{enabled:true,knightNodeId:'home-k',wizardNodeId:'home-w',knightBoardNodeId:'board-k',wizardBoardNodeId:'board-w'}},nodes:[{id:'home-k',slides:[mother,toy]},{id:'home-w',slides:[mother,toy]},{id:'board-w',slides:[toy]}]};
 stage.preparePrelude(project);assert.equal(project.nodes[0].slides.length,1);assert.equal(project.nodes[1].slides[0],mother);assert.equal(project.nodes[2].slides[0],toy);stage.preparePrelude(project);assert.equal(project.nodes[0].slides.length,1);
 assert.equal(stage.result({esterosResolve:{hope:6}}).role,'knight');assert.equal(stage.result({esterosResolve:{hope:5}}).role,'wizard');
});
test('an approach stalemate cannot become an endless guard loop behind scenery',()=>{
 let s=c.create('wizard',19,false,1.6,'interception',{stageId:'approach',guaranteedArmy:true,upgrades:{knight:[],wizard:['sturdy']}});delete s.meadow.openingPending;
 s.entities=s.entities.filter(e=>(e.team!=='civilian'||e.id==='mother')&&e.kind!=='archer');s.houses=[];s.props=[];s.initialResidents=1;
 Object.assign(get(s,'knight'),{x:45.5,y:50});Object.assign(get(s,'mother'),{x:35,y:50});
 [[30.5,50],[35,42.8],[35,57.2],[39.5,50]].forEach(([x,y],i)=>s.props.push({id:'barrier-'+i,kind:'haystack',x,y,bodyRadius:4,status:'active'}));
 // These positions do not overlap: the failure is route/AI progress, not bad placement.
 const bodies=[...s.entities,...s.props];for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++)assert(c.distance(bodies[i],bodies[j])>=(bodies[i].bodyRadius||3)+(bodies[j].bodyRadius||3));
 let fourth;
 for(let n=0;n<4;n++){const r=c.endTurn(s);assert.equal(r.error,null);s=r.state;if(n===3)fourth=r;}
 assert(fourth.events.some(e=>e.type==='move'&&e.actorId==='knight'),'knight advances instead of casting guard forever');
 assert(get(s,'knight').x>50);assert.equal(s.knightStalledRounds,0);
});
test('catapult prefers three targets even when no token or pair midpoint covers the triangle',()=>{
 const s=tactics(['bombard']);s.entities=s.entities.filter(e=>e.team!=='wizard');
 const base={kind:'minion',team:'wizard',status:'active',hp:3,maxHp:3,movesLeft:1,actionsLeft:1,damage:1};
 s.entities.push({...base,id:'a',x:60,y:30},{...base,id:'b',x:60+26/1.6,y:30},{...base,id:'c',x:60+13/1.6,y:30+Math.sqrt(3)*13});
 const shot=c.tacticalAction(s,'knight');assert.equal(shot.type,'bombard');assert.equal(c.areaTargets(s,shot).length,3);
});
