const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function open(project={},role='wizard',lang='ru',music=null){
 let clock=0,id=0,done=0,current,active=0;const timers=new Map(),calls=[];
 class El{constructor(tag){this.tag=tag;this.children=[];this.complete=true;this.textContent='';this.className='';this.classList={add:c=>this.className+=' '+c,remove:c=>this.className=this.className.split(' ').filter(v=>v!==c).join(' ')};}append(...els){for(const el of els){el.parent=this;this.children.push(el);}}replaceChildren(...els){this.children=[];this.append(...els);}get lastElementChild(){return this.children.at(-1);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}setAttribute(){}querySelector(cls){return this.children.find(e=>e.className===cls.slice(1));}}
 const host=new El('main'),window={ZargotaCardEvents:{dialogue(p,n,h,a,next){assert.equal(active,0);active++;current=next;calls.push(n);return ()=>{if(active)active--;};}}};
 window.ZargotaStoryIntro={playEnding(project,host,done){calls.push({ending:true,project});current=done;return ()=>{};}};
 const ctx={window,document:{createElement:t=>new El(t),body:host},setTimeout(fn,ms){timers.set(++id,{fn,at:clock+ms});return id;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(fs.readFileSync('story-toy-epilogue.js','utf8'),ctx);
 const stop=window.ZargotaToyEpilogue.play({parent:host,project,role,lang,music,onComplete(){done++;}});
 function advance(ms){let end=clock+ms;while(true){const due=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;clock=due[1].at;timers.delete(due[0]);due[1].fn();}clock=end;}
 return {host,calls,timers,stop,advance,next(){current();},get done(){return done;}};
}
test('bedside moves once from mother to child, silent smile precedes black narration and titles',()=>{
 const h=open({title:'Title RU',titleUk:'Title UK'},'wizard','uk');
 h.advance(3000);
 for(let i=0;i<7;i++){h.next();h.advance(3000);}
 assert.equal(h.calls.length,8);assert.match(h.calls[0].image,/mother-v1/);assert.match(h.calls[7].image,/09-neutral/);
 h.next();h.advance(5000);assert.equal(h.calls.length,8,'smile is silent');
 h.advance(10000);assert.equal(h.calls.length,9);assert(h.calls.at(-1).toyBlackNarration);
 assert.equal(h.calls.at(-1).speaker,'esteros-epilogue-child');
 for(let i=0;i<5;i++){h.next();h.advance(3000);assert(h.calls.at(-1).toyBlackNarration);}
 assert.equal(h.calls.at(-1).text,'Не знаю, есть ли там вообще место для чего-нибудь.');h.next();assert(h.calls.at(-1).ending);
 h.next();assert.equal(h.done,1);h.stop();assert.equal(h.timers.size,0);
});
test('closing during transition cancels later dialogue and completion',()=>{
 const h=open();h.advance(400);h.stop();h.advance(100000);assert.equal(h.calls.length,0);assert.equal(h.done,0);assert.equal(h.timers.size,0);
});
test('knight role does not claim the child holds a wizard',()=>{
 const h=open({},'knight');h.advance(2000);assert.doesNotMatch(h.calls[0].text,/держу волшебника/);h.stop();
});

test('culmination fades after silent smile before black narration',()=>{
 const events=[],music={fade:ms=>events.push(ms),stop(){}};
 const h=open({},'wizard','ru',music);h.advance(3000);
 for(let i=0;i<7;i++){h.next();h.advance(3000);}assert.deepEqual(events,[]);
 h.next();h.advance(15000);assert.deepEqual(events,[3000]);assert(h.calls.at(-1).toyBlackNarration);h.stop();
});
test('ordinary linked epilogue nodes preserve authored text and only final narration ends episode',()=>{
 const w={};vm.runInNewContext(fs.readFileSync('story-toy-epilogue.js','utf8'),{window:w});
 const project={nodes:[{id:'home-toy-epilogue-thought',text:'Authored',textUk:'Авторське'}]};
 w.ZargotaToyEpilogue.prepare(project);const nodes=project.nodes;
 assert.equal(nodes.length,15);assert(nodes.every(n=>!n.showPortrait&&n.toyEpilogue));
 assert.equal(nodes[4].text,'Authored');assert(nodes[8].toySilentEnding);assert(!nodes[8].toyEpisodeEnd);
 assert(nodes[14].toyEpisodeEnd);assert.equal(nodes[8].links[0].to,nodes[9].id);
 assert.equal(project.speakers[nodes[9].speaker].name,'Эстерос');
 assert(fs.existsSync(w.ZargotaToyEpilogue.OPENING_MUSIC));assert(fs.existsSync(w.ZargotaToyEpilogue.BLACK));
});

test('ending fades title, then end caption, and remains black after completion',()=>{
 for(const lang of ['ru','uk']){
  let frame,done=0;class El{constructor(){this.children=[];this.style={};this.classList={add(){},remove(){}};}append(...a){this.children.push(...a);}appendChild(a){this.append(a);}setAttribute(){}focus(){}remove(){}}
  const host=new El(),w={ZargotaI18n:{getLocale:()=>lang}},ctx={window:w,document:{createElement:()=>new El()},performance:{now:()=>0},requestAnimationFrame:fn=>(frame=fn,1),cancelAnimationFrame(){}};
  vm.runInNewContext(fs.readFileSync('story-intro.js','utf8'),ctx);
  w.ZargotaStoryIntro.playEnding({title:'Эстерос · По ту сторону',titleUk:'Естерос · По той бік'},host,()=>done++);
  const [veil,title]=host.children[0].children;
  frame(2400);assert.equal(veil.style.opacity,'1');assert.equal(title.style.opacity,'0');
  frame(6200);assert.equal(title.style.opacity,'1');assert.equal(title.children[0].textContent,lang==='uk'?'Естерос':'Эстерос');
  frame(11200);assert.equal(title.style.opacity,'0');
  frame(15200);assert.equal(title.style.opacity,'1');assert.equal(title.children[0].textContent,lang==='uk'?'По той бік':'По ту сторону');
  frame(20200);assert.equal(title.style.opacity,'0');assert.equal(done,0);
  frame(24200);assert.equal(title.style.opacity,'1');assert.equal(title.children[0].textContent,lang==='uk'?'Кінець епізоду':'Конец эпизода');
  frame(30400);assert.equal(title.style.opacity,'0');assert.equal(veil.style.opacity,'1');assert.equal(done,1);
 }
});

test('silent smile releases the transition input lock before entering black narration',()=>{
 const source=fs.readFileSync('story-player.js','utf8');
 const begin=source.indexOf('    if(entering?.toySilentEnding){');
 const end=source.indexOf('    if(entering?.toyBlackNarration)',begin);
 const queue=[];let entered=false;
 const ctx={entering:{toySilentEnding:true,links:[{to:'home-toy-epilogue-loss'}]},id:'smile',timer:1,transition:42,sequenceBusy:false,state:{},root:{classList:{add(){},remove(){}},querySelector:()=>({hidden:false})},clearInterval(){},clearTimeout(){},stopToyTalk(){},showInspection(){},toyEndingMusic:{fade(){}},setTimeout(fn){queue.push(fn);return queue.length+100;},startDialogue(id){assert.equal(ctx.transition,0);assert.equal(ctx.sequenceBusy,false);assert.equal(id,'home-toy-epilogue-loss');entered=true;}};
 vm.runInNewContext('(function(){'+source.slice(begin,end)+'})()',ctx);
 while(queue.length)queue.shift()();assert(entered);
});
