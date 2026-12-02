const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const source=JSON.parse(fs.readFileSync('.story-exchange/working/ae57c8b3-bca2-46d8-aa0f-3ef950fcaaf6.json'));
const ready=JSON.parse(fs.readFileSync('.story-exchange/working/esteros-dread-faster-ready.json'));
const scene=e=>e.episode.scenes.find(s=>s.id==='scene-esteros-route-whisper-wood').scene.story.dreadEncounter;
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const p=await b.newPage();await p.setContent('<div id="root" tabindex="0"><div id="world"></div></div>');
  await p.addScriptTag({path:'story-dread-encounter.js'});
  const result=await p.evaluate(({oldCfg,newCfg})=>{
   let callback;window.requestAnimationFrame=fn=>(callback=fn,1);window.cancelAnimationFrame=()=>callback=null;
   function run(cfg,seconds,look){
    let volume,zoom;const commands=[],root=document.querySelector('#root');
    const api=ZargotaDreadEncounter.create({root,world:()=>document.querySelector('#world'),progress:{},paused:()=>false,lock:()=>{},music:e=>commands.push(e),gain:v=>volume=v,zoom:v=>zoom=v});
    api.mount(cfg,'test');if(look)api.openLook();let now=performance.now();
    // dt is capped at 0.1s; use exact steps to exercise the real animation loop.
    for(let i=0;i<seconds*10;i++){now+=101;callback(now);}
    const result={volume,zoom,darkness:+root.querySelector('.zg-dread-vignette').style.opacity,presence:+root.querySelector('.zg-dread-world-creature').style.opacity,command:commands[0]};
    if(look){result.lookDarkness=+root.querySelector('.zg-dread-look-shade').style.opacity;result.lookPresence=+root.querySelector('.zg-dread-look-creature').style.opacity;result.lookTransform=root.querySelector('.zg-dread-look-bg').style.transform;}
    api.dispose();return result;
   }
   return {old:run(oldCfg,100,false),new:run(newCfg,50,false),oldLook:run(oldCfg,40,true),newLook:run(newCfg,20,true),before:run(newCfg,44,false),after:run(newCfg,46,false)};
  },{oldCfg:scene(source),newCfg:scene(ready)});
  for(const [a,b] of [[result.old,result.new],[result.oldLook,result.newLook]])for(const key of ['volume','zoom','darkness','presence','lookDarkness','lookPresence'])if(key in a)assert(Math.abs(a[key]-b[key])<.0001,key);
  assert.equal(result.oldLook.lookTransform,result.newLook.lookTransform);
  assert.equal(result.new.command.fadeInMs,2000);assert.equal(result.new.command.duckFadeMs,900);
  assert.equal(result.before.presence,0);assert(result.after.presence>0);
  // The episode edit must affect only the encounter timings.
  const stripped=e=>{e=structuredClone(e.episode);for(const s of e.scenes)delete s.scene.story?.dreadEncounter;delete e.scene?.story?.dreadEncounter;return e;};
  assert.deepEqual(stripped(source),stripped(ready));
  console.log('PASS Edge: world and close-up reach identical visual/audio levels in half the time; 45s appearance; 2s fade-in; other episode data unchanged');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
