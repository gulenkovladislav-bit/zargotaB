const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');let id=0,queue=new Map(),listener;const mq={matches:false,addEventListener:(t,f)=>listener=f,removeEventListener:()=>listener=null};const w={matchMedia:()=>mq,requestAnimationFrame:f=>{queue.set(++id,f);return id;},cancelAnimationFrame:i=>queue.delete(i)};
vm.runInNewContext(fs.readFileSync('story-wagon-motion.js','utf8'),{window:w,document:{hidden:false},Math});const api=w.ZargotaStoryWagonMotion,world={style:{removeProperty(k){delete this[k];}}};
api.mount(world,true);assert.equal(queue.size,1);api.mount(world,true);assert.equal(queue.size,1,'render does not restart motion');
function tick(t){const entries=[...queue];queue.clear();entries.forEach(([,f])=>f(t));}
tick(0);tick(16);assert.match(world.style.translate,/px$/);mq.matches=true;listener();assert.equal(queue.size,0);assert.equal(world.style.translate,undefined);mq.matches=false;listener();assert.equal(queue.size,1);api.stop(world);assert.equal(queue.size,0);assert.equal(listener,null);
const bump={start:2,duration:.6,height:2};let before=api.sample(0,bump);
for(let t=.001;t<10;t+=.001){const v=api.sample(t,bump);assert(Math.abs(v.y-before.y)<.04,'no discontinuity at bump or rebound');assert(Math.abs(v.y)<3);before=v;}
console.log('PASS continuous bounded motion, stable mount, reduced motion, cleanup.');

// The same carriage movement drives passenger exposure, including after a redraw.
function mockStyle(){
  return {setProperty(key,value){this[key]=value;},removeProperty(key){delete this[key];}};
}
const passengerA={style:mockStyle()},passengerB={style:mockStyle()};
let seated=passengerA;
const cabin={style:mockStyle(),parentElement:{style:mockStyle()},
  querySelector(selector){return selector.includes('linin-coach-boblin-passenger')?seated:null;}};
const lamp={style:mockStyle()},panorama={dataset:{roadDepth:1},style:mockStyle()};
const rigs=[];
w.ZargotaCoachPassengerRig={mount(token){
  const rig={token,steps:0,resting:false,disposed:false,
    step(dt,vertical,angular){
      assert.ok(dt>0 && Number.isFinite(vertical) && Number.isFinite(angular));
      this.steps++;this.resting=false;
    },
    rebind(token){this.token=token;return true;},
    reset(){this.resting=true;},
    dispose(){this.disposed=true;}
  };
  rigs.push(rig);
  return rig;
}};
w.innerWidth=1440;w.innerHeight=900;
api.mount(cabin,true,lamp,[panorama]);
function measureExposure(start,end,seat){
  let peak=0;
  for(let ms=start;ms<end;ms+=16){
    tick(ms);
    const blur=parseFloat(seat.style['--seat-blur']||'0');
    assert.ok(blur>=0 && blur<=.85);
    peak=Math.max(peak,blur);
  }
  return peak;
}
assert.ok(measureExposure(0,12000,passengerA)>0);
assert.equal(api.passengerRig(cabin).token,passengerA);
assert.ok(rigs[0].steps>0);
seated=passengerB;
const stepsBeforeRedraw=rigs[0].steps;
api.mount(cabin,true,lamp,[panorama]);
assert.equal(queue.size,1);
assert.equal(api.passengerRig(cabin),rigs[0]);
assert.equal(rigs[0].steps,stepsBeforeRedraw);
assert.equal(rigs[0].disposed,false);
assert.equal(api.passengerRig(cabin).token,passengerB);
assert.ok(measureExposure(12000,24000,passengerB)>0);
const wheelSpeeds=[];
api.mount(cabin,true,lamp,[panorama],true,speed=>wheelSpeeds.push(speed));
let stoppedCount=0;
const forgetStop=api.whenStopped(cabin,()=>{throw Error('cancelled door cue fired');});
forgetStop();
api.whenStopped(cabin,()=>{assert.equal(wheelSpeeds.at(-1),0);stoppedCount++;});
measureExposure(24000,24600,passengerB);
assert.ok(wheelSpeeds.at(-1)>0 && wheelSpeeds.at(-1)<1,'the coach decelerates before stopping');
assert.equal(stoppedCount,0,'the arrival waits for the wheels');
api.mount(cabin,true,lamp,[panorama],true,speed=>wheelSpeeds.push(speed));
measureExposure(24600,25300,passengerB);
assert.equal(wheelSpeeds.at(-1),0,'a redraw during braking preserves its progress');
assert.equal(stoppedCount,1,'arrival becomes available once at rest');
assert.equal(api.passengerRig(cabin),rigs[0]);
api.setMoving(cabin,true);
measureExposure(25300,25900,passengerB);
assert.ok(wheelSpeeds.at(-1)>0 && wheelSpeeds.at(-1)<1,'wheels accelerate when the driver sets off');
measureExposure(25900,27100,passengerB);
assert.equal(wheelSpeeds.at(-1),1);
mq.matches=true;listener();
assert.equal(passengerB.style['--seat-blur'],undefined);
assert.equal(passengerB.style['--seat-lean'],undefined);
assert.equal(cabin.parentElement.style.translate,undefined);
assert.equal(rigs[0].resting,true);
api.stop(cabin);
assert.equal(rigs[0].disposed,true);
assert.equal(api.passengerRig(cabin),undefined);
console.log('PASS passenger shares carriage shocks, keeps the same rig on redraw and clears motion on reduced preference.');

