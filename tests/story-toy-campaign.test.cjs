const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function harness(options={}){
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(k,v){this[k]=v;}};this.dataset={};this.attributes={};}
  appendChild(el){this.children.push(el);el.parent=this;return el;}
  append(...els){els.forEach(el=>this.appendChild(el));}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(el=>el!==this);}
  setAttribute(k,v){this.attributes[k]=v;} focus(){this.focused=true;}
  get firstElementChild(){return this.children[0];}
  all(){return [this,...this.children.flatMap(el=>el.all())];}
 }
 const document={createElement:tag=>new Element(tag),body:new Element('body')},boards=[],dialogs=[],results=[],audioCalls=[];let closed=0;
 const audio={stops:0,muted:[],stop(){this.stops++;},setMuted(v){this.muted.push(v);}};
 const w={ZargotaToyAudio:{open(cfg){audioCalls.push(cfg);return audio;}},ZargotaToyStage:{openBoard(config){const row={config,stops:0};boards.push(row);options.syncBoard?.(config);return()=>row.stops++;}},ZargotaCardEvents:{dialogue(project,node,host,api,done){const row={project,node,host,api,done,stops:0};dialogs.push(row);if(options.syncDialogue)done();return()=>row.stops++;}}};
 if(options.storage)w.sessionStorage=options.storage;
 if(options.layoutModel)w.ZargotaToyLayouts=options.layoutModel;
 const timers=new Map();let timerId=0;const ctx={Math:Object.assign(Object.create(Math),{random:()=>options.random??0}),window:w,document,setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}};vm.createContext(ctx);
 for(const file of [...(options.realLayouts?['story-toy-layout-presets.js','story-toy-layouts.js']:[]),'story-toy-battle-core.js','story-toy-campaign.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const base={parent:document.body,role:'wizard',lang:'uk',reducedMotion:true,project:{nodes:[]},onClose(){closed++;},onComplete(r){results.push(r);}};
 const stop=w.ZargotaToyCampaign.open({...base,...options.config});
 function stateFor(board=boards.at(-1)){
  const cfg=board.config;
  return w.ZargotaToyBattleCore.create(cfg.role,1,false,1.6,'interception',{stageId:cfg.stageId,upgrades:cfg.upgrades,carry:cfg.carry,layout:options.realLayouts?cfg.layout:undefined});
 }
 function finish({lostIds=[],remainingIds=[],fallen=false}={}){
  const board=boards.at(-1),s=stateFor(board);
  for(const e of s.entities.filter(e=>e.team==='civilian')){e.status=lostIds.includes(e.id)?'fallen':remainingIds.includes(e.id)?'active':'escaped';if(e.status==='fallen')e.hp=0;}
  s.lost=lostIds.length;s.rescued=s.entities.filter(e=>e.team==='civilian'&&e.status==='escaped').length;
  s.combatHope=2;s.entities.find(e=>e.id==='knight').hp=fallen?0:3;
  s.outcome={reason:fallen?'overrun':'escaped',knightFallen:fallen,remaining:remainingIds.length};
  const receipt={role:board.config.role,saved:s.rescued,lost:s.lost,outcome:s.outcome,state:s};board.config.onComplete(receipt);return receipt;
 }
 function finishFinale(){const cfg=boards.at(-1).config,receipt={role:cfg.role,saved:cfg.finaleTotals.saved,lost:cfg.finaleTotals.lost,hope:0,campaignTotals:cfg.finaleTotals,outcome:{reason:'last-charge',campaignTotals:cfg.finaleTotals}};cfg.onComplete(receipt);return receipt;}
 return {w,stop,timers,boards,dialogs,results,document,finish,finishFinale,stateFor,audio,audioCalls,get closed(){return closed;},cards(){return document.body.all().filter(el=>el.dataset.upgrade);},next(){return document.body.all().find(el=>el.className==='zg-toy-upgrade-continue');},quit(){return document.body.all().find(el=>el.className==='zg-toy-upgrade-close');}};
}
const flush=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
(async()=>{
 {
  const h=harness(),button=h.document.body.all().find(n=>n.className==='zg-toy-test-skip'),cfg=h.boards.at(-1).config;let calls=0;
  assert(button&&!button.hidden);assert.equal(button.disabled,true);assert.equal(cfg.testControls,true);
  const complete=()=>{calls++;cfg.onTestControls({enabled:false});return true;};
  cfg.onTestControls({enabled:true,complete});button.onclick();button.onclick();assert.equal(calls,1);assert.equal(button.disabled,true);
  h.finish();assert.equal(button.hidden,true);h.stop();
 }

 // Both branches are reachable, and restoring an offer cannot reroll the opponent.
 for(const [random,expected] of [[0,['double-strike','inspire','bombard']],[.99,['horse','sweep','renewal']]]){
  let snapshot;const h=harness({random,config:{resumeCheckpoint:null,onCampaignCheckpoint:c=>snapshot=c}});
  for(let tier=0;tier<3;tier++){h.finish();await flush();assert.equal(snapshot.choice.opponent,expected[tier]);h.cards()[0].onclick();h.next().onclick();}
  assert.deepEqual(Array.from(h.boards.at(-1).config.upgrades.knight),expected);h.stop();
  const direct=harness({random,config:{startIndex:3}});assert.deepEqual(Array.from(direct.boards[0].config.upgrades.knight),expected);direct.stop();
 }
 {
  let snapshot;const h=harness({random:.99,config:{resumeCheckpoint:null,onCampaignCheckpoint:c=>snapshot=c}});
  h.finish();await flush();assert.equal(snapshot.choice.opponent,'horse');h.stop();
  const resumed=harness({random:0,config:{resumeCheckpoint:snapshot}});resumed.cards()[0].onclick();resumed.next().onclick();
  assert.deepEqual(Array.from(resumed.boards.at(-1).config.upgrades.knight),['horse']);
  assert.equal(resumed.stateFor().entities.find(e=>e.id==='knight').mount.hp,2);resumed.stop();
 }
 // Fresh story runs ignore the old global campaign save; explicit run snapshots resume.
 {
  const storage={getItem:()=>JSON.stringify({index:4,carry:{},learned:{knight:[],wizard:[]}}),setItem(){throw Error('story save must remain in the story run');},removeItem(){}};
  let snapshot;const h=harness({storage,config:{resumeCheckpoint:null,onCampaignCheckpoint:c=>snapshot=c}});
  assert.equal(h.boards[0].config.stageId,'meadow');const board=h.stateFor();board.turn=7;h.boards[0].config.onCheckpoint(board);assert.equal(snapshot.boardState.turn,7);h.stop();
  const resumed=harness({storage,config:{resumeCheckpoint:snapshot}});assert.equal(resumed.boards[0].config.resumeState.turn,7);resumed.stop();
 }
 // The cinematic ability is selected after battle IV, with a resumable boundary.
 for(const role of ['wizard','knight']){
  const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const h=harness({storage,config:{role,finaleFilm:true}});
  for(let i=0;i<4;i++){h.finish();await flush();if(i<3){h.cards()[0].onclick();h.next().onclick();}}
  assert.equal(h.boards.length,4,'no finale tokens or artwork before spell selection');
  assert.equal(h.cards().length,1);assert.equal(h.cards()[0].dataset.upgrade,'soul-rupture');
  const snapshot=JSON.parse([...data.values()][0]);assert.equal(snapshot.index,4);assert.equal(snapshot.choice.phase,'final-upgrade');
  h.stop();const resumed=harness({storage,config:{role,finaleFilm:true}});
  assert.equal(resumed.boards.length,0);assert.equal(resumed.cards().length,1);
  const card=resumed.cards()[0];assert(card.all().some(e=>e.textContent==='«Не кожна тиша — спокій».'));
  card.onclick();card.onclick();assert.equal(resumed.boards.length,1);assert.equal(resumed.boards[0].config.stageId,'finale');
  assert.equal(resumed.boards[0].config.upgrades.wizard.filter(x=>x==='soul-rupture').length,1);
  resumed.stop();const again=harness({storage,config:{role,finaleFilm:true}});
  assert.equal(again.cards().length,0,'accepted ability does not repeat on recovery');assert.equal(again.boards.length,1);again.stop();
 }
 {
  const h=harness({config:{startIndex:4,finaleFilm:true,reducedMotion:false}});
  h.cards()[0].onclick();assert.equal(h.boards.length,0);assert.equal(h.timers.size,1);h.stop();assert.equal(h.timers.size,0);
 }

 {const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const h=harness({storage}),state=h.stateFor();state.turn=7;state.entities.find(e=>e.id==='wizard').hp=2;
 h.boards[0].config.onCheckpoint(state);h.boards[0].config.onClose(state);
 const resumed=harness({storage});assert.equal(resumed.boards[0].config.resumeState.turn,7);assert.equal(resumed.boards[0].config.resumeState.entities.find(e=>e.id==='wizard').hp,2);resumed.stop();
 const fresh=harness({storage,config:{startIndex:0}});assert.equal(fresh.boards[0].config.resumeState,undefined);fresh.stop();}

 for(const role of ['wizard','knight']){
  const h=harness({config:{role}});const chosen=[];
  for(let i=0;i<4;i++){
   assert.equal(h.boards.length,i+1);assert.equal(h.boards[i].config.role,role);
   assert.equal(h.boards[i].config.audio,h.audio,'all stages share one soundtrack');assert.equal(h.audio.stops,0);
   assert.equal(h.boards[i].config.stageId,['meadow','approach','village','outskirts'][i]);
   assert.equal(h.boards[i].config.deferFinale,true,'ordinary battles cannot spend the final hope on the climax');
   h.finish(i===0?{lostIds:['other']}:{ });await flush();
   assert.equal(h.boards[i].stops,1);
   if(i<3){
    if(i<3){const cards=h.cards();assert.equal(cards.length,2,'two approved abilities offered at the all three breaks');assert.notEqual(cards[0].dataset.upgrade,cards[1].dataset.upgrade);assert(cards.every(c=>!chosen.includes(c.dataset.upgrade)));chosen.push(cards[0].dataset.upgrade);cards[0].onclick();cards[1].onclick();h.next().onclick();}
    else{assert.equal(h.cards().length,0);const next=h.next();next.onclick();next.onclick();}
    await flush();const cfg=h.boards[i+1].config;assert.equal(cfg.upgrades[role].length,Math.min(3,i+1));
    assert.equal(cfg.carry.lost,1);assert.deepEqual(Array.from(cfg.carry.survivorIds),['villager','mother','resident4','resident5']);
    const state=h.stateFor();assert(!state.entities.some(e=>e.id==='other'),'dead resident never resurrects in later stage');
    assert.equal(state.combatHope,2,'transition never refills hope');
   }
  }
  assert.equal(h.boards.length,5);const finale=h.boards[4].config;assert.equal(finale.stageId,'finale');assert.equal(finale.cinematicFinale,true);assert.equal(finale.finale,true);assert.equal(finale.role,role);assert.equal(finale.audio,h.audio);assert.equal(finale.flankArrivals,false);assert.equal(finale.layout,undefined);
  assert.equal(h.dialogs.length,0,'cinematic board owns the final dialogue beats');assert.equal(h.results.length,0,'campaign awaits the staged fifth scene');assert.equal(h.audio.stops,0);
  const receipt=h.finishFinale();finale.onComplete(receipt);
  assert.equal(h.results.length,1);const r=h.results[0];assert.equal(r.saved,4);assert.equal(r.lost,1);assert.equal(r.originalTotal,5);assert.equal(r.stages.length,5);assert.equal(r.stages[4].cinematic,true);
  assert.equal(h.document.body.children.length,0);assert.equal(h.audioCalls.length,1);assert.equal(h.audio.stops,1);h.stop();assert.equal(h.audio.stops,1);
 }
 {
  const h=harness();const first=h.boards[0],receipt=h.finish();first.config.onComplete(receipt);await flush();
  assert.equal(h.cards().length,2,'duplicate callback cannot create a second choice');assert.equal(first.stops,1);
  h.cards()[0].onclick();h.next().onclick();first.config.onClose();await flush();assert.equal(h.closed,0,'stale board cannot close new stage');
  h.stop();h.boards.at(-1).config.onComplete(receipt);await flush();assert.equal(h.boards.length,2);
 }
 {
  const h=harness();h.finish();await flush();assert.equal(h.quit(),undefined);h.stop();h.stop();
  assert.equal(h.closed,0);assert.equal(h.document.body.children.length,0);assert.equal(h.results.length,0);
 }
 {
  for(const startIndex of [0,1,2]){
   const h=harness({realLayouts:true,config:{startIndex}}),state=h.stateFor(),lostIds=state.entities.filter(e=>e.team==='civilian').map(e=>e.id);
   h.finish({lostIds});await flush();
   assert.equal(h.cards().length,2,'total resident loss still offers the next upgrade');assert.equal(h.dialogs.length,0);assert.equal(h.results.length,0);
   h.cards()[0].onclick();h.next().onclick();await flush();
   const cfg=h.boards.at(-1).config,next=h.stateFor();
   assert.equal(cfg.stageId,['approach','village','outskirts'][startIndex]);assert.equal(cfg.carry.survivorIds.length,0);
   assert.equal(cfg.carry.lost,lostIds.length);assert(next.entities.some(e=>e.team==='civilian'&&e.status==='active'),'next location uses its authored new residents');
   assert.equal(next.previousLost,lostIds.length);assert(next.entities.some(e=>e.kind==='minion'&&e.status==='active'),'the undead advance to the next field');
   h.stop();
  }
 }
 {
  const h=harness({config:{startIndex:3}});h.finish({remainingIds:['mother','other','resident4','resident5'],fallen:true});await flush();
  assert.equal(h.dialogs[0].node.id,'home-toy-campaign-ending-defeated');h.dialogs[0].done();assert.equal(h.results[0].saved,1);assert.equal(h.results[0].outcome.remaining,4);
 }
 {
  const carry={survivorIds:['villager','mother'],knightHp:3,wizardHp:4,combatHope:2,lost:1,originalTotal:8,previousEscaped:3,previousStranded:2};
  const h=harness({config:{startIndex:3,carry}});h.finish({remainingIds:['mother'],fallen:true});await flush();
  assert.equal(h.dialogs[0].node.id,'home-toy-campaign-ending-defeated');h.dialogs[0].done();
  const result=h.results[0];assert.equal(result.saved,4);assert.equal(result.lost,1);assert.equal(result.stranded,3);
  assert.equal(result.saved+result.lost+result.stranded,result.originalTotal);assert.equal(result.outcome.remaining,1,'stage outcome remains local');
 }
 {
  const carry={survivorIds:['villager'],knightHp:3,wizardHp:4,combatHope:2,lost:1,originalTotal:5,previousEscaped:3,previousStranded:0};
  const h=harness({config:{startIndex:1,carry}});h.finish({lostIds:['villager']});await flush();
  assert.equal(h.cards().length,2);assert.equal(h.dialogs.length,0,'no premature lost ending');
  h.cards()[0].onclick();h.next().onclick();await flush();
  const next=h.boards.at(-1).config;assert.equal(next.stageId,'village');assert.equal(next.carry.previousEscaped,3);
  assert.equal(next.carry.lost,2);assert.equal(next.carry.survivorIds.length,0);assert.equal(h.results.length,0);h.stop();
 }
 {
  const layout={version:1,objects:[]},h=harness({layoutModel:{},config:{layouts:{meadow:layout}}});
  assert.equal(h.boards[0].config.layout,layout,'older layout APIs without stageLayout use the explicit stage layout');h.stop();
 }
 {
  const h=harness({syncBoard:cfg=>cfg.onClose()});assert.equal(h.closed,1);assert.equal(h.boards[0].stops,1,'synchronous close disposes returned handle');
 }
 {
  const h=harness({syncDialogue:true});h.finish({lostIds:['villager','mother','other','resident4','resident5'],fallen:true});await flush();assert.equal(h.results.length,1);assert.equal(h.dialogs[0].stops,1,'synchronous dialogue completion disposes returned handle');
 }
 {
  const h=harness();h.finish({lostIds:['other'],remainingIds:['mother']});await flush();h.cards()[0].onclick();h.next().onclick();
  const cfg=h.boards[1].config;assert.deepEqual(Array.from(cfg.carry.survivorIds),['villager','mother','resident4','resident5'],'forced retreat carries endangered living residents too');
  assert.equal(cfg.carry.knightHp,3);assert.equal(cfg.carry.combatHope,2);h.stop();
 }
 {
  const h=harness({config:{startIndex:3},syncBoard:cfg=>cfg.onComplete({saved:0,lost:3,outcome:{reason:'overrun'},state:{entities:[{id:'knight',hp:1,maxHp:5},{id:'wizard',hp:5,maxHp:5}],combatHope:0,previousLost:0,lost:3}})});
  assert.equal(h.boards[0].stops,1,'synchronous completion stops handle returned after callback');await flush();assert.equal(h.boards.length,2);assert.equal(h.boards[1].stops,1);assert.equal(h.results.length,1);
 }
 {
  const h=harness({config:{sound:false,finaleAt:144}});
  assert.equal(h.audioCalls[0].sound,false);assert.equal(h.audioCalls[0].finaleAt,144);
  h.boards[0].config.onSoundChange(true);assert.deepEqual(h.audio.muted,[false]);
  h.finish();await flush();assert.equal(h.audio.stops,0,'upgrade screen preserves music');h.stop();assert.equal(h.audio.stops,1);
 }
 {
  const custom={id:'home-toy-campaign-village',text:'author edit',textUk:'авторська правка'};
  const h=harness({config:{project:{nodes:[custom]}}});const p=h.w.ZargotaToyCampaign.withDialogues({nodes:[custom]});
  assert.equal(p.nodes.find(n=>n.id===custom.id),custom,'authored dialogue overrides are preserved');h.stop();
 }
 {
  const h=harness(),api=h.w.ZargotaToyCampaign;
  assert.deepEqual(Array.from(api.choices('knight',[],0)),['double-strike','horse']);
  assert.deepEqual(Array.from(api.choices('knight',[],1)),['inspire','sweep']);
  assert.deepEqual(Array.from(api.choices('wizard',[],0)),['sturdy','doublecast']);
  assert.deepEqual(Array.from(api.choices('wizard',[],1)),['burn','auto-raise']);
  for(const role of ['wizard','knight'])assert.equal(api.choices(role,[],2).length,2,'third pair is now approved');
  const nodes=api.nodes.filter(n=>n.id.startsWith('home-toy-finale-'));assert.equal(nodes.length,7);
  for(const node of nodes)for(const line of [node,...node.slides]){assert(line.text&&line.textUk);assert(['esteros-toy-knight','esteros-toy-wizard'].includes(line.speaker));}
  h.stop();
 }
 {
  const carry={survivorIds:['villager','mother'],knightHp:3,wizardHp:4,combatHope:1,lost:1,originalTotal:7,previousEscaped:3,previousStranded:1,spirits:[]};
  const h=harness({config:{startIndex:3,carry,reducedMotion:true}});h.finish();await flush();
  const cfg=h.boards[1].config;assert.equal(cfg.reducedMotion,true);assert.equal(cfg.finaleTotals.saved,5);assert.equal(cfg.finaleTotals.lost,1);assert.equal(cfg.finaleTotals.stranded,1);assert.equal(cfg.carry.spirits.length,0,'no replacement army is inserted by the campaign');
  h.finishFinale();assert.equal(h.results[0].saved,5,'banked rescues are counted once');assert.equal(h.results[0].saved+h.results[0].lost+h.results[0].stranded,7);
 }
 {
  const h=harness({config:{startIndex:3}});h.finish({lostIds:['villager','mother','other','resident4','resident5']});await flush();
  const cfg=h.boards[1].config;assert.equal(cfg.finaleTotals.saved,0);assert.equal(cfg.finaleTotals.lost,5);assert.equal(cfg.carry.survivorIds.length,0,'empty survivor branch remains empty in the staged scene');
  h.finishFinale();assert.equal(h.results[0].saved,0);assert.equal(h.results[0].lost,5);
 }
 {
  const h=harness({config:{startIndex:3}});h.finish();await flush();const cfg=h.boards[1].config;
  h.stop();cfg.onComplete({campaignTotals:cfg.finaleTotals});cfg.onClose();assert.equal(h.results.length,0);assert.equal(h.closed,0);assert.equal(h.boards[1].stops,1,'cancel stops the cinematic board once');assert.equal(h.audio.stops,1);
 }
 {
  const h=harness({config:{startIndex:4}}),cfg=h.boards[0].config;
  assert.equal(h.boards.length,1);assert.equal(cfg.stageId,'finale');assert.equal(cfg.carry.survivorIds.length,2);assert.equal(cfg.carry.spirits.length,3);assert.equal(cfg.carry.combatHope,3,'direct sample demonstrates the visible decay to the last hope');assert.equal(cfg.finaleTotals.saved,2);assert.equal(cfg.finaleTotals.lost,3);
  assert.match(h.w.ZargotaToyCampaign.finaleStage.background,/finale\.png$/);h.finishFinale();assert.equal(h.results[0].stages.length,1,'direct finale does not invent four played battles');assert.equal(h.results[0].saved+h.results[0].lost,5);
 }
 {
  const carry={survivorIds:[],residents:[],spirits:[],knightHp:1,wizardHp:4,combatHope:1,lost:5,souls:5,escaped:0,remaining:0,originalTotal:5};
  const h=harness({config:{startIndex:4,carry}}),cfg=h.boards[0].config;
  assert.equal(cfg.carry,carry,'explicit test carry is not replaced by samples');assert.equal(cfg.finaleTotals.saved,0);assert.equal(cfg.carry.spirits.length,0);h.finishFinale();assert.equal(h.results[0].saved,0);
 }
 for(const role of ['knight','wizard']){
  const h=harness({config:{startIndex:4,role,upgrades:{knight:['horse','inspire'],wizard:['sturdy','auto-raise']}}}),cfg=h.boards[0].config,core=h.w.ZargotaToyBattleCore;
  const s=core.create(role,1,false,1.6,'interception',{stageId:'outskirts',carry:cfg.carry,upgrades:cfg.upgrades,finale:true,finaleTotals:cfg.finaleTotals});
  const k=s.entities.find(e=>e.id==='knight');assert.equal(k.mount.status,'dismounted');assert.equal(k.movesLeft,1);assert.equal(s.combatHope,1);assert.equal(s.entities.filter(e=>e.team==='civilian'&&e.status==='escaped').length,2);
  const result=core.act(s,{type:'last-charge',actorId:'knight',targetId:'wizard'});assert.equal(result.error,null);assert.equal(result.state.combatHope,0);assert.equal(result.state.finaleComplete,true);assert.deepEqual({...result.state.outcome.campaignTotals},{...cfg.finaleTotals});
  cfg.onComplete({saved:0,lost:0,state:result.state,outcome:result.state.outcome});assert.equal(h.results[0].saved,2);assert.equal(h.results[0].lost,3);assert.equal(h.results[0].souls,3);assert.equal(h.results[0].originalTotal,5);
 }
 {
  const carry={survivorIds:['villager','mother'],residents:[{id:'villager',kind:'villager',hp:1,maxHp:1,status:'escaped'},{id:'mother',kind:'mother',hp:1,maxHp:1,status:'retreated'}],spirits:[],knightHp:1,wizardHp:5,combatHope:1,lost:1,souls:4,escaped:1,remaining:1,previousEscaped:3,previousStranded:2,originalTotal:8};
  const h=harness({config:{startIndex:4,carry}}),cfg=h.boards[0].config;
  assert.equal(cfg.finaleTotals.saved,4);assert.equal(cfg.finaleTotals.stranded,3);
  const core=h.w.ZargotaToyBattleCore,state=core.create('wizard',1,false,1.6,'interception',{stageId:'outskirts',finale:true,finaleTotals:cfg.finaleTotals,carry});
  const previous=core.finaleEscape(state,'villager');assert.equal(previous.error,null);assert.equal(previous.state.campaignTotals.saved,4,'previously escaped resident is not counted again');
  const escaped=core.finaleEscape(previous.state,'mother');assert.equal(escaped.error,null);assert.equal(escaped.state.campaignTotals.saved,5);assert.equal(escaped.state.campaignTotals.stranded,2);assert.equal(state.campaignTotals.saved,4,'core transition does not mutate the initial totals');
  const repeated=core.finaleEscape(escaped.state,'mother');assert.equal(repeated.state.campaignTotals.saved,5);assert.equal(repeated.events.length,0);
  cfg.onComplete({saved:1,lost:0,campaignTotals:repeated.state.campaignTotals,outcome:{reason:'last-charge',remaining:0,campaignTotals:cfg.finaleTotals}});
  const result=h.results[0];assert.equal(result.saved,5,'top-level totals include the actual final escape without adding the three banked rescues again');assert.equal(result.stranded,2,'only the resident present in the fifth scene leaves the stranded count');assert.equal(result.lost,1);assert.equal(result.souls,4);assert.equal(result.saved+result.stranded+result.lost,8);
 }
 for(const role of ['wizard','knight']){
  const storageData=new Map(),storage={getItem:k=>storageData.get(k)||null,setItem:(k,v)=>storageData.set(k,v),removeItem:k=>storageData.delete(k)};
  const layouts={meadow:{objects:[]}};
  const h=harness({storage,config:{role,startIndex:2,layouts,upgrades:{wizard:['burn'],knight:['horse']}}});
  const old=h.boards[0];old.config.onDefeat();old.config.onDefeat();
  assert.equal(h.results.length,0);assert.equal(h.boards.length,1);assert.equal(h.timers.size,1);
  const curtain=h.document.body.all().find(el=>el.className==='zg-toy-defeat');assert(curtain);assert.equal(curtain.children[0].textContent,'Спробуймо ще раз');assert.equal(curtain.children[1].textContent,'Гра почнеться знову');
  const timer=[...h.timers.values()][0];assert(timer.ms>=3500);h.timers.clear();timer.fn();
  const fresh=h.boards.at(-1);assert.equal(h.boards.length,2);assert.equal(fresh.config.stageId,'meadow');assert.equal(fresh.config.role,role);assert.equal(fresh.config.layout,layouts.meadow);
  assert.equal(fresh.config.carry,null);assert.equal(fresh.config.upgrades.wizard.length,0);assert.equal(fresh.config.upgrades.knight.length,0);assert.equal(old.stops,1);
  old.config.onDefeat();assert.equal(h.timers.size,0,'stale defeat cannot restart the new run');
  h.stop();
 }
 // The defeat caption must cover the still-mounted board during the restart delay.
 {
  const layer=(file,selector)=>Number(fs.readFileSync(file,'utf8').match(new RegExp('\\.'+selector+'\\{[^}]*z-index:(\\d+)'))?.[1]);
  assert(layer('story-toy-campaign.css','zg-toy-defeat')>layer('story-toy-stage.css','zg-toy-stage'),'defeat interlude must appear above the board');
  const h=harness({config:{lang:'ru'}});h.boards[0].config.onDefeat();
  const curtain=h.document.body.all().find(el=>el.className==='zg-toy-defeat');
  assert.equal(curtain.children[0].textContent,'Попробуем ещё раз');assert.equal(curtain.children[1].textContent,'Игра начнётся заново');h.stop();
 }
 {
  const h=harness();h.boards[0].config.onDefeat();assert.equal(h.timers.size,1);h.stop();assert.equal(h.timers.size,0);assert.equal(h.boards.length,1);
 }
 console.log('PASS toy campaign: four battles + staged finale, both roles, three approved upgrade pairs, persistent losses/hope, duplicate/stale/synchronous callbacks and cancel cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1;});
