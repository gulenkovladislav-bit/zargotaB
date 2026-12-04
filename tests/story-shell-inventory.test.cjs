const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const w={ZargotaMinigames:{register(){}}};vm.runInNewContext(fs.readFileSync('story-shell-crack.js','utf8'),{window:w});vm.runInNewContext(fs.readFileSync('story-items.js','utf8'),{window:w});
const game=w.ZargotaShellCrack,items=w.ZargotaStoryItems;
assert.equal(game.progress(0,false),0);assert.equal(game.progress(2,false),1);assert.equal(game.progress(2,true),3);assert.equal(game.progress(3,true),3);
for(let i=0,last=null;i<1000;i++){const p=game.aimPoint(last);assert(Math.hypot((p.x-.5)/.39,(p.y-.55)/.22)<.8);assert(game.accurateHit({x:p.x*400,y:p.y*400},p,400));assert(!game.accurateHit({x:0,y:0},p,400));last=p;}
assert.equal(game.outcome({spoiledChance:20},.19),'spoiled');assert.equal(game.outcome({spoiledChance:20},.21),'success');
const {patch}=require('../scripts/esteros-shell-inventory.cjs'),ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
patch(ep);const once=JSON.stringify(ep);patch(ep);assert.equal(JSON.stringify(ep),once);
const character={inventoryItems:[]},spots=ep.minigames.shellCrack.encounters;
for(const spot of spots){const item=items.list(ep).find(i=>i.itemId===spot.inventoryItemId);assert(item&&!items.canEquip(item));assert(items.award(character,item,1,false).received);assert(!items.award(character,item,1,false).received);}
assert.equal(character.inventoryItems.length,2);assert(items.spend(character,spots[0].inventoryItemId,1));assert(!items.spend(character,spots[0].inventoryItemId,1));assert(items.canSpend(character,spots[1].inventoryItemId,1));
console.log('PASS: target positions, forgiving hit radius, miss rollback, spoiled roll, idempotent episode patch, unique collection and single consumption');
// Exercise the actual player pickup/open callbacks, with presentation replaced by spies.
const source=fs.readFileSync('story-player.js','utf8');
const callbacks={};let rolls=0,ends=0,started=[];
const ctx={w:{ZargotaStoryItems:items,ZargotaShellCrack:{outcome(){rolls++;return 'success';},open(cfg,sound,next){callbacks.finish=next;callbacks.config=cfg;return ()=>{};}},ZargotaStoryActors:{close(){}}},data:ep,state:{flags:{},character:{inventoryItems:[]}},root:{classList:{contains(){return true;},remove(){}},querySelector(){return {hidden:false,classList:{add(){}}};}},current:null,sequenceBusy:false,introRunning:false,cardGameStop:null,sceneFadeStop:null,conversationEntryId:'',questActionStop:null,frame:0,sound:false,cancelAnimationFrame(){},settleWalk(){},t:r=>r,hint(){},presentItemReward(reward,action,next){callbacks.pickup=next;return ()=>{};},endDialogue(){ends++;ctx.current=null;ctx.conversationEntryId='';},startDialogue(id){started.push(id);ctx.current={id};}};
vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('  function shellEncounter('),source.indexOf('  function openTravelMap(')),ctx);
const first=spots[0];ctx.collectShell(first,first.startNodeId);assert(items.canSpend(ctx.state.character,first.inventoryItemId,1));assert(ctx.sequenceBusy);callbacks.pickup();assert(!ctx.sequenceBusy);assert(ends);
ctx.collectShell(first,first.startNodeId);assert.equal(ctx.state.character.inventoryItems.length,1);
assert(ctx.openShell(first.inventoryItemId));assert.equal(rolls,1);callbacks.finish('aborted');assert(items.canSpend(ctx.state.character,first.inventoryItemId,1));assert(!ctx.sequenceBusy);
assert(ctx.openShell(first.inventoryItemId));assert.equal(rolls,1);callbacks.finish('success');assert(!items.canSpend(ctx.state.character,first.inventoryItemId,1));assert.equal(started.at(-1),first.successNodeId);ctx.current=null;assert(!ctx.openShell(first.inventoryItemId));
const second=spots[1];ctx.w.ZargotaShellCrack.outcome=()=>{rolls++;return 'spoiled';};ctx.collectShell(second,second.startNodeId);callbacks.pickup();assert(ctx.openShell(second.inventoryItemId));callbacks.finish('spoiled');assert.equal(started.at(-1),second.spoiledNodeId);assert(!items.canSpend(ctx.state.character,second.inventoryItemId,1));assert(ctx.state.flags[second.successFlag+'-spoiled']);
console.log('PASS: actual player pickup, duplicate guard, inventory abort/resume, stable outcome, success/spoiled routing and consumption');
