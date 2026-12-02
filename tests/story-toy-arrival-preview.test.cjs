const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

function harness(config={}){
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.dataset={};this.attributes={};this.textContent='';}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
  appendChild(node){this.children.push(node);node.parent=this;return node;}
  append(...nodes){nodes.forEach(node=>this.appendChild(node));}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);}
  setAttribute(key,value){this.attributes[key]=value;}focus(){}
  get firstElementChild(){return this.children[0];}
  all(){return [this,...this.children.flatMap(node=>node.all())];}
 }
 const document={createElement:tag=>new Element(tag),body:new Element('body')},boards=[];
 const timers=new Map();let timerId=0;const w={sessionStorage:config.testStorage,ZargotaToyStage:{openBoard(cfg){boards.push(cfg);return()=>{};}}},ctx=vm.createContext({window:w,document,setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)});
 for(const file of ['story-toy-battle-core.js','story-toy-layout-presets.js','story-toy-layouts.js','story-toy-campaign.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const stop=w.ZargotaToyCampaign.open({parent:document.body,role:'wizard',lang:'ru',reducedMotion:true,project:{nodes:[]},guaranteedArmy:false,...config});
 function finish(spiritCount,souls,unraised=0){
  const cfg=boards.at(-1),state=w.ZargotaToyBattleCore.create(cfg.role,1,false,1.6,'interception',{stageId:cfg.stageId,upgrades:cfg.upgrades,carry:cfg.carry});
  const sample=state.entities.find(e=>e.kind==='minion')||{kind:'minion',team:'wizard',x:75,y:50,hp:2,maxHp:2,status:'active'};
  state.entities=state.entities.filter(e=>e.kind!=='minion');
  for(let i=0;i<spiritCount;i++)state.entities.push({...sample,id:'spirit-'+i,status:'active',hp:1});
  state.entities.push({...sample,id:'fallen-spirit',status:'fallen',hp:0});
  for(const e of state.entities.filter(e=>e.team==='civilian'))e.status='escaped';
  for(const e of state.entities.filter(e=>e.team==='civilian').slice(0,unraised)){e.status='fallen';e.hp=0;}
  state.rescued=state.entities.filter(e=>e.team==='civilian'&&e.status==='escaped').length;
  if(souls!=null)state.souls=souls;
  cfg.onComplete({saved:state.rescued,lost:0,state,outcome:{reason:'escaped',remaining:0}});
 }
 const byClass=cls=>document.body.all().find(node=>node.className===cls);
 return {w,boards,stop,finish,byClass,timers,runTimers(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}},choose:()=>document.body.all().find(node=>node.dataset.upgrade)?.onclick(),next:()=>byClass('zg-toy-upgrade-continue'),cards:()=>document.body.all().filter(node=>node.dataset.upgrade),all:()=>document.body.all()};
}
async function flush(){for(let i=0;i<6;i++)await Promise.resolve();}
function counts(h){return Object.fromEntries(h.all().filter(node=>node.className==='zg-toy-arrival-edge').map(node=>[node.dataset.side,Number(node.dataset.count)]));}

test('upgrade breaks preview the same surviving spirit count and arrival sides as the next board',async()=>{
 for(const role of ['wizard','knight']){
  const h=harness({role});
  for(const [i,total,stage,sides] of [[0,5,'approach',{bottom:3,right:2}],[1,3,'village',{bottom:1,right:1,top:1}],[2,5,'outskirts',{bottom:2,right:1,top:1,left:1}]]){
   h.finish(total);await flush();h.choose();const preview=h.byClass('zg-toy-arrival-preview');
   assert.equal(preview.dataset.stage,stage);assert.equal(preview.dataset.count,String(total));assert.deepEqual(counts(h),sides);
   assert.match(h.byClass('zg-toy-arrival-map').style.backgroundImage,new RegExp(stage+'\\.png'));
   if(i<3){assert.equal(h.cards().length,2);assert.notEqual(h.cards()[0].dataset.upgrade,h.cards()[1].dataset.upgrade);const first=h.cards()[0],second=h.cards()[1];first.onclick();second.onclick();h.next().onclick();}
   else{assert.equal(h.cards().length,0,'third upgrade pair is deliberately deferred');const next=h.byClass('zg-toy-upgrade-continue');next.onclick();next.onclick();}
   assert.equal(h.boards.length,i+2,'one choice starts exactly one next board');
   assert.equal(h.boards.at(-1).stageId,stage);assert.equal(h.boards.at(-1).flankArrivals,true);
   assert.equal(h.boards.at(-1).carry.spirits.length,total);assert(h.boards.at(-1).carry.spirits.every(e=>e.hp===1));
   assert.equal(h.byClass('zg-toy-arrival-preview'),undefined);
  }
  h.stop();
 }
});

