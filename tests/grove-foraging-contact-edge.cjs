'use strict';
const fs=require('fs'),assert=require('assert/strict'),{chromium}=require('playwright');
const ep=JSON.parse(fs.readFileSync('output/grove-foraging-review/candidate.exchange.json')).episode;
const cfg=ep.scenes.find(s=>s.id==='scene-esteros-route-whisper-wood').scene.story.dreadEncounter;
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--mute-audio']});try{
 const p=await b.newPage();await p.setContent('<div id="root" tabindex="0"><div id="world"></div></div>');await p.addScriptTag({path:'story-grove-respite.js'});await p.addScriptTag({path:'story-dread-encounter.js'});
 const result=await p.evaluate(cfg=>{
  let callback,now=performance.now(),position={x:50,y:90},paused=false,moving=false,dead=0,warnings=0,lastMix=1;
  const root=document.querySelector('#root'),progress={},flags={'route-grove-ready':true};
  window.requestAnimationFrame=fn=>(callback=fn,1);window.cancelAnimationFrame=()=>callback=null;Math.random=()=>.5;
  const api=ZargotaDreadEncounter.create({root,world:()=>document.querySelector('#world'),progress,position:()=>position,moving:()=>moving,geometry:()=>({width:24,height:16,gridSize:64}),paused:()=>paused,lock:v=>paused=v,flags:()=>flags,completed:()=>({}),flag:id=>flags[id]=true,dialogue:()=>{warnings++;paused=true;return true;},music:()=>{},gain:()=>{},ambientMix:v=>lastMix=v,zoom:()=>{},defeat:()=>dead++});
  const tick=()=>{now+=100;callback?.(now);},advance=n=>{for(let i=0;i<n*10;i++)tick();};
  api.mount(cfg,'test');advance(120);const idleSafe=dead===0&&warnings===0;
  Object.assign(progress.test,{index:3,phase:'hold',age:0,hold:24,warned:false});
  position={x:50,y:90};tick();position={x:54,y:55};moving=true;tick();const warned=warnings===1&&paused&&dead===0;
  const frozen=JSON.stringify(progress.test);advance(60);const readingSafe=frozen===JSON.stringify(progress.test)&&!dead;
  paused=false;position={x:53,y:58};tick();const retreatSafe=!dead;
  position={x:60,y:51.3};tick();const contact=dead===1&&progress.test.dead;
  api.dispose();const clean=!root.querySelector('.zg-dread-world-creature,.zg-dread-look,.zg-dread-death')&&lastMix===null;
  // Opening the close-up from a safe position never triggers contact, even after
  // the scene has unlocked its map route.
  paused=false;dead=0;position={x:50,y:90};api.mount(cfg,'second');Object.assign(progress.second,{index:0,phase:'hold',age:0,hold:24});api.openLook();advance(180);const closeupSafe=!dead;root.querySelector('.zg-dread-look button').click();api.dispose();
  return {idleSafe,warned,readingSafe,retreatSafe,contact,clean,closeupSafe};
 },cfg);for(const [name,value] of Object.entries(result))assert(value,name+': '+JSON.stringify(result));console.log('PASS',result);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
