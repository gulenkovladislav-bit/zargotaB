const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const pendingImages=[],frames=new Map(),listeners=new Map(),audios=[];let frameId=0,painted=0;
class Audio {
 constructor(src=''){Object.assign(this,{src,currentTime:0,duration:200,paused:true,volume:.3,ended:false,events:new Map(),playCount:0,pauseCount:0,loadCount:0});audios.push(this);}
 play(){this.playCount++;this.paused=false;return Promise.resolve();}
 pause(){this.pauseCount++;this.paused=true;}
 removeAttribute(){this.src='';} load(){this.loadCount++;}
 addEventListener(type,fn){if(!this.events.has(type))this.events.set(type,new Set());this.events.get(type).add(fn);}
 removeEventListener(type,fn){this.events.get(type)?.delete(fn);}
 emit(type){this['on'+type]?.();for(const fn of [...this.events.get(type)||[]])fn();}
}
class Element {
 constructor(tag='div'){Object.assign(this,{tag,children:[],style:{},dataset:{},clientWidth:1920});}
 append(...items){for(const item of items){item.remove();this.children.push(item);item.parent=this;}}
 appendChild(item){this.append(item);return item;} prepend(item){item.remove();this.children.unshift(item);item.parent=this;}
 replaceChildren(...items){this.children=[];this.append(...items);} remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
 setAttribute(key,value){this[key]=value;} focus(){document.activeElement=this;}
 getContext(){return{fillRect(){},save(){},restore(){},translate(){},scale(){},drawImage(){painted++;}};}
}
class Image {constructor(){this.naturalWidth=1920;this.naturalHeight=1080;}set src(value){this.value=value;pendingImages.push(this);}}
const document={body:new Element(),createElement:tag=>new Element(tag)},window={
 addEventListener(type,fn,capture){assert.equal(capture,true);listeners.set(type,fn);},removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type);}
};
const context={window,document,Image,Audio,console,requestAnimationFrame:fn=>(frames.set(++frameId,fn),frameId),cancelAnimationFrame:id=>frames.delete(id)};
vm.runInNewContext(fs.readFileSync('story-timeline.js','utf8'),context);const api=window.ZargotaStoryTimeline;
const sequence={audio:'song.mp3',duration:10,cues:[{id:'window',kind:'image',at:0,duration:4,src:'window.png',transition:'cut'},{id:'hair',kind:'image',at:4,duration:6,src:'hair.png'}]};
async function loaded(){while(pendingImages.length){const batch=pendingImages.splice(0);batch.forEach(i=>i.onload?.());await Promise.resolve();}await Promise.resolve();}
const tick=()=>{const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn());};
(async()=>{
 const audio=new Audio('song.mp3');audio.currentTime=12;audio.paused=false;
 let originalEnded=0,ended=0;audio.onended=()=>originalEnded++;const original=audio.onended,renders=[];
 const shared=api.transport(sequence,{}, {render(s,time){renders.push(time);}},()=>{},{audio,ended:()=>ended++});
 assert.equal(shared.audio,audio);assert.equal(shared.now(),0);assert.equal(audio.currentTime,12);assert.equal(audio.volume,.3);assert.equal(audio.src,'song.mp3');
 const playing=shared.play();audio.currentTime=15;audio.emit('timeupdate');assert.equal(ended,0);await loaded();await playing;
 assert.equal(audio.playCount,0,'An already playing scene track is not restarted');assert.equal(shared.now(),0,'Origin is captured after preload');
 audio.currentTime=19;tick();assert.equal(renders.at(-1),4);assert.equal(api.sample(sequence,renders.at(-1)).image.id,'hair');
 shared.pause();await shared.play();assert.equal(shared.now(),4,'Pause/resume retains the origin');
 const pauses=audio.pauseCount;audio.currentTime=25;audio.emit('timeupdate');audio.emit('timeupdate');assert.equal(ended,1);assert.equal(audio.pauseCount,pauses,'Reaching the montage end does not pause music');
 shared.dispose();assert.equal(audio.onended,original);assert.equal(audio.src,'song.mp3');assert.equal(audio.loadCount,0);assert.equal(audio.pauseCount,pauses);assert([...audio.events.values()].every(set=>set.size===0));audio.emit('ended');assert.equal(originalEnded,1);

 const cancelled=new Audio('song.mp3');cancelled.currentTime=6;cancelled.paused=false;
 const pending=api.transport(sequence,{}, {render(){}},()=>{},{audio:cancelled}),promise=pending.play();pending.dispose();await loaded();await promise;
 assert.equal(cancelled.pauseCount,0,'Cancelling while assets load leaves external audio untouched');assert.equal(cancelled.currentTime,6);
 const exhausted=new Audio('song.mp3');exhausted.currentTime=199;exhausted.paused=false;
 const exhaustedControl=api.transport(sequence,{}, {render(){}},()=>{},{audio:exhausted}),exhaustedPlay=exhaustedControl.play();exhausted.currentTime=200;exhausted.ended=true;exhausted.paused=true;
 await loaded();await assert.rejects(exhaustedPlay,/музыка уже закончилась/);assert.equal(exhausted.playCount,0,'A track ending during preload must not restart');exhaustedControl.dispose();
 const own=api.transport({...sequence,audioTrimStart:3}, {}, {render(){}},()=>{},{sound:false});const ownPlay=own.play();await loaded();await ownPlay;
 assert.equal(own.audio.currentTime,3);assert.equal(own.audio.muted,true);assert.equal(own.audio.playCount,1);own.dispose();assert.equal(own.audio.src,'');assert.equal(own.audio.loadCount,1);

 let completed=0;const poster=new Element('img');document.body.append(poster);const live=new Audio('song.mp3');live.currentTime=30;live.paused=false;
 const stop=api.play(sequence,{},()=>completed++,{audio:live,cinematic:true,poster}),overlay=document.body.children.at(-1),tools=overlay.children.at(-1);
 assert.equal(tools.style.display,'none');assert(poster.parent,'Opening art survives until first complete canvas paint');assert.equal(painted,0);
 await loaded();assert.equal(poster.parent,null);assert(painted>0);
 let prevented=0,stopped=0;listeners.get('keydown')({key:'Escape',preventDefault(){prevented++;},stopImmediatePropagation(){stopped++;}});
 assert.equal(completed,1);assert.equal(prevented,1);assert.equal(stopped,1);assert.equal(live.pauseCount,0);assert.equal(live.src,'song.mp3');assert.equal(listeners.size,0);stop();assert.equal(completed,1);
 const failure=api.play({audio:'missing.mp3',duration:2,cues:[]},{},()=>{}, {cinematic:true}),errorTools=document.body.children.at(-1).children.at(-1);
 audios.at(-1).emit('error');assert.equal(errorTools.style.display,'');assert.match(errorTools.children[2].textContent,/Не удалось/);failure();
 const player=fs.readFileSync('story-player.js','utf8'),calls=[],flow={data:{intro:{enabled:true,timelineId:'intro'},timelines:[{id:'intro',audio:'song.mp3'}]},scene:{story:{ambience:'song.mp3'}},sound:true,sequenceBusy:false,environment:{getAmbientAudio:()=>live},root:{focus(){},querySelector(){return null;}},musicMixer:{setSound:value=>calls.push(value)},firstVisitDialogue:()=>'',checkDialogueMilestones(){},w:{ZargotaStoryTimeline:{play(s,data,done,options){flow.done=done;flow.options=options;return()=>calls.push('stop');}}}};
 vm.runInNewContext(player.slice(player.indexOf('  var introProgress='),player.indexOf('  var musicMixer=')),flow);
 flow.afterIntro();assert.equal(flow.options.audio,live);assert.equal(calls.length,0);flow.done();assert.equal(flow.introRunning,false);assert.equal(flow.sequenceBusy,false);
 flow.data.timelines[0].audio='other.mp3';flow.afterIntro();assert.equal(flow.options.audio,null);assert.deepEqual(calls,[false],'Independent timeline audio mutes the scene mixer');flow.done();assert.deepEqual(calls,[false,true]);
 calls.length=0;flow.afterIntro();flow.introTimelineStop();assert.deepEqual(calls,[false,'stop',true],'Cancelling the independent track restores the scene mixer');
 console.log('PASS: continuous shared audio, post-preload offset, cancellation, legacy muted playback, poster continuity, cinematic Escape and error controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