test('played campaign carries only survivors even when an old layout disables inheritance',async()=>{
 const layout={version:1,inheritSpirits:false,objects:[{id:'knight',kind:'knight',x:25,y:50},{id:'wizard',kind:'wizard',x:85,y:50},{id:'local',kind:'villager',x:40,y:60},{id:'local-spirit-a',kind:'minion',x:72,y:28},{id:'local-spirit-b',kind:'minion',x:73,y:75}]};
 const h=harness({layouts:{approach:layout}});h.finish(1,5);await flush();h.choose();
 assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'1');assert.deepEqual(counts(h),{bottom:1,right:0});
 assert.equal(h.byClass('zg-toy-arrival-status').textContent,'Духи: 1');
 h.next().onclick();const cfg=h.boards.at(-1);
 const state=h.w.ZargotaToyBattleCore.create('wizard',1,false,1.6,'interception',{stageId:'approach',layout:cfg.layout,carry:cfg.carry,flankArrivals:cfg.flankArrivals});
 assert.deepEqual(Array.from(state.entities.filter(e=>e.kind==='minion'),e=>e.id),['spirit-0']);
 assert.equal(state.souls,5,'casualty total does not supply spirits');
 assert.equal(layout.inheritSpirits,false,'runtime does not overwrite saved editor settings');h.stop();
});

test('standalone stage still uses its authored spirits',()=>{
 const layout={version:1,inheritSpirits:false,objects:[{id:'knight',kind:'knight',x:25,y:50},{id:'wizard',kind:'wizard',x:85,y:50},{id:'local',kind:'villager',x:40,y:60},{id:'local-spirit',kind:'minion',x:72,y:28}]};
 const h=harness({startIndex:1,layouts:{approach:layout}}),cfg=h.boards[0];
 const state=h.w.ZargotaToyBattleCore.create('wizard',1,false,1.6,'interception',{stageId:cfg.stageId,layout:cfg.layout});
 assert.deepEqual(Array.from(state.entities.filter(e=>e.kind==='minion'),e=>e.id),['local-spirit']);h.stop();
});

test('zero survivors and Ukrainian labels never invent an arriving spirit',async()=>{
 const h=harness({lang:'uk'});h.finish(0);await flush();h.choose();
 assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'0');assert.deepEqual(counts(h),{});
 assert.equal(h.byClass('zg-toy-arrival-status').textContent,'Духи: 0');
 assert.equal(h.byClass('zg-toy-arrival-detail'),undefined);
 assert(h.all().some(node=>node.textContent==='II · Підступи'));assert.equal(h.cards().length,2);
 h.stop();assert.equal(h.byClass('zg-toy-arrival-preview'),undefined);
});

test('practice and an explicit arrival opt-out preserve authored positions without misleading edge markers',async()=>{
 for(const config of [{practice:true},{flankArrivals:false}]){
  const h=harness(config);assert.equal(h.boards[0].flankArrivals,false);h.finish(2);await flush();h.choose();
  assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'2');assert.deepEqual(counts(h),{});
  assert.equal(h.byClass('zg-toy-arrival-detail'),undefined);
  h.next().onclick();assert.equal(h.boards.at(-1).flankArrivals,false);h.stop();
 }
});

test('souls remain a cumulative loss count, with the current battle gain separate from the surviving army',async()=>{
 for(const lang of ['ru','uk']){
  const h=harness({lang});h.finish(2,7);await flush();h.choose();
  assert.equal(h.byClass('zg-toy-arrival-preview').dataset.souls,'7');assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'2');
  assert.match(h.byClass('zg-toy-arrival-souls').textContent,/Загублено душ: 7/);
  const icon=h.byClass('zg-toy-arrival-souls').children.find(node=>node.tag==='img');assert.match(icon.src,/toy-stage-v3\/skill-summon\.png$/);assert.equal(icon.attributes['aria-hidden'],'true');
  h.next().onclick();h.finish(0,9);await flush();h.choose();
  assert.equal(h.byClass('zg-toy-arrival-preview').dataset.souls,'9');assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'0');
  assert.deepEqual(counts(h),{});assert.equal(h.byClass('zg-toy-arrival-allocation'),undefined);h.stop();
 }
});

