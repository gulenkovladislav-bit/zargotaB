const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
let now=0,serial=0;
const frames=new Map(),audios=[];
class AudioStub {
 constructor(src){this.src=src;this.volume=1;this.paused=true;audios.push(this);}
 play(){this.paused=false;return Promise.resolve();}
 pause(){this.paused=true;}
 removeAttribute(){this.src='';}
 load(){}
}
const window={};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../story-audio-mixer.js'),'utf8'),{
 window,Audio:AudioStub,performance:{now:()=>now},
 requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},
 cancelAnimationFrame:id=>frames.delete(id)
});
const close=(actual,expected)=>assert(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
function advance(ms){now+=ms;const jobs=[...frames.values()];frames.clear();jobs.forEach(fn=>fn());}
const bus=window.ZargotaStoryAudioMixer.create();
const scene=bus.register(new AudioStub('calm'),'scene',true,.6);
const water=bus.register(new AudioStub('water'),'zone:water',true,.4);
const step=bus.register(new AudioStub('step'),'effect',false,.5);

// No music is necessary. Later spatial registrations inherit the same level.
bus.backgroundDuck('grove',.25);
close(scene.volume,.15);close(water.volume,.1);close(step.volume,.5);
assert.equal(bus.status().music,null);
const wind=bus.register(new AudioStub('wind'),'zone:wind',true,.8);
close(wind.volume,.2);
bus.gain(water,.2);close(water.volume,.05);

// Multiple independent scopes and a music policy combine through min, not product.
bus.backgroundDuck('inspection',.1);close(scene.volume,.06);
bus.clearBackgroundDuck('inspection');close(scene.volume,.15);
bus.command({action:'play',sound:'whisper',scope:'dread',duck:true,duckVolume:.5,
 keep:['zone:water'],fadeInMs:0,fadeOutMs:0});
close(scene.volume,.15);close(water.volume,.05);close(step.volume,.5);
bus.eventDuck('dread',.1);close(scene.volume,.06);close(water.volume,.05);
bus.clearBackgroundDuck('grove');close(scene.volume,.06);close(water.volume,.2);
bus.backgroundDuck('grove',.25);
bus.stop(0);close(scene.volume,.15);close(water.volume,.05);
assert.equal(bus.status().music,null);

// A natural music end or failed track cannot restore the grove ambience.
bus.command({action:'play',sound:'short',duck:true,duckVolume:.1,fadeInMs:0,fadeOutMs:0});
audios.at(-1).onended();close(scene.volume,.15);
bus.command({action:'play',sound:'failed',duck:true,duckVolume:.1,fadeInMs:0,fadeOutMs:0});
audios.at(-1).onerror();close(scene.volume,.15);

// Per-frame levels preserve an in-progress fade's original start and duration.
bus.clearBackgroundDuck('grove');close(scene.volume,.6);
bus.command({action:'play',sound:'fading',scope:'dread',duckVolume:.5,fadeInMs:1000,fadeOutMs:0});
advance(250);close(scene.volume,.525);
const scheduled=serial;
bus.backgroundDuck('grove',.2);
bus.backgroundDuck('grove',.2);
assert.equal(serial,scheduled,'duck levels must not schedule/restart fades');
advance(250);close(scene.volume,.36);
advance(500);close(scene.volume,.12);
bus.stop(0);close(scene.volume,.12);

// Mute dominates independent and music duck settings, including newly added tracks.
bus.setSound(false);close(scene.volume,0);close(step.volume,0);
bus.backgroundDuck('grove',.4);close(scene.volume,0);
bus.clearBackgroundDuck('grove');close(scene.volume,0);
const muted=bus.register(new AudioStub('new-water'),'zone:new',true,.7);close(muted.volume,0);
bus.backgroundDuck('grove',.1);bus.setSound(true);
close(scene.volume,.06);close(muted.volume,.07);close(step.volume,.5);

// reset(true) releases both the map and its cached level for the retained scene.
bus.reset(true);close(scene.volume,.6);assert.equal(bus.status().tracks,1);
bus.backgroundDuck('another',.3);close(scene.volume,.18);
bus.clearBackgroundDuck('grove');close(scene.volume,.18);
bus.clearBackgroundDuck('another');close(scene.volume,.6);
bus.backgroundDuck('grove',0);close(scene.volume,0);
bus.reset();assert.equal(bus.status().tracks,0);assert.equal(frames.size,0);
const fresh=bus.register(new AudioStub('fresh'),'scene',true,.8);close(fresh.volume,.8);
bus.backgroundDuck('grove',.2);bus.dispose();assert.equal(bus.status().tracks,0);
assert.equal(fresh.paused,true);assert.equal(frames.size,0);
console.log('PASS: independent background duck without music, min composition, music stop/end/error, foreground isolation, fade continuity, late registration, mute and reset/dispose cleanup.');
