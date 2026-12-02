const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};for(const f of ['story-toy-layout-presets.js','story-toy-layouts.js','story-toy-battle-core.js'])vm.runInNewContext(fs.readFileSync(f,'utf8'),ctx);
const core=ctx.ZargotaToyBattleCore, stages=['meadow','approach','village','outskirts'];
const carry={stageId:'meadow',survivorIds:['villager'],residents:[{id:'villager',hp:1,maxHp:1}],spirits:[{id:'old-spirit',hp:1,maxHp:2}],knightHp:4,knightMaxHp:5,wizardHp:5,wizardMaxHp:5,combatHope:1.5};
test('campaign guarantees 1/2/2/3 spirits, adding living inherited units without healing or duplicate ids',()=>{
 for(const role of ['wizard','knight'])for(const [i,stageId] of stages.entries())for(const custom of [false,true]){
  const prior=i?carry:null,layout=custom?ctx.ZargotaToyLayouts.defaults(stageId):undefined;
  const s=core.create(role,1,false,1.6,'interception',{stageId,carry:prior,layout,guaranteedArmy:true});
  const spirits=s.entities.filter(e=>e.kind==='minion');assert.equal(spirits.length,[1,2,2,3][i]+(i?1:0));
  assert.equal(new Set(s.entities.map(e=>e.id)).size,s.entities.length);
  if(i)assert.equal(spirits.find(e=>e.id==='old-spirit').hp,1);
  for(const e of spirits.filter(e=>e.id.includes('reinforcement')))assert(!e.spawnOverflow,'new units find free ground');
 }
});
test('empty carry still supplies the stage base, upgrades apply, and saved carry is never mutated',()=>{
 const prior={...carry,spirits:[]},before=JSON.stringify(prior);
 const s=core.create('wizard',1,false,1.6,'interception',{stageId:'outskirts',carry:prior,guaranteedArmy:true,upgrades:{wizard:['sturdy'],knight:[]}});
 assert.equal(s.entities.filter(e=>e.kind==='minion').length,3);assert(s.entities.filter(e=>e.kind==='minion').every(e=>e.hp===3));assert.equal(JSON.stringify(prior),before);
});
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('board forwards the guaranteed army setting and hope uses whole cells and a brighter last reserve',async()=>{
 let initial;const h=harness(true,'knight','ru',s=>{initial=s;s.combatHope=2;s.skipOpening=true;},false,'interception',false,false,null,{stageId:'approach',guaranteedArmy:true});
 await settle();assert.equal(initial.entities.filter(e=>e.kind==='minion').length,2);
 const meter=h.byClass('zg-toy-stage-hope'),cells=h.byClass('zg-toy-stage-embers').children;
 assert.equal(h.byClass('zg-toy-stage-hope-count').textContent,'2/7');assert.equal(cells.filter(e=>e.classList.contains('is-half')).length,0);assert.equal(meter.dataset.lastHope,'false');h.stop();await settle();
 const last=harness(true,'knight','ru',s=>{s.combatHope=1;});await settle();assert.equal(last.byClass('zg-toy-stage-hope').dataset.lastHope,'true');assert.equal(last.byClass('zg-toy-stage-embers').style.getPropertyValue('--hope-glow'),'16px');last.stop();await settle();
});
