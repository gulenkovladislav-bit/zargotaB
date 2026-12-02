const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');let now=0,serial=0;const frames=new Map(),audios=[];
class AudioStub{constructor(src){this.src=src;this.volume=1;this.paused=true;audios.push(this);}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}removeAttribute(){this.src='';}load(){}}
const window={},context={window,Audio:AudioStub,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},cancelAnimationFrame:id=>frames.delete(id)};vm.runInNewContext(fs.readFileSync('story-audio-mixer.js','utf8'),context);const bus=window.ZargotaStoryAudioMixer.create();function advance(ms){now+=ms;const jobs=[...frames.values()];frames.clear();jobs.forEach(fn=>fn());}
const ambient=new AudioStub('ambient'),wind=new AudioStub('wind');bus.register(ambient,'scene',true,.6);bus.register(wind,'zone:wind',true,.4);bus.command({action:'play',sound:'battle',fadeInMs:1000,fadeOutMs:1000,keep:['zone:wind']});const battle=audios.at(-1);advance(500);assert.ok(ambient.volume>0&&ambient.volume<.6);assert.equal(wind.volume,.4);advance(500);assert.equal(ambient.volume,0);assert.ok(Math.abs(battle.volume-.45)<.0001);bus.gain(ambient,.3);assert.equal(ambient.volume,0);
bus.stop(1000);advance(1000);assert.equal(ambient.volume,.3);assert.equal(battle.paused,true);assert.equal(bus.status().music,null);
bus.command({action:'play',sound:'new',fadeInMs:0,duck:false});assert.equal(ambient.volume,.3);bus.setVolume(.2);assert.ok(Math.abs(audios.at(-1).volume-.15)<.001);bus.setSound(false);assert.equal(audios.at(-1).volume,0);bus.setSound(true);assert.ok(audios.at(-1).volume>0);audios.at(-1).onerror();assert.equal(ambient.volume,.3);
bus.command({action:'play',sound:'dialogue',scope:'dialogue',fadeInMs:0,fadeOutMs:0});bus.stopScope('scene');assert.equal(bus.status().music,'dialogue');bus.stopScope('dialogue');assert.equal(bus.status().music,null);bus.reset();assert.equal(bus.status().tracks,0);assert.equal(frames.size,0);assert.ok(audios.every(a=>a.paused));console.log('PASS: music fade/crossfade, selective ambient ducking, dynamic gains, mute, volume, errors, lifetime and cleanup.');
bus.command({action:'play',sound:'yard-theme',scope:'episode',duck:false,fadeInMs:1000});
const theme=audios.at(-1);advance(250);const beforeBoarding=theme.volume;
bus.reset(true);assert.equal(bus.status().music,'yard-theme');assert.equal(theme.paused,false);assert.equal(theme.volume,beforeBoarding);
advance(750);assert.ok(theme.volume>beforeBoarding);bus.reset();assert.ok(theme.paused);assert.equal(bus.status().tracks,0);
console.log('PASS: episode music keeps playback and its fade across travel, and stops on exit.');
bus.command({action:'play',sound:'passenger',scope:'episode',continueIfPlaying:true});
const passenger=audios.at(-1);bus.reset(true);
bus.command({action:'play',sound:'passenger',scope:'episode',continueIfPlaying:true});
assert.equal(audios.at(-1),passenger,'the outdoor encounter and the ride share a single unbroken track');
bus.reset();

const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' vs '+expected);
bus.setVolume(.8);
bus.command({action:'play',sound:'solo',volume:.75,scope:'episode',fadeInMs:0,duck:false});
const solo=audios.at(-1),steps=bus.register(new AudioStub('steps'),'effect',false,.44);
const road=bus.register(new AudioStub('road'),'scene',true,.3);
bus.backgroundDuck('old-policy',.5);bus.duckMusic('shock',{level:.1,attackMs:100,holdMs:2000,releaseMs:1000});
advance(50);approx(solo.volume,.6*.55);advance(50);approx(solo.volume,.06);approx(steps.volume,.44);approx(road.volume,.15);
bus.setVolume(.4);approx(solo.volume,.03);bus.eventGain('episode',.5);approx(solo.volume,.02);
bus.duckMusic('other',{level:.02,holdMs:400,releaseMs:200});approx(solo.volume,.004);advance(600);approx(solo.volume,.02);
bus.setSound(false);advance(350);approx(solo.volume,0);bus.setSound(true);approx(solo.volume,.02);
advance(1550);approx(solo.volume,.2*.55);advance(500);approx(solo.volume,.2);assert.equal(bus.status().music,'solo');
bus.duckMusic('shock',{level:.1,holdMs:1000,releaseMs:1000});advance(1200);
const dipped=solo.volume;bus.duckMusic('shock',{level:.1,attackMs:80,holdMs:2000,releaseMs:800});approx(solo.volume,dipped);
bus.command({action:'play',sound:'replacement',scope:'episode',volume:1,fadeInMs:400,fadeOutMs:400,duck:false});
const replacement=audios.at(-1);advance(200);approx(replacement.volume,.02);approx(solo.volume,.01);
bus.reset(true);approx(replacement.volume,.2);advance(200);approx(replacement.volume,.4);assert.equal(solo.paused,true);
bus.reset();assert.equal(frames.size,0);console.log('PASS: music-only shock envelope, overlapping scopes, user volume/mute, crossfades and scene cleanup.');
