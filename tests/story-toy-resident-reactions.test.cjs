const test = require('node:test'), assert = require('node:assert/strict');
require('../story-toy-resident-reactions.js');
require('../story-toy-battle-core.js');
const reactions = options => globalThis.ZargotaToyResidentReactions.create({stageId:'approach',lang:'ru',distance:globalThis.ZargotaToyBattleCore.distance,...options});
const person = (id,x,y,extra={}) => ({id,kind:'villager',team:'civilian',status:'active',hp:1,x,y,...extra});
const spirit = (id,x,y) => person(id,x,y,{kind:'minion',team:'wizard',hp:2});
const defender = (id,kind,x,y) => person(id,x,y,{kind,team:'knight',hp:kind==='archer'?2:3});
const state = (entities,extra={}) => ({stageId:'approach',turn:1,fieldAspect:1.6,practice:false,entities,...extra});
const fall = id => ({type:'fall',targetId:id});
const dead = entity => ({...entity,status:'fallen',hp:0});

test('nearby living witness reacts after an actual civilian fall, once only',()=>{
  const voice=reactions(), target=person('target',45,50), witness=person('witness',35,50);
  const before=state([target,witness]), after=state([dead(target),witness]);
  assert.deepEqual(voice.react(fall('target'),before,after),[{speakerId:'witness',text:'Вставай… слышишь? Вставай.',kind:'grief'}]);
  assert.deepEqual(voice.react(fall('target'),before,after),[]);
});
test('distant, sheltered, inside-house, dead and escaped people cannot witness from offstage',()=>{
  const target=person('target',50,50);
  const hidden=[person('far',90,50),person('inside',49,50,{houseId:'house'}),person('hidden',51,50,{sheltered:true}),dead(person('dead',50,51)),person('gone',51,51,{status:'escaped'})];
  assert.deepEqual(reactions().react(fall('target'),state([target,...hidden]),state([dead(target),...hidden])),[]);
});
test('practice and unrelated scenes stay silent; all four toy stages support reactions',()=>{
  const target=person('target',45,50), witness=person('witness',35,50);
  for(const config of [{practice:true},{stageId:'unrelated-scene'}]){
    const voice=reactions(config.stageId?{stageId:config.stageId}:{});
    const before=state([target,witness],config),after=state([dead(target),witness],config);
    assert.deepEqual(voice.react(fall('target'),before,after),[]);
    assert.deepEqual(voice.opening(state([witness,spirit('spirit',36,50)],config)),[]);
  }
  for(const stageId of ['meadow','approach','village','outskirts']){
    const voice=reactions({stageId});
    assert.equal(voice.react(fall('target'),state([target,witness],{stageId}),state([dead(target),witness],{stageId}))[0].speakerId,'witness');
  }
  assert.deepEqual(reactions().react(fall('target'),state([target,witness]),state([target,witness])),[]);
});
test('fear is one line per round, while a real death gets priority and fresh words',()=>{
  const voice=reactions(), target=person('target',43,50), witness=person('witness',35,50), pursuer=spirit('spirit',37,50);
  const alive=state([target,witness,pursuer]);
  assert.equal(voice.opening(alive).length,1);
  assert.deepEqual(voice.opening(alive),[]);
  assert.deepEqual(voice.react({type:'summon',targetId:'spirit'},alive,alive),[]);
  const after=state([dead(target),witness,pursuer]);
  assert.equal(voice.react(fall('target'),alive,after)[0].kind,'grief');
  const next=state([witness,pursuer],{turn:2});
  assert.deepEqual(voice.react({type:'summon',targetId:'spirit'},next,next),[{speakerId:'spirit',text:'Холодно…',kind:'threat'}]);
});
test('only a meaningful approach creates panic, never circling or receding motion',()=>{
  const voice=reactions(), witness=person('witness',40,50);
  const move=(from,to)=>voice.react({type:'move',actorId:'spirit',from},state([witness,spirit('spirit',from.x,from.y)]),state([witness,spirit('spirit',to.x,to.y)]));
  assert.deepEqual(move({x:50,y:50},{x:52,y:50}),[]);
  assert.deepEqual(move({x:50,y:50},{x:49,y:50}),[]);
  assert.equal(move({x:60,y:50},{x:47,y:50})[0].speakerId,'witness');
});
test('child-directed speech is reserved for mother figurines and localized in Ukrainian',()=>{
  const voice=reactions({lang:'uk'}), mother=person('mother',40,50,{kind:'mother'}), pursuer=spirit('spirit',42,50);
  assert.equal(voice.opening(state([mother,pursuer]))[0].text,'Тихіше, рідний… я тебе тримаю.');
  const generic=reactions({lang:'uk'}).opening(state([person('other',40,50),pursuer]));
  assert.equal(generic[0].text,'Не вбивайте… будь ласка.');
});
test('destroyed occupied cover gets a line only from a surviving exposed occupant',()=>{
  const voice=reactions(), occupant=person('resident',40,50), before=state([{...occupant,houseId:'house'}]);
  assert.equal(voice.react({type:'house-destroyed',residentId:'resident'},before,state([occupant]))[0].text,'Здесь тоже нельзя… куда нам?');
  assert.deepEqual(reactions().react({type:'house-destroyed',residentId:'resident',burned:true},before,state([dead(occupant)])),[]);
});