// Keep scrolling scenery inside the visible opening, including the loop seam and redraws.
async function checkWindowSurface(){
  const images=[];
  class DelayedImage {
    constructor(){this.naturalWidth=3072;this.naturalHeight=261;images.push(this);}
    decode(){return new Promise(resolve=>{this.loaded=resolve;});}
  }
  const document=Object.assign(new EventTarget(),{hidden:false,createElement(type){
    assert.equal(type,'canvas');
    const calls=[];
    const context={clearRect(){calls.length=0;},drawImage(...args){calls.push(args);},fillRect(){},createLinearGradient(){return {addColorStop(){}};}};
    return context.canvas={style:{},setAttribute(){},getContext:()=>context,calls};
  }});
  const preference={matches:false,addEventListener(){},removeEventListener(){}};
  let frame=()=>{};
  const window={innerWidth:1440,innerHeight:810,
    matchMedia:()=>preference,
    requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){}};
  vm.runInNewContext(fs.readFileSync('story-wagon-motion.js','utf8'),{window,document,Image:DelayedImage,Math});
  const api=window.ZargotaStoryWagonMotion,world={style:mockStyle(),parentElement:{style:mockStyle()},querySelector:()=>null};
  const layers=['sky','clouds','ridge','meadow','copse','verge'].map((name,i)=>({
    image:'assets/stories/backgrounds/lin-in/coach/country-'+name+'.webp',panWidth:3.22,panSeconds:6-i,roadDepth:.25+i*.25
  }));
  const canvas=api.roadView(world,layers,2048,1152,true);
  assert.equal(canvas.width,860);assert.equal(canvas.height,472);assert.equal(images.length,6);
  images[0].loaded();await new Promise(setImmediate);
  assert.equal(canvas.calls.length,1,'sky visible before slower foreground textures decode');
  images.slice(1).forEach(img=>img.loaded());await new Promise(setImmediate);
  assert.equal(canvas.calls.length,6);
  assert.equal(api.roadView(world,layers,2048,1152,true),canvas,'world redraw keeps the last painted frame');
  assert.equal(images.length,6,'redraw reuses the decoded panoramas');
  assert.ok(canvas.calls.every(call=>call[7]===860 && call[3]<410),'only the visible part of each image is sampled');
  api.mount(world,true,{style:mockStyle()});
  for(let ms=0;ms<=920;ms+=10)frame(ms);
  assert.equal(canvas.calls.length,7,'the near layer wraps across the tile seam ahead of the slower layers');
  const [end,start]=canvas.calls.slice(-2);
  assert.equal(start[1],0);assert.equal(end[7],start[5]);assert.equal(end[7]+start[7],860);
  api.stop(world);
  assert.equal(api.roadView(world,[],2048,1152,false),null);
  let missingRoadDone=false;
  api.forestRide(world,10,()=>{missingRoadDone=true;});
  assert.equal(missingRoadDone,true,'a missing coach surface cannot trap the action sequence');
  const beforeRestore=images.length;
  api.roadView(world,layers,2048,1152,false,true);
  const restored=images.slice(beforeRestore).filter(image=>image.src);
  assert.equal(restored.length,8,'restoring the gate loads its seven forest layers and the garden');
  assert.ok(restored.every(image=>image.src.includes('/estate-')),'old fields cannot flash on restore at the gate');
  restored.forEach(image=>image.loaded());
  await new Promise(setImmediate);
  frame(0);
  api.stop(world);
  console.log('PASS six independent parallax layers share a window-sized surface across redraws.');

  preference.matches=true;
  const startImages=images.length;
  const still=api.roadView(world,layers,2048,1152,false);
  let arrivals=0;
  api.forestRide(world,{fieldsMs:150000,transitionMs:120000,forestMs:60000,gateMs:6000},()=>arrivals++);
  images.slice(startImages).filter(image=>image.loaded).forEach(image=>image.loaded());
  await new Promise(setImmediate);
  const drawing=name=>still.calls.some(([source])=>source.src?.includes(name));
  frame(0);frame(150000);
  assert.ok(drawing('/view-sky.webp'),'the original fields last the full 150 seconds');
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  frame(151000);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  frame(210000);
  assert.ok(drawing('/view-sky.webp'),'time away from the tab does not advance the ride');
  frame(220000);
  assert.ok(drawing('/view-sky.webp'),'foreground trees arrive before the sky disappears');
  assert.ok(still.calls.some(([source])=>source.calls),'some layers are already dissolving');
  frame(330000);
  assert.ok(drawing('/estate-forest/deepwood.webp'));
  assert.ok(!drawing('estate-garden-gate'),'the forest is complete, with no gate yet');
  frame(390000);assert.ok(!drawing('estate-garden-gate'));
  frame(393000);assert.ok(drawing('estate-garden-gate'));assert.equal(arrivals,0);
  frame(396000);assert.equal(arrivals,1,'reduced motion preserves all four narrative intervals');
  api.stop(world);
  console.log('PASS solitary field ride, layered transition, forest hold, gate approach and background-tab pause.');
}
checkWindowSurface().catch(err=>{console.error(err);process.exitCode=1;});
