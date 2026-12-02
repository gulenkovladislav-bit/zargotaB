const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('ready, muted and briefly loading finale music never mount a startup overlay',async()=>{
 for(const startup of ['playing','muted','loading']){
  let reads=0,started=false,mounts=0;
  const audio={holdMusic(){},finale(){started=true;},scenePlayback(){return startup==='loading'?(++reads<12?'loading':'playing'):startup;},play(){},setFire(){}};
  const h=harness(true,'wizard','ru',null,false,'interception',false,false,null,{audio,stageId:'finale',finale:true,cinematicFinale:true});
  const panel=h.byClass('zg-toy-stage'),append=panel.append.bind(panel);
  panel.append=(...nodes)=>{mounts+=nodes.filter(n=>n.classList.contains('zg-toy-finale-start')).length;append(...nodes);};
  await h.advance(14000);
  assert(started);assert.equal(mounts,0,startup+' must not flash a loading overlay');
  assert.equal(panel.dataset.finaleBeat,'dialogue');h.stop();await settle();assert.equal(h.timers.size,0);
 }
});
test('opening silence and all six bilingual finale replies type automatically before the musical impact',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),w={};
 vm.runInNewContext(fs.readFileSync('story-toy-campaign.js','utf8'),{window:w});
 for(const lang of ['ru','uk'])for(const saved of [false,true]){
  const project=w.ZargotaToyCampaign.withDialogues({}),calls=[];
  const node=project.nodes.find(n=>n.id==='home-toy-finale-timed-'+(saved?'saved':'lost'));
  const pages=[node,...node.slides];assert.equal(pages.length,7);
  assert.equal(pages[0].text,'…');assert.equal(pages[0].textUk,'…');assert.equal(pages[0].speaker,'esteros-toy-wizard');
  const carry={survivorIds:[],spirits:[],knightHp:1,wizardHp:5,escaped:saved?1:0,previousEscaped:0};
  const dialogue={project,render(p,page,parent,options){calls.push({text:lang==='uk'?page.textUk:page.text,automatic:options.automatic,animation:page.textAnimation,speed:page.textSpeed});return ()=>{};}};
  const h=harness(true,'wizard',lang,null,false,'interception',false,false,dialogue,{stageId:'finale',finale:true,cinematicFinale:true,carry});
  await h.advance(42000);
  assert.deepEqual(calls.map(x=>x.text),Array.from(pages,p=>lang==='uk'?p.textUk:p.text));
  assert(calls.every(x=>x.automatic&&x.text&&x.animation==='typewriter'&&x.speed===36));assert(h.result,'all replies complete before final blackout finishes');
  h.stop();await settle();
 }
});
// Walking cadence is preserved; blocking follows the author annotated screenshots.
// Check actual rendered routes, not just initial state values.
test('annotated finale blocking preserves walking cadence, hides escaped residents and starts music after entries',async()=>{
 const carry={survivorIds:['villager','mother'],residents:[{id:'villager',kind:'villager',hp:1,maxHp:1,status:'escaped'},{id:'mother',kind:'mother',hp:1,maxHp:1,status:'escaped'}],knightHp:2,knightMaxHp:5,wizardHp:5,wizardMaxHp:5,combatHope:3,escaped:2,lost:3,originalTotal:5,spirits:[]};
 let clock=0,musicAt=null;const audio={holdMusic(){},finale(){musicAt=clock;},play(){},setFire(){}};
 const h=harness(false,'wizard','ru',null,false,'interception',false,false,null,{audio,stageId:'finale',finale:true,cinematicFinale:true,carry});
 assert.equal(parseFloat(h.token('knight').style.left),75);assert.equal(parseFloat(h.token('villager').style.left),19);assert.equal(parseFloat(h.token('mother').style.top),47);
 const spans=new Map(),knightMoves=[];
 while(clock<40000&&musicAt==null){clock+=10;await h.advance(10);for(const token of h.host.all().filter(e=>e.dataset.entity)){
  const id=token.dataset.entity,moving=token.dataset.moving==='true';
  if(id==='knight'){
   let move=knightMoves.at(-1);
   if(moving&&(!move||move.end)){move={start:clock};knightMoves.push(move);}
   if(!moving&&move&&!move.end)Object.assign(move,{end:clock,x:parseFloat(token.style.left),y:parseFloat(token.style.top)});
  }
  if(moving&&!spans.has(id))spans.set(id,{start:clock});
  if(!moving&&spans.has(id)&&!spans.get(id).end)spans.get(id).end=clock;
  if(['villager','mother'].includes(id)&&spans.get(id)?.end){assert.equal(token.hidden,true,'escaped resident must be hidden immediately');assert.equal(parseFloat(token.style.left),-4,'escaped resident stays outside the map');}
 }}
 assert(musicAt!==null,'score starts after all entries');
 const duration=(id,expected)=>{const span=spans.get(id);assert(span?.end,`${id} completed walking`);assert(Math.abs(span.end-span.start-expected)<=30,`${id} walking duration ${span.end-span.start}, expected ${expected}`);};
 duration('villager',2600);duration('mother',2600);duration('knight',6400);duration('wizard',5200);
 duration('finale-reinforcement-1',3100);duration('finale-reinforcement-2',3100);duration('finale-reinforcement-3',3100);duration('finale-reinforcement-4',3100);duration('finale-reinforcement-9',4400);
 assert(Math.abs(spans.get('mother').start-spans.get('villager').start-420)<=20);
 const groups=[[1,4],[8],[2,3,5,6],[9,7]];
 for(let i=1;i<groups.length;i++){
  const priorEnd=Math.max(...groups[i-1].map(n=>spans.get('finale-reinforcement-'+n).end));
  const nextStart=Math.min(...groups[i].map(n=>spans.get('finale-reinforcement-'+n).start));
  assert(nextStart-priorEnd>=500,'next wave waits for previous wave to arrive');
 }
 assert.equal(h.byClass('zg-toy-stage-hope').dataset.lastHope,'true');
 assert.match(h.token('knight').getAttribute('aria-label'),/1\/5/);
 assert(spans.get('wizard').start-Math.max(spans.get('finale-reinforcement-9').end,spans.get('finale-reinforcement-7').end)>=1100,'wizard waits for both escorts and a pause');
 assert.deepEqual(knightMoves.map(m=>[m.x,m.y]),[[50,52],[52.2,52.7],[54.2,52.2],[50,52]],'knight steps back twice and returns to centre');
 assert(knightMoves[1].start>=Math.max(spans.get('finale-reinforcement-1').end,spans.get('finale-reinforcement-4').end));
 assert(knightMoves[2].start>=spans.get('finale-reinforcement-6').end);
 assert(knightMoves[3].start>Math.max(spans.get('finale-reinforcement-7').start,spans.get('finale-reinforcement-9').start));
 assert(knightMoves[3].end<spans.get('wizard').start,'settles before wizard entrance');
 for(const span of spans.values())assert(span.end<=musicAt,'all arrivals finish before music');
 for(const [id,x,y] of [['knight',50,52],['wizard',74,52],...[[30,39],[41,26],[54,25],[32,67],[43,77],[55,76],[68,67],[26,52],[68,37]].map(([x,y],i)=>['finale-reinforcement-'+(i+1),x,y])]){assert.equal(parseFloat(h.token(id).style.left),x);assert.equal(parseFloat(h.token(id).style.top),y);}
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