test('opening chooses the closest visible human, including a defender, without speaking for heroes',()=>{
  const archer=defender('archer','archer',45,50), resident=person('resident',30,50), pursuer=spirit('spirit',50,50);
  assert.deepEqual(reactions().opening(state([archer,resident,pursuer])),[{speakerId:'archer',text:'Не подпускайте их.',kind:'threat'}]);
  archer.sheltered=true;
  assert.equal(reactions().opening(state([archer,resident,pursuer]))[0].speakerId,'resident');
  const heroes=[person('knight',45,50,{kind:'knight',team:'knight',hp:5}),person('wizard',50,50,{kind:'wizard',team:'wizard',hp:5})];
  assert.deepEqual(reactions().opening(state(heroes)),[]);
  for(const hero of heroes){
    const next={...hero,hp:4};
    assert.deepEqual(reactions().react({type:'hit',targetId:hero.id},state([hero]),state([next])),[]);
    assert.deepEqual(reactions().react({type:'select',actorId:hero.id},state(heroes),state(heroes)),[]);
  }
});

test('each new secondary kind reacts to real wounds, never to misses or hidden and dead states',()=>{
  for(const kind of ['archer','spearman','minion']){
    const target=kind==='minion'?spirit(kind,40,50):defender(kind,kind,40,50), injured={...target,hp:1};
    const event={type:'hit',targetId:kind};
    const reaction=reactions({lang:'uk'}).react(event,state([target]),state([injured]));
    assert.equal(reaction[0].speakerId,kind);assert.equal(reaction[0].kind,'wounded');
    assert.equal(reaction[0].text,kind==='minion'?'Тріщить…':'Я ще стою.');
    assert.deepEqual(reactions().react(event,state([target]),state([target])),[]);
    assert.deepEqual(reactions().react({type:'miss',targetId:kind},state([target]),state([injured])),[]);
    for(const extra of [{sheltered:true},{houseId:'house'},{status:'fallen',hp:0},{status:'escaped'},{status:'unmanifested'}]){
      assert.deepEqual(reactions().react(event,state([target]),state([{...injured,...extra}])),[]);
    }
    assert.deepEqual(reactions().react(event,state([target]),state([injured],{practice:true})),[]);
  }
});

test('actual attacks and summons use the acting secondary figure, with no villain grief voice',()=>{
  const target=spirit('spirit',50,50);
  for(const [kind,type,ru,uk] of [['archer','shoot','Только бы попасть.','Аби тільки влучити.'],['spearman','strike','Не дам пройти.','Не дам пройти.']]){
    const actor=defender(kind,kind,45,50), snapshot=state([actor,target]);
    for(const [lang,text] of [['ru',ru],['uk',uk]]){
      assert.deepEqual(reactions({lang}).react({type,actorId:kind,targetId:'spirit'},snapshot,snapshot),[{speakerId:kind,text,kind:'engage'}]);
    }
    assert.deepEqual(reactions().react({type:'select',actorId:kind},snapshot,snapshot),[]);
  }
  const resident=person('resident',45,50), snapshot=state([resident,target]);
  assert.deepEqual(reactions().react({type:'strike',actorId:'spirit',targetId:'resident'},snapshot,snapshot),[{speakerId:'spirit',text:'Тише…',kind:'engage'}]);
  assert.deepEqual(reactions().react({type:'summon',targetId:'spirit'},state([resident]),snapshot),[{speakerId:'spirit',text:'Холодно…',kind:'threat'}]);
  assert.deepEqual(reactions().react(fall('resident'),snapshot,state([dead(resident),target])),[],'a minion is not a grieving human witness');
});

