const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

const scripts=['story-toy-resident-reactions.js'];
function secondaryBoard({kind='archer',stageId='approach',lang='ru',reduced=false,practice=false,followup=false,heroTarget=false}={}){
  const id=kind+'-north',maxHp=kind==='archer'?2:3;
  const h=harness(reduced,'wizard',lang,state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    state.props=[];state.houses=[];
    state.entities=state.entities.filter(e=>['knight','wizard','mother',id,...(followup?['minion','villager']:[])].includes(e.id));
    if(!state.entities.some(e=>e.id===id))state.entities.push({id,kind,team:'knight',hp:maxHp,maxHp,damage:kind==='archer'?1:2,status:'active',guard:false,sheltered:false,movesLeft:1,actionsLeft:1});
    const set=(entityId,props)=>Object.assign(state.entities.find(e=>e.id===entityId),props);
    set('wizard',{x:60,y:50});set('knight',{x:20,y:20,guard:false});
    set(id,{x:50,y:50});set('mother',{x:20,y:80});
    if(heroTarget){set('knight',{x:50,y:50});set(id,{x:20,y:20});}
    if(followup){set('minion',{x:44,y:50});set('villager',{x:44,y:60});}
  },practice,'interception',false,false,null,{stageId,testScripts:scripts});
  return {h,id};
}
function minionBoard({reduced=false,practice=false}={}){
  return harness(reduced,'wizard','uk',state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    state.props=[];state.houses=[];
    state.entities=state.entities.filter(e=>['knight','wizard','mother','minion'].includes(e.id));
    const set=(id,props)=>Object.assign(state.entities.find(e=>e.id===id),props);
    set('knight',{x:40,y:50,guard:false});set('minion',{x:45,y:50});
    set('wizard',{x:80,y:70});set('mother',{x:20,y:80});
  },practice,'interception',false,false,null,{stageId:'approach',testScripts:scripts});
}
async function until(h,predicate,message){
  await settle();
  for(let i=0;i<80&&!predicate();i++)await h.advance(50);
  assert(predicate(),message);
}
async function castAt(h,id){h.action('cast').click();h.token(id).click();await settle();}
async function close(h){
  h.stop();await settle();await h.advance(5000);
  assert.equal(h.host.children.length,0);assert.equal(h.timers.size,0);assert.equal(h.frames.size,0);assert.equal(h.listeners.size,0);
}

test('real wounds give surviving archers and spearmen a readable localized reaction on every stage',async()=>{
  const localized={};
  for(const [stageId,kind,lang] of [['meadow','archer','uk'],['approach','archer','ru'],['village','spearman','uk'],['outskirts','spearman','ru']]){
    const {h,id}=secondaryBoard({stageId,kind,lang,reduced:stageId==='meadow'});
    await castAt(h,id);await until(h,()=>h.byClass('is-battle-cry'),stageId+' wound reaches the presentation');
    const bubble=h.byClass('is-battle-cry'),entity=h.state.entities.find(e=>e.id===id);
    assert.equal(entity.hp,entity.maxHp-1);assert.equal(entity.status,'active');
    assert.equal(bubble.dataset.kind,'wounded');assert.equal(bubble.dataset.speaker,id);
    assert.equal(bubble.getAttribute('role'),'status');assert(bubble.textContent.trim());
    (localized[kind]||={})[lang]=bubble.textContent;
    assert.equal(bubble.style.left,'50%');assert.equal(bubble.style.top,'50%');
    assert(Number.parseFloat(bubble.style.getPropertyValue('--zg-cry-gap'))>=50,'caption clears the portrait and hearts');
    assert.equal(h.host.querySelectorAll('.is-battle-cry').length,1);
    await close(h);
  }
  for(const kind of ['archer','spearman'])assert.notEqual(localized[kind].ru,localized[kind].uk,kind+' uses the selected locale');
});

test('reduced motion keeps a reaction readable and expires it without an animation frame loop',async()=>{
  const {h,id}=secondaryBoard({reduced:true});await castAt(h,id);
  const bubble=h.byClass('is-battle-cry');assert(bubble,'microtask completion must not remove the text');
  assert.equal(h.frames.size,0);
  await h.advance(2700);assert.equal(bubble.isConnected,true,'motion preference must not shorten reading time');
  await h.advance(150);assert.equal(bubble.isConnected,false);assert.equal(h.byClass('is-battle-cry'),null);
  assert.equal(h.timers.size,0);await close(h);
});

