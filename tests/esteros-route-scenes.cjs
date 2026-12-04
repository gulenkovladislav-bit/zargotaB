const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const e=JSON.parse(fs.readFileSync(process.argv[2]||'output/esteros-route-v1/episode.json')).episode;
const before=JSON.parse(fs.readFileSync(process.argv[3]||'.story-exchange/working/0acffc5b-bcf2-42d5-b0c9-05bb6095298b.json')).episode;
const scenes=e.scenes.filter(s=>s.id.startsWith('scene-esteros-route-')),nodes=e.nodes.filter(n=>n.id.startsWith('route-'));
assert.equal(scenes.length,4);assert.equal(new Set(e.nodes.map(n=>n.id)).size,e.nodes.length);
for(const old of before.scenes.filter(s=>!s.id.startsWith('scene-esteros-route-')))assert.deepEqual(e.scenes.find(s=>s.id===old.id),old,'preserve existing scene '+old.id);
for(const n of nodes){assert(n.text&&n.textUk);assert(!n.resolve&&!n.hope&&!n.fatalism);if(n.image)assert(fs.existsSync(n.image),n.image);for(const l of n.links||[]){assert(l.label&&l.labelUk);if(l.to)assert(e.nodes.some(n=>n.id===l.to),l.to);if(l.sceneId)assert(e.scenes.some(s=>s.id===l.sceneId),l.sceneId);}}
for(const s of scenes){assert(fs.existsSync(s.scene.layers[0].image));assert.equal(s.scene.tokens.find(t=>t.id===e.heroTokenId).size,128);for(const z of s.scene.story.zones){assert(z.name&&z.nameUk);if(z.sound)assert(fs.existsSync(z.sound),z.sound);if(z.musicEvent?.sound)assert(fs.existsSync(z.musicEvent.sound));}}
const w={};vm.runInNewContext(fs.readFileSync('story-environment.js','utf8'),{window:w});const api=w.ZargotaStoryEnvironment;
const z={id:'test',points:[[0,0],[100,0],[100,100],[0,100]],delaySeconds:1,requires:'ready',unless:'seen'},p={x:50,y:50};
let m={inside:{},fired:{}};
assert.equal(api.entered([z],p,m,{ready:true}).length,0,'delayed zones must not fire on entry');
assert.equal(api.delayed([z],p,m,{},500).length,0);
assert.equal(api.delayed([z],p,m,{ready:true},500).length,0);
assert.equal(api.delayed([z],p,m,{ready:true},0).length,0,'paused time excluded');
assert.equal(api.delayed([z],p,m,{ready:true},500).length,1);
assert.equal(api.delayed([z],p,m,{ready:true},500).length,0,'once');
m={inside:{},fired:{}};api.delayed([z],p,m,{ready:true},500);api.delayed([z],{x:110,y:110},m,{ready:true},500);
assert.equal(api.delayed([z],p,m,{ready:true},500).length,0,'leaving resets delay');
assert.equal(api.delayed([z],p,m,{ready:true,seen:true},500).length,0,'saved completion suppresses encounter');
assert.equal(api.entered([{...z,delaySeconds:0}],p,{inside:{},fired:{}},{ready:true,seen:true}).length,0);
for(const s of scenes){const p={x:s.scene.story.spawnX,y:s.scene.story.spawnY};assert(!api.blockedZone(s.scene.story.zones,p,p,{}),'spawn not blocked '+s.id);}
// Audio envelope separates the short fade of the original score from the long build-up.
let now=0,callback,media=[];
class Audio {constructor(src){this.src=src;this.volume=1;media.push(this);}play(){return Promise.resolve();}pause(){}removeAttribute(){}load(){}}
vm.runInNewContext(fs.readFileSync('story-audio-mixer.js','utf8'),{window:w,Audio,performance:{now:()=>now},requestAnimationFrame:f=>(callback=f,1),cancelAnimationFrame:()=>{}});
const mixer=w.ZargotaStoryAudioMixer.create(),base=new Audio('base');mixer.register(base,'scene',true,.5);
mixer.command({action:'play',sound:'whisper',volume:.3,duck:true,duckVolume:0,duckFadeMs:1400,fadeInMs:30000});
now=1400;callback();assert.equal(base.volume,0);assert(media[1].volume>0&&media[1].volume<.02);
now=30000;callback();assert(Math.abs(media[1].volume-.18)<1e-6);mixer.reset(true);assert.equal(base.volume,.5);
console.log('PASS route data, old scene preservation, delayed/conditional zones, spawn boundaries, independent audio fades');