test('defenders respond to approaching threats and minions approach without selection chatter',()=>{
  const archer=defender('archer','archer',45,50), pursuer=spirit('spirit',60,50), after={...archer,x:50};
  assert.equal(reactions().react({type:'move',actorId:'archer',from:archer},state([archer,pursuer]),state([after,pursuer]))[0].speakerId,'archer');
  assert.deepEqual(reactions().react({type:'move',actorId:'archer',from:after},state([after,pursuer]),state([archer,pursuer])),[],'moving away is not an engagement');
  const knight=person('knight',40,50,{kind:'knight',team:'knight',hp:5}), arrived={...pursuer,x:47};
  assert.deepEqual(reactions().react({type:'move',actorId:'spirit',from:pursuer},state([knight,pursuer]),state([knight,arrived])),[{speakerId:'spirit',text:'Ближе…',kind:'threat'}]);
});

test('nearby civilian or defender deaths share a two-line grief budget above the ordinary budget',()=>{
  const voice=reactions(), witness=defender('witness','spearman',40,50), victims=[person('civilian',43,50),defender('archer','archer',44,50),defender('spearman','spearman',45,50)], pursuer=spirit('spirit',46,50);
  let before=state([witness,...victims,pursuer]);
  assert.equal(voice.opening(before).length,1);
  const lines=[];
  for(const victim of victims){
    const after=state(before.entities.map(e=>e.id===victim.id?dead(e):e));
    lines.push(...voice.react(fall(victim.id),before,after));before=after;
  }
  assert.equal(lines.length,2);assert(lines.every(line=>line.kind==='grief'));
  assert.equal(new Set(lines.map(line=>line.text)).size,2);
  assert(!lines.some(line=>line.speakerId==='spirit'));
  const next=state(before.entities,{turn:2});
  assert.deepEqual(voice.react(fall('civilian'),before,next),[],'a previously seen death cannot be replayed next round');
});

test('ordinary voices share one per-round allowance and never repeat exhausted lines',()=>{
  const voice=reactions(), archer=defender('archer','archer',40,50), target=spirit('spirit',50,50), wounded={...archer,hp:1};
  const first=state([archer,target]);
  const a=voice.react({type:'shoot',actorId:'archer',targetId:'spirit'},first,first);
  assert.deepEqual(voice.react({type:'hit',targetId:'archer'},first,state([wounded,target])),[]);
  assert.deepEqual(voice.react({type:'summon',targetId:'spirit'},first,first),[]);
  const second=state([archer,target],{turn:2}), b=voice.react({type:'shoot',actorId:'archer',targetId:'spirit'},second,second);
  assert.notEqual(a[0].text,b[0].text);
  const third=state([archer,target],{turn:3});
  assert.deepEqual(voice.react({type:'shoot',actorId:'archer',targetId:'spirit'},third,third),[]);
});

test('real core event snapshots distinguish a surviving wound from a witnessed killing blow',()=>{
  const core=globalThis.ZargotaToyBattleCore;
  const run=(hp)=>{
    const source=core.create('wizard',1,false,1.6,'interception',{stageId:'approach'});
    const target=source.entities.find(e=>e.kind==='archer'), wizard=core.findTarget(source,'wizard');
    Object.assign(target,{x:55,y:50,hp});Object.assign(wizard,{x:65,y:50});
    source.entities=source.entities.filter(e=>e.team!=='civilian'||e.id==='villager');
    Object.assign(core.findTarget(source,'villager'),{x:50,y:50});
    const result=core.act(source,{type:'cast',actorId:'wizard',targetId:target.id});assert.equal(result.error,null);
    const voice=reactions();let before=source;const heard=[];
    for(const event of result.events){heard.push(...voice.react(event,before,event.state));before=event.state;}
    return {heard,target};
  };
  const wounded=run(2);assert.deepEqual(wounded.heard,[{speakerId:wounded.target.id,text:'Я ещё стою.',kind:'wounded'}]);
  const killed=run(1);assert.equal(killed.heard.length,1);assert.equal(killed.heard[0].kind,'grief');assert.notEqual(killed.heard[0].speakerId,killed.target.id);
});
