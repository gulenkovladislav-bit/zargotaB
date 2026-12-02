// Presentation lifecycle and timing without a browser: real presenter, deterministic clock/DOM.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function harness(reduced=false){
 let now=0,next=1;const frames=new Map(),timeouts=new Map(),listeners=new Map();
 class Style{constructor(){this.values=new Map();}setProperty(k,v,p=''){this.values.set(k,[String(v),p]);}getPropertyValue(k){return this.values.get(k)?.[0]||'';}getPropertyPriority(k){return this.values.get(k)?.[1]||'';}removeProperty(k){this.values.delete(k);}}
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.style=new Style();this.className='';this.disabled=false;this.hidden=false;this.inert=false;this.clientWidth=1100;this.offsetWidth=42;this.offsetLeft=0;this.textContent='';
   this.classList={contains:c=>this.className.split(' ').includes(c),add:(...cs)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...cs])].join(' ');},remove:(...cs)=>{this.className=this.className.split(' ').filter(c=>!cs.includes(c)).join(' ');},toggle:(c,force)=>{const yes=force??!this.classList.contains(c);this.classList[yes?'add':'remove'](c);}};
  }
  append(...els){for(const e of els){e.parent=this;this.children.push(e);}}prepend(e){e.parent=this;this.children.unshift(e);}get lastChild(){return this.children.at(-1);}
  cloneNode(deep){const el=new Element(this.tag);el.className=this.className;el.textContent=this.textContent;el.disabled=this.disabled;el.hidden=this.hidden;el.inert=this.inert;el.dataset={...this.dataset};el.attributes={...this.attributes};el.style.values=new Map([...this.style.values].map(([k,v])=>[k,[...v]]));for(const k of Object.keys(this.style))if(k!=='values')el.style[k]=this.style[k];if(deep)this.children.forEach(c=>el.append(c.cloneNode(true)));return el;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}
  setAttribute(k,v){this.attributes[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}removeAttribute(k){delete this.attributes[k];}
  set tabIndex(v){this.setAttribute('tabindex',v);}get tabIndex(){return Number(this.getAttribute('tabindex'));}
  all(){return this.children.flatMap(e=>[e,...e.all()]);}contains(el){return el===this||this.all().includes(el);}
  querySelectorAll(selector){return this.all().filter(e=>selector.split(',').some(s=>s[0]==='.'?e.classList.contains(s.slice(1)):s==='[data-art]'?!!e.dataset.art:e.tag===s));}querySelector(s){return this.querySelectorAll(s)[0]||null;}
  set innerHTML(html){this.children=[];const stack=[this];for(const m of html.matchAll(/<\/?([\w-]+)([^>]*)>/g)){if(m[0][1]==='/'){stack.pop();continue;}const el=new Element(m[1]);for(const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)){if(a[1]==='class')el.className=a[2];else if(a[1].startsWith('data-'))el.dataset[a[1].slice(5)]=a[2];else el.setAttribute(a[1],a[2]);}stack.at(-1).append(el);if(!['img','br','input'].includes(el.tag))stack.push(el);}}
  getBoundingClientRect(){const i=this.parent?.children.indexOf(this)||0;return this.tag==='button'?{left:320,top:650,x:320,y:650,width:300,height:55}:{left:100+i*50,top:80,x:100+i*50,y:80,width:1100,height:760};}
  getContext(){if(this.context)return this.context;this.drawCalls=[];return this.context={setTransform(){},clearRect:()=>{this.drawCalls.length=0;},createRadialGradient(){return {addColorStop(){}};},fillRect:(...args)=>this.drawCalls.push({type:'rect',args}),fillText(){},beginPath(){},arc(){},fill(){},drawImage:(...args)=>this.drawCalls.push({type:'image',args}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})};}
 }
 const document={hidden:false,createElement:t=>new Element(t),addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 const audios=[];class Audio{constructor(src){this.src=src;this.currentTime=0;this.ended=false;this.duration=11.7;this.volume=0;this.paused=true;audios.push(this);}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}removeAttribute(){}load(){}}
 const w={matchMedia:()=>({matches:reduced}),addEventListener:(k,f)=>listeners.set('w'+k,f),removeEventListener:k=>listeners.delete('w'+k),getComputedStyle:(el,pseudo)=>{
  const props={'font':'22px Georgia','color':'rgb(238,225,197)','background-color':'rgba(16,25,19,.7)','border-radius':'6px','opacity':'.85','position':pseudo==='::after'?'absolute':'relative','display':'block'};
  const names=Object.keys(props),style={font:props.font,display:'block',content:pseudo==='::before'?'"◆"':pseudo==='::after'?'""':'normal',length:names.length,getPropertyValue:name=>props[name]||''};names.forEach((n,i)=>style[i]=n);return style;
 }};
 const context={window:w,document,Image:class extends Element{constructor(){super('img');}},Audio,performance:{now:()=>now},requestAnimationFrame:f=>{const id=next++;frames.set(id,f);return id;},cancelAnimationFrame:id=>frames.delete(id),setTimeout:(f,delay)=>{const id=next++;timeouts.set(id,{f,at:now+delay});return id;},clearTimeout:id=>timeouts.delete(id),console};
 vm.createContext(context);for(const file of ['story-esteros-resolve.js','story-toy-stage.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
 function advance(ms){const end=now+ms;while(now<end){now=Math.min(end,now+20);const batch=[...frames.values()];frames.clear();batch.forEach(f=>f(now));for(const [id,t]of timeouts)if(t.at<=now){timeouts.delete(id);t.f();}}}
 const host=new Element('div'),knight=new Element('button'),wizard=new Element('button');knight.textContent='Взять рыцаря';wizard.textContent='Взять волшебника';host.append(knight,wizard);knight.dataset.toyRole='knight';wizard.dataset.toyRole='wizard';
 return {w,host,knight,wizard,advance,frames,timeouts,listeners,document,audios};
}
for(let hope=0;hope<=6;hope++){
 const h=harness(),result=Object.freeze({hope,role:hope===6?'knight':'wizard'});let ready=0;
 const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result,answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],lang:'uk',sound:false,onReady(){ready++;}});
 h.advance(2000);const cells=h.host.querySelectorAll('.slot');assert.equal(cells.length,6);assert.equal(cells.filter(c=>c.dataset.hope==='1').length,hope,'earned balance before sweep');assert(h.knight.disabled&&h.wizard.disabled);assert(h.knight.classList.contains('is-toy-role-unveiling'),'answers unveil before the sweep');assert(!h.host.classList.contains('is-resolve-focus'),'the original answers stay visible');
 assert.equal(h.host.querySelectorAll('.award').length,0,'final choice never rebuilds the central award symbol');assert.equal(h.host.querySelectorAll('.final-title').length,1,'balance keeps its upper title');
 const initial=cells.map(c=>c.dataset.hope);h.advance(3000);assert.deepEqual(cells.map(c=>c.dataset.hope),initial,'balance remains intact while light gathers across the room');
 assert.equal(h.host.querySelector('.is-final-reveal').dataset.phase,'gather');h.advance(300);assert.equal(cells.filter(c=>c.classList.contains('is-taken')).length,hope===6?0:Math.min(1,hope),'the first pulse cannot convert all losing cells at once');h.advance(11500);
 assert.equal(ready,1);assert.equal(cells.filter(c=>c.dataset.hope==='1').length,hope===6?6:0);assert.equal(cells.filter(c=>c.classList.contains('is-taken')).length,hope===6?0:hope,'only losing cells are consumed');
 assert(cells.every(c=>!c.classList.contains('impact')),'takeover cannot trigger socket shaking or the ordinary-award halo');assert(!h.host.querySelector('.hud').classList.contains('impact'),'takeover cannot flash the entire balance');
 const edge=h.host.querySelector('.resolve-edge-choice');assert(Number(edge.style.opacity)>.7,'the winning edge vignette remains behind the available answer');assert.equal(edge.style.getPropertyValue('--resolve-edge-color'),hope===6?'201,165,106':'113,12,25','the edge uses the winning tone');
 const allowed=hope===6?h.knight:h.wizard,blocked=hope===6?h.wizard:h.knight;assert(!allowed.disabled);assert(blocked.disabled);assert.equal(blocked.getAttribute('aria-hidden'),'true');assert.equal(result.hope,hope);assert.equal(h.frames.size,0,'finished effect does not run idle animation frames');
 assert(!allowed.classList.contains('is-toy-role-unveiling'));stop();stop();assert.equal(h.host.children.length,2);assert(!h.knight.disabled&&!h.wizard.disabled);assert.equal(blocked.getAttribute('aria-hidden'),null);assert.equal(h.listeners.size,0);assert.equal(h.frames.size,0);assert.equal(h.timeouts.size,0);
}
{
 const h=harness();const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:5},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}]});
 h.advance(4100);const canvas=h.host.querySelector('.fx');assert(canvas.drawCalls.some(c=>c.type==='rect'),'separate particles still approach from the room');assert(canvas.drawCalls.every(c=>c.type!=='image'),'no blurred halo sprites accumulate over the sockets');
 h.advance(3500);assert.equal(canvas.drawCalls.length,0,'particles have dissolved before conversion completes, without an outward burst');assert.equal(h.host.querySelectorAll('.final-choice-shard').length,0,'figures stay whole');stop();
}
{
 const h=harness();let ready=0;
 const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:3},settled:true,answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],onReady(){ready++;}});
 assert.equal(ready,1);assert.equal(h.frames.size,0);assert.equal(h.host.querySelector('.is-final-reveal').dataset.phase,'ready');assert(!h.wizard.disabled);stop();
}
for(const hope of [0,6]){
 const h=harness();let ready=0;
 const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],lang:'uk',onReady(){ready++;}});
 h.advance(8400);const scene=h.host.querySelector('.is-final-reveal'),verdict=h.host.querySelector('.final-verdict');
 assert.equal(scene.dataset.phase,'verdict');assert.equal(verdict.getAttribute('aria-hidden'),'false');assert(Number(verdict.style.opacity)>.9);
 assert.equal(verdict.querySelector('strong').textContent,hope===6?'Надія':'Фаталізм');assert(h.knight.disabled&&h.wizard.disabled);assert.equal(ready,0);
 h.advance(5000);assert.equal(ready,1);assert.equal(scene.dataset.phase,'ready');assert.equal(verdict.getAttribute('aria-hidden'),'false');assert.equal(scene.querySelector('.hud').style.opacity,'0');stop();
}
{
 const h=harness();let ready=0,started=0;h.wizard.click=()=>started++;
 const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:0},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],onReady(){ready++;}});
 h.advance(8400);assert(!h.knight.hidden);assert(!h.knight.classList.contains('is-toy-role-dissolving'),'the card waits for the symbol to finish moving');
 h.advance(1000);assert(h.knight.classList.contains('is-toy-role-dissolving'));assert(h.host.querySelector('.fx').drawCalls.length>0,'red motes leave the disappearing card');
 h.advance(2000);assert(h.knight.hidden);assert(h.knight.classList.contains('is-toy-role-dissolved'));assert(h.wizard.disabled,'wait for centering before accepting a click');
 h.advance(2000);assert.equal(ready,1);assert(!h.wizard.disabled);assert.equal(started,0,'surviving wizard never auto-starts the game');
 stop();assert(!h.knight.hidden);assert(!h.knight.classList.contains('is-toy-role-dissolved'));assert.equal(h.knight.style.getPropertyValue('--toy-choice-erasure'),'');assert.equal(h.frames.size,0);
}
for(const cancelAt of [350,4500,5700,8500,10500,12500]){
 const h=harness();let ready=0;const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:2},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],onReady(){ready++;}});h.advance(cancelAt);stop();h.advance(20000);assert.equal(ready,0,'cancellation cannot unlock a stale dialogue');assert.equal(h.listeners.size,0);assert.equal(h.frames.size,0);assert.equal(h.timeouts.size,0);assert(!h.knight.classList.contains('is-toy-role-unveiling'));assert(!h.knight.classList.contains('is-final-fracture-source'));assert.equal(h.host.querySelectorAll('.final-choice-shard').length,0);
}
{
 const h=harness();let ready=0;const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:3},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],onReady(){ready++;}});h.advance(4000);h.document.hidden=true;h.listeners.get('visibilitychange')();h.advance(16000);assert.equal(ready,0,'switching away cannot silently erase the choice');h.document.hidden=false;h.listeners.get('visibilitychange')();h.advance(11000);assert.equal(ready,1);stop();
}
{
 const h=harness();let ready=0,stop;stop=h.w.ZargotaEsterosResolve.playFinal(h.host,{hope:2},{},false,{disappearing:h.knight,onConsume(){stop();},onReady(){ready++;}});h.advance(10000);assert.equal(ready,0,'closing during a consume callback cannot leave a future completion');assert.equal(h.frames.size,0);assert.equal(h.listeners.size,0);
}
{
 const h=harness();const stop=h.w.ZargotaEsterosResolve.playFinal(h.host,{hope:5},{},true,{});h.advance(5900);assert.equal(h.audios.length,1,'one continuous cue, without overlapping chopped sounds');assert(h.audios[0].src.endsWith('/choice-fatalism.wav'),'use the dedicated final-choice sound, leaving ordinary awards unchanged');assert(h.audios.some(a=>!a.paused));stop();assert(h.audios.every(a=>a.paused));assert.equal(h.timeouts.size,0,'audio cannot continue after closing');
}
{
 const h=harness(true);let ready=0;const stop=h.w.ZargotaToyStage.playTally({parent:h.host,result:{hope:6},answers:[{role:'knight',button:h.knight},{role:'wizard',button:h.wizard}],onReady(){ready++;}});h.advance(1);assert.equal(ready,0);assert.equal(h.host.querySelector('.is-final-reveal').dataset.phase,'verdict');h.advance(1800);assert.equal(ready,1);assert(!h.knight.disabled&&h.wizard.disabled);assert.equal(h.frames.size,0);assert.equal(h.host.querySelectorAll('.final-choice-shard').length,0,'reduced motion skips physical fracture');stop();assert.equal(h.timeouts.size,0);
}
{
 const h=harness();const dialogue=h.knight;dialogue.className='zg-story-dialogue';let done=0;h.w.ZargotaEsterosResolve.play(h.host,{from:3,to:2,direction:-1,type:'fatalism'},{},false,()=>done++);assert(dialogue.inert);assert(h.host.classList.contains('is-resolve-focus'));h.advance(13000);assert.equal(done,1);assert(!dialogue.inert);assert.equal(h.host.querySelectorAll('.zg-esteros-resolve').length,0);assert.equal(h.listeners.size,0);
}
console.log('PASS final resolve: all seven earned balances, quiet streams with no socket halos or outward burst, persistent winning-tone edge vignette, rhythmic takeover, delayed red knight dissolution, click-to-continue survivor, compact persistent verdict, cancellation in every phase, hidden-tab pause, reduced motion, ordinary-award regression.');