test('wizard reallocates only existing spirits and the chosen upgrade launches that exact flank plan',async()=>{
 const h=harness();h.finish(3,8);await flush();h.choose();
 const adjust=(side,delta)=>h.all().find(node=>node.dataset.arrivalSide===side&&node.dataset.arrivalChange===String(delta));
 assert.equal(h.byClass('zg-toy-arrival-preview').dataset.manual,'true');assert.deepEqual(counts(h),{bottom:2,right:1});
 adjust('right',1).onclick();assert.deepEqual(counts(h),{bottom:2,right:1},'cannot create another spirit when none is unassigned');
 adjust('bottom',-1).onclick();assert.equal(h.byClass('zg-toy-arrival-preview').dataset.unassigned,'1');assert(h.next().disabled);
 h.next().onclick();assert.equal(h.boards.length,1,'cannot leave an existing spirit unassigned');
 adjust('right',1).onclick();assert.equal(h.byClass('zg-toy-arrival-preview').dataset.unassigned,'0');assert(!h.next().disabled);
 adjust('bottom',-1).onclick();adjust('right',1).onclick();assert.equal(adjust('bottom',-1),undefined);
 assert.deepEqual(counts(h),{bottom:0,right:3});assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'3');
 h.next().onclick();const cfg=h.boards.at(-1);assert.deepEqual({...cfg.arrivalPlan},{bottom:0,right:3});
 const state=h.w.ZargotaToyBattleCore.create('wizard',1,false,1.6,'interception',{stageId:cfg.stageId,layout:cfg.layout,carry:cfg.carry,flankArrivals:cfg.flankArrivals,arrivalPlan:cfg.arrivalPlan});
 assert.equal(state.entities.filter(e=>e.kind==='minion').length,3);assert(state.entities.filter(e=>e.kind==='minion').every(e=>e.hp===1));
 assert.equal(state.arrivals.length,3);assert(state.arrivals.every(arrival=>arrival.side==='right'));
 h.finish(3,10);await flush();h.choose();assert.deepEqual(counts(h),{bottom:1,right:1,top:1},'next stage starts with its new defaults rather than reusing the old plan');h.stop();
});

test('knight sees the enemy approach but cannot arrange the enemy army',async()=>{
 const h=harness({role:'knight'});h.finish(3,4);await flush();h.choose();
 assert.equal(h.byClass('zg-toy-arrival-preview').dataset.manual,'false');assert.deepEqual(counts(h),{bottom:2,right:1});
 assert.equal(h.byClass('zg-toy-arrival-allocation'),undefined);assert.equal(h.all().filter(node=>node.dataset.arrivalChange).length,0);
 assert.equal(h.cards().length,2);h.next().onclick();assert.deepEqual({...h.boards.at(-1).arrivalPlan},{bottom:2,right:1});h.stop();
});


test('allocation lives on the map, removed copy stays absent, and token removal exposes one reserve token',async()=>{
 const h=harness();h.finish(8,12);await flush();h.choose();
 const map=h.byClass('zg-toy-arrival-map');assert.notEqual(map.attributes['aria-hidden'],'true');
 assert.equal(map.all().filter(n=>n.className==='zg-toy-arrival-token').length,8);
 for(const cls of ['zg-toy-arrival-copy','zg-toy-arrival-allocation','zg-toy-arrival-hint','zg-toy-upgrade-opponent'])assert.equal(h.byClass(cls),undefined);
 const token=map.all().find(n=>n.dataset.arrivalChange==='-1');token.onclick();
 assert.equal(h.byClass('zg-toy-arrival-pool').children.length,1);
 const arrow=map.all().find(n=>n.dataset.arrivalChange==='1');arrow.onclick();
 assert.equal(h.byClass('zg-toy-arrival-pool').children.length,0);
 assert.equal(map.all().filter(n=>n.className==='zg-toy-arrival-token').length,8);h.stop();
});
module.exports={harness,flush};

test('map tokens include only successful corpse rolls alongside guaranteed survivors',async()=>{
 const h=harness();h.finish(1,7,3);await flush();h.choose();
 assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,'3');
 assert.equal(h.byClass('zg-toy-arrival-map').all().filter(n=>n.className==='zg-toy-arrival-token').length,3);
 h.next().onclick();assert.equal(h.boards.at(-1).carry.spirits.length,3);
 assert.equal(h.boards.at(-1).carry.spirits.filter(e=>e.sourceCorpseId).length,2);
 assert.equal(h.boards.at(-1).carry.spirits[0].id,'spirit-0');
 assert.equal(h.boards.at(-1).carry.souls,7);h.stop();
});