test('a spirit reacts to its actual strike and its caption follows the subsequent walking tween',async()=>{
  const h=minionBoard();await settle();h.token('minion').click();h.action('strike').click();h.token('knight').click();
  await until(h,()=>h.byClass('is-battle-cry'),'the spirit strike has an above-token reaction');
  const bubble=h.byClass('is-battle-cry');assert.equal(bubble.dataset.kind,'engage');assert.equal(bubble.dataset.speaker,'minion');
  assert.equal(h.state.entities.find(e=>e.id==='knight').hp,5,'the dialogue follows a real successful strike');
  await until(h,()=>!h.action('move').disabled,'the same spirit can use its remaining move');
  h.action('move').click();h.byClass('zg-toy-stage-field').dispatch('click',{clientX:720,clientY:650});
  await h.advance(250);
  const token=h.token('minion');assert.equal(token.dataset.moving,'true');
  assert.notEqual(token.style.top,'50%','sample is in the middle of movement');
  assert.equal(bubble.style.left,token.style.left);assert.equal(bubble.style.top,token.style.top);
  assert.equal(h.host.querySelectorAll('.is-battle-cry').length,1,'a new action does not pile up captions');
  const cueCount=h.sounds.length;await close(h);assert.equal(bubble.isConnected,false);
  assert.equal(h.sounds.length,cueCount,'closing during movement cannot trigger a delayed voice or step');
});

test('practice preview and damage to a main hero do not produce secondary voice captions',async()=>{
  const practice=minionBoard({practice:true,reduced:true});await settle();
  practice.token('minion').click();practice.action('strike').click();practice.token('knight').click();await settle();
  assert.equal(practice.state.entities.find(e=>e.id==='knight').hp,6);
  assert.equal(practice.byClass('is-battle-cry'),null);await close(practice);
  const {h}=secondaryBoard({reduced:true,heroTarget:true});
  await castAt(h,'knight');
  assert.equal(h.state.entities.find(e=>e.id==='knight').hp,5);
  assert.equal(h.byClass('is-battle-cry'),null,'heroes continue using the story dialogue system');await close(h);
});

test('a nearby death replaces an ordinary reaction once and owns a fresh independent lifetime',async()=>{
  const {h,id}=secondaryBoard({reduced:true,followup:true});await castAt(h,id);
  const first=h.byClass('is-battle-cry');assert(first);assert.equal(first.dataset.kind,'wounded');
  await h.advance(900);
  h.token('minion').click();h.action('strike').click();h.token('villager').click();await settle();
  const grief=h.byClass('is-battle-cry');assert(grief);assert.notEqual(grief,first);assert.equal(first.isConnected,false);
  assert.equal(grief.dataset.kind,'grief');assert.equal(grief.dataset.speaker,id);
  assert.equal(h.state.entities.find(e=>e.id==='villager').status,'fallen');
  assert.equal(h.host.querySelectorAll('.is-battle-cry').length,1);
  await h.advance(2000);assert.equal(grief.isConnected,true,'the replaced caption timer cannot erase the newer grief');
  await h.advance(850);assert.equal(grief.isConnected,false);await close(h);
});

test('a wounded secondary figure stops speaking when killed before its caption expires',async()=>{
  const {h,id}=secondaryBoard({reduced:true,followup:true});await castAt(h,id);
  const bubble=h.byClass('is-battle-cry');assert(bubble);assert.equal(bubble.dataset.speaker,id);
  h.token('minion').click();h.action('strike').click();h.token(id).click();await settle();
  assert.equal(h.state.entities.find(e=>e.id===id).status,'fallen');assert.equal(bubble.isConnected,false);
  const next=h.byClass('is-battle-cry');assert(!next||next.dataset.speaker!==id,'the dead defender cannot remain the speaker');
  assert(h.host.querySelectorAll('.is-battle-cry').length<=1);await close(h);
});
