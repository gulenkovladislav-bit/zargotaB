const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,'),ctx);
const core=ctx.ZargotaToyBattleCore,get=core.findTarget;
function room(upgrades={knight:[],wizard:[]}){
 const s=core.create('wizard',42,false,1.6,'interception',{stageId:'approach',upgrades});
 delete s.meadow.openingPending;s.props=[];s.entities=s.entities.filter(e=>['knight','wizard','villager'].includes(e.id));
 Object.assign(get(s,'knight'),{x:75,y:80});Object.assign(get(s,'wizard'),{x:55,y:28});
 Object.assign(get(s,'villager'),{x:35,y:28,bodyRadius:1});return s;
}
test('resident seeks nearby cover without reading the wizard fire upgrade',()=>{
 const s=room();const choice=core.tacticalAction(s,'knight');
 assert.equal(choice.type,'enter');assert.equal(choice.actorId,'villager');assert.equal(choice.targetId,'house-0');
 s.role='knight';const entered=core.act(s,choice);assert.equal(entered.error,null);assert.equal(get(entered.state,'villager').houseId,'house-0');
 const trap=room({knight:[],wizard:['burn']});assert.equal(core.tacticalAction(trap,'knight')?.type,'enter');
});
test('resident seeks cover before a wizard can move and cast, then stays sheltered while threatened',()=>{
 const s=room();Object.assign(get(s,'wizard'),{x:70,y:28});
 assert(core.distance(get(s,'wizard'),get(s,'villager'),s.fieldAspect)>core.rules.castRange);
 const choice=core.tacticalAction(s,'knight');assert.equal(choice.type,'enter');
 s.role='knight';let sheltered=core.act(s,choice).state;
 const resident=get(sheltered,'villager');resident.actionsLeft=1;resident.movesLeft=1;
 Object.assign(get(sheltered,'wizard'),{x:55,y:28});
 assert.notEqual(core.tacticalAction(sheltered,'knight')?.type,'leave');
 sheltered.turn+=2;get(sheltered,'wizard').status='fallen';get(sheltered,'wizard').hp=0;
 const departure=core.tacticalAction(sheltered,'knight');assert.equal(departure.type,'leave');
});
test('without a reachable house a threatened resident shelters once, then resumes retreat',()=>{
 const s=room();s.houses=[];Object.assign(get(s,'knight'),{movesLeft:0,actionsLeft:0,guardUsedThisTurn:true});
 const choice=core.tacticalAction(s,'knight');assert.equal(choice.type,'hide');assert.equal(choice.actorId,'villager');
 s.role='knight';const result=core.act(s,choice);assert.equal(result.error,null);
 const next=result.state,resident=get(next,'villager');resident.actionsLeft=1;resident.sheltered=false;
 assert.equal(core.actionAvailable(next,resident,'hide'),false,'one shelter use per battle');
 assert.equal(core.tacticalAction(next,'knight').type,'move');
});
test('immediate safe escape wins over hiding even when an enemy is close',()=>{
 const s=room();s.houses=[];Object.assign(get(s,'villager'),{x:17});Object.assign(get(s,'wizard'),{x:32});
 const choice=core.tacticalAction(s,'knight');assert.equal(choice.type,'move');assert.equal(choice.actorId,'villager');
 assert(choice.x<=core.exitAt(s));
});
test('wizard targets a reachable unguarded resident rather than wasting a spell on the selected protected resident',()=>{
 const s=room();Object.assign(get(s,'knight'),{x:42,y:28,guard:true,guardTargetId:'villager'});Object.assign(get(s,'villager'),{x:44,y:28});
 s.entities.push({...get(s,'villager'),id:'other',x:48,y:60});
 const action=core.tacticalAction(s,'wizard');assert.equal(action.type,'cast');assert.equal(action.targetId,'other');
 const result=core.act(s,action);assert.equal(result.error,null);assert.equal(get(result.state,'other').status,'fallen');assert.equal(get(result.state,'knight').guard,true);
});
test('pursuit extends existing and newly summoned spirit steps, not hero speed or interception radius',()=>{
 const s=core.create('wizard',42,true,1.6,'interception',{stageId:'approach',upgrades:{knight:[],wizard:['pursuit']}});
 assert.equal(core.moveRange(s,get(s,'minion')),38);assert.equal(core.moveRange(s,get(s,'wizard')),24);assert.equal(core.rules.interceptRadius,11);
 const result=core.act(s,{type:'summon',actorId:'wizard',x:82,y:65});assert.equal(result.error,null);
 assert.equal(core.moveRange(result.state,get(result.state,'summoned-1')),38);
 const legacy=room({knight:[],wizard:['reinforce']});assert.equal(legacy.upgrades.wizard[0],'pursuit');assert.equal(get(legacy,'wizard').maxHp,5);
});
test('campaign offers the three approved upgrade pairs and keeps legacy ownership without offering it again',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../story-toy-campaign.js'),'utf8'),context);
 const c=context.window.ZargotaToyCampaign;
 assert.deepEqual(Array.from(c.choices('wizard',[],0)),['sturdy','doublecast']);
 assert.deepEqual(Array.from(c.choices('wizard',['burn'],1)),['auto-raise']);
 assert.deepEqual(Array.from(c.choices('wizard',['burn','reinforce'],1)),['auto-raise']);
 assert.deepEqual(Array.from(c.choices('knight',['dash'],1)),['inspire','sweep']);
 assert.deepEqual(Array.from(c.choices('knight',[],2)),['bombard','renewal']);assert.deepEqual(Array.from(c.choices('wizard',[],2)),['wide-magic','life-drain']);
 assert(c.upgrades.pursuit.description.every(text=>text.includes('8')));
});