test('upgrade cards keep images bounded and omit the removed close action',async()=>{
 const h=harness();h.finish(3,5);await flush();h.choose();
 assert.equal(h.byClass('zg-toy-upgrade-close'),undefined);
 for(const card of h.cards()){const art=card.children.find(n=>n.tag==='img');assert(art);assert.equal(art.width,240);assert.equal(art.height,140);assert(art.src.endsWith('.png'));}
 const token=h.all().find(n=>n.className==='zg-toy-arrival-token');assert.equal(token.children[0].width,38);assert.equal(token.children[0].height,38);
 assert(token.children.some(n=>n.className==='zg-toy-arrival-remove'));h.stop();
});


test('intermission reveals upgrades before the map, and selection cannot double-commit',async()=>{
 for(const role of ['wizard','knight'])for(const lang of ['ru','uk']){
  const h=harness({role,lang,reducedMotion:false});h.finish(3);await flush();
  const overlay=h.byClass('zg-toy-upgrades'),map=h.byClass('zg-toy-arrival-preview'),cards=h.byClass('zg-toy-upgrade-cards');
  assert.equal(overlay.dataset.phase,'upgrade');assert.equal(map.hidden,true);assert.equal(h.next().hidden,true);
  const first=h.cards()[0],second=h.cards()[1];first.onclick();second.onclick();
  assert.equal(overlay.dataset.phase,'selecting');assert.equal(first.dataset.selection,'chosen');assert.equal(second.dataset.selection,'dismissed');
  assert.equal(h.boards.length,1);assert.equal(h.timers.size,1);assert.equal(map.hidden,true);
  h.runTimers();assert.equal(overlay.dataset.phase,'arrival');assert.equal(cards.hidden,true);assert.equal(map.hidden,false);assert.equal(h.next().hidden,false);
  const advance=h.next();advance.onclick();advance.onclick();assert.equal(h.boards.length,2);
  assert.deepEqual(Array.from(h.boards[1].upgrades[role]),[first.dataset.upgrade]);h.stop();assert.equal(h.timers.size,0);
 }
});

test('closing during selection cancels the reveal timer',async()=>{
 const h=harness({reducedMotion:false});h.finish(2);await flush();h.choose();assert.equal(h.timers.size,1);h.stop();assert.equal(h.timers.size,0);h.runTimers();assert.equal(h.boards.length,1);
});

test('reload retains selected power and a partially allocated army',async()=>{
 const data=new Map(),testStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const h=harness({testStorage});h.finish(3);await flush();h.choose();
 const selected=h.cards()[0].dataset.upgrade;
 h.all().find(n=>n.dataset.arrivalSide==='bottom'&&n.dataset.arrivalChange==='-1').onclick();h.stop();
 const r=harness({testStorage});assert.equal(r.boards.length,0);assert.equal(r.byClass('zg-toy-upgrades').dataset.phase,'arrival');
 assert.equal(r.byClass('zg-toy-arrival-preview').dataset.unassigned,'1');assert.equal(r.next().disabled,true);
 r.all().find(n=>n.dataset.arrivalSide==='right'&&n.dataset.arrivalChange==='1').onclick();r.next().onclick();
 assert.equal(r.boards.length,1);assert.deepEqual({...r.boards[0].arrivalPlan},{bottom:1,right:2});assert.deepEqual(Array.from(r.boards[0].upgrades.wizard),[selected]);r.stop();
});

test('normal campaign allocation includes guaranteed fresh army plus carry on every later stage',async()=>{
 for(const role of ['wizard','knight']){
  const h=harness({role,guaranteedArmy:true});
  for(const base of [2,2,3]){
   h.finish(2);await flush();h.choose();assert.equal(h.byClass('zg-toy-arrival-preview').dataset.count,String(base+2));
   h.next().onclick();const cfg=h.boards.at(-1);assert.equal(cfg.guaranteedArmy,true);
   const s=h.w.ZargotaToyBattleCore.create(role,1,false,1.6,'interception',cfg);
   assert.equal(s.entities.filter(e=>e.kind==='minion').length,base+2);assert.equal(s.arrivals.length,base+2);
  }
  h.stop();
 }
});
