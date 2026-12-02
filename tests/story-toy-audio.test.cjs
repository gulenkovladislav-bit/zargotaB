const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
function harness() {
  let now = 0, next = 1;
  const frames = new Map(), timers = new Map(), audios = [], contexts = [], controls = { reject: null, deferred: null };
  class Target {
    constructor() { this.listeners = new Map(); }
    addEventListener(type, f) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(f); }
    removeEventListener(type, f) { this.listeners.get(type)?.delete(f); if (!this.listeners.get(type)?.size) this.listeners.delete(type); }
    emit(type) { [...(this.listeners.get(type) || [])].forEach(f => f({ type })); }
  }
  class Audio {
    constructor(src) { this.src = src; this.currentTime = 0; this.volume = 1; this.playbackRate = 1; this.paused = true; this.plays = 0; audios.push(this); }
    set src(value){this._src=value;this.duration=value.endsWith('vengeance-opening.m4a')?127:value.endsWith('vengeance-village.m4a')?150:value.endsWith('vengeance-finale-416-impact445.m4a')?31:value.endsWith('.mp3')?393.43:1.2;}
    get src(){return this._src;}
    set currentTime(value){this._time=value;this.ended=false;}
    get currentTime(){return this._time;}
    play() { this.plays++; if (controls.reject?.(this)) return Promise.reject(Object.assign(new Error('blocked'),{name:controls.errorName||'Error'})); this.paused = false; if (controls.deferred) return new Promise(resolve => controls.deferred.push(resolve)); return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === 'src') this.src = ''; }
    load() {}
  }
  class Param {
    constructor() { this.value = 0; this.events = []; }
    setValueAtTime(value, at) { this.events.push(['set', value, at]); }
    exponentialRampToValueAtTime(value, at) { this.events.push(['ramp', value, at]); }
  }
  class Node {
    constructor() { this.frequency = new Param(); this.Q = new Param(); this.gain = new Param(); this.disconnected = false; }
    connect() {} disconnect() { this.disconnected = true; }
    start() { this.started = true; }
    stop(at) { this.stopped = true; if (at !== undefined) return; this.onended?.(); }
  }
  class AudioContext {
    constructor() { this.closed = false; this.nodes = []; contexts.push(this); }
    get currentTime() { return now / 1000; }
    createOscillator() { const n = new Node(); this.nodes.push(n); return n; }
    createBiquadFilter() { const n = new Node(); this.nodes.push(n); return n; }
    createGain() { const n = new Node(); this.nodes.push(n); return n; }
    resume() { this.suspended = false; return Promise.resolve(); }
    suspend() { this.suspended = true; return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
  }
  const document = new Target(), parent = new Target(); document.hidden = false;
  const window = { AudioContext };
  const env = { window, document, Audio, performance: { now: () => now },
    requestAnimationFrame(f) { const id = next++; frames.set(id, f); return id; }, cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(f, ms) { const id = next++; timers.set(id, { f, at: now + ms }); return id; }, clearTimeout(id) { timers.delete(id); }
  };
  vm.createContext(env); vm.runInContext(fs.readFileSync('story-toy-audio.js', 'utf8'), env);
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
  async function advance(ms) {
    const end = now + ms;
    while (now < end) {
      const step = Math.min(40, end - now); now += step;
      audios.forEach(a => { if (!a.paused) { a.currentTime += step / 1000 * a.playbackRate; if (a.currentTime >= a.duration) { a.currentTime=a.duration;a.ended=true;a.pause();a.onended?.(); } } });
      const pending = [...frames.values()]; frames.clear(); pending.forEach(f => f(now));
      for (const [id, t] of timers) if (t.at <= now) { timers.delete(id); t.f(); }
      await flush();
    }
  }
  return { api: window.ZargotaToyAudio, document, parent, audios, contexts, controls, frames, timers, flush, advance };
}
async function run() {
  {
    const h=harness(),session=h.api.open({sound:true,holdMusic:true,effectsVolume:.5});
    session.play('finale-rupture-impact',{durationMs:5500});await h.flush();
    assert.equal(h.audios.find(a=>a.src.endsWith('dark-impact-echo.wav')).volume,.41);
    session.play('finale-rupture-charge',{gain:.5,durationMs:1700});await h.flush();
    assert.equal(h.audios.find(a=>a.src.endsWith('casting-magic-4-382380.mp3')).volume,.15);
    session.play('final-dash');await h.flush();
    assert.equal(h.audios.find(a=>a.src.endsWith('final-dash-v2.m4a')).volume,.19);session.stop();
  }

  {
    const h=harness(),session=h.api.open({sound:true,holdMusic:true});session.finale(true,284.38);await h.flush();
    const score=h.audios.find(a=>a.src.endsWith('vengeance-instrumental.mp3'));assert(score&&!score.paused);assert.equal(score.currentTime,284.38);
    await h.advance(620);assert(Math.abs(score.currentTime-285)<.01);
    session.pauseMusic(true);const at=score.currentTime;await h.advance(2000);assert.equal(score.currentTime,at);
    session.pauseMusic(false);await h.flush();await h.advance(100);assert(score.currentTime>at);
    session.fadeMusic(1800);await h.advance(2000);assert(score.paused);session.stop();
  }

  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true,holdMusic:true});
    for(const [cue,file,duration] of [
      ['finale-crown-impact','dragon-studio-epic-spell-impact-478364.mp3',2400],
      ['finale-soul-release','soul-steal-01-98129.mp3',5200],
      ['finale-rupture-charge','casting-magic-4-382380.mp3',1700],
      ['finale-rupture-impact','dark-impact-echo.wav',5500]
    ]){
      session.play(cue,{durationMs:duration});await h.flush();
      const audio=h.audios.find(a=>a.src.endsWith(file));
      assert(audio&&!audio.paused, cue+' starts the selected file');
      assert(fs.existsSync(audio.src),'downloaded audio exists');
      await h.advance(duration+100);assert(audio.paused, cue+' stops after its fade');
    }
    session.play('finale-rupture-impact',{durationMs:5500});await h.flush();
    session.stopEffects();assert(h.audios.every(a=>a.paused),'stop cancels finale sounds');session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true,holdMusic:true});
    await h.advance(5000);session.unlock();await h.flush();
    assert(h.audios.slice(0,2).every(a=>a.paused&&a.plays===0),'quiet finale prelude never starts the battle loop');
    session.play('step',{kind:'knight'});await h.flush();assert(h.audios.slice(2).some(a=>!a.paused),'footsteps remain audible during the quiet prelude');
    session.finale(true);await h.flush();await h.advance(1000);
    const score=h.audios.find(a=>a.src.endsWith('vengeance-finale-416-impact445.m4a'));
    assert(score&&!score.paused&&score.currentTime<2);assert.equal(session.scenePlayback(),'playing');
    session.stop();
  }

  {
    const h=harness();h.controls.errorName='NotAllowedError';h.controls.reject=()=>true;
    const session=h.api.open({parent:h.parent,sound:true});session.finale(true);await h.flush();await h.advance(5000);
    assert.equal(session.scenePlayback(),'blocked');assert.equal(session.sceneTime(),0,'blocked music must not silently advance the cinematic');
    h.controls.reject=null;session.unlock();await h.flush();await h.advance(500);
    assert.equal(session.scenePlayback(),'playing');const track=h.audios.find(a=>a.src.endsWith('vengeance-finale-416-impact445.m4a'));
    assert(track.volume>.2&&!track.muted);assert(Math.abs(session.sceneTime()-.5)<.05);session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    session.finale(true);await h.flush();await h.advance(17000);
    const track=h.audios.find(a=>a.src.endsWith('vengeance-finale-416-impact445.m4a'));
    assert(track&&!track.paused);assert(Math.abs(session.sceneTime()-17)<.05);
    h.document.hidden=true;h.document.emit('visibilitychange');session.sceneTime();await h.advance(5000);assert(Math.abs(session.sceneTime()-17)<.05);
    h.document.hidden=false;h.document.emit('visibilitychange');await h.flush();await h.advance(12000);
    assert(Math.abs(session.sceneTime()-29)<.05,'impact follows the cut at source 4:45');await h.advance(2500);assert.equal(session.sceneTime(),31,'ended audio must release the final scene cue');
    session.stop();assert.equal(h.frames.size,0);
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:false});session.finale(true);
    await h.advance(10000);assert.equal(session.sceneTime(),10);
    session.setMuted(false);await h.flush();await h.advance(1000);assert(Math.abs(session.sceneTime()-11)<.05,'unmuting rejoins the current scene cue');session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    session.play('spirit-move',{durationMs:600});const moving=h.audios.at(-1);
    session.play('spirit-death',{durationMs:450});const dying=h.audios.at(-1);
    assert(moving.src.endsWith('spirit-drift-v2.m4a'));assert(dying.src.endsWith('spirit-death.m4a'));
    assert.notEqual(moving.src,dying.src,'movement and death have distinct recordings');
    session.setFire(['ordinary','hellfire']);const fires=h.audios.slice(-2);
    assert(fires.every(a=>a.src.endsWith('-loop.wav')&&a.loop),'fire loops use PCM assets without encoder padding');
    const count=h.audios.length;session.setFire(['ordinary','hellfire']);assert.equal(h.audios.length,count,'rendering does not restart fire loops');
    session.stop();assert(h.audios.every(a=>a.paused));
  }

  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    const end=session.play('summon',{durationMs:1200}),a=h.audios.at(-1);
    await h.advance(300);const full=a.volume;end();await h.advance(80);
    assert(!a.paused&&a.volume>0&&a.volume<full,'summon interruption fades gradually instead of cutting the tail');
    await h.advance(120);assert(a.paused&&!a.src,'summon fade releases its voice');session.stop();
  }

  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    for(const cue of ['summon','life-drain','upgrade','select','final-dash','cast']) {
      session.play(cue,{durationMs:cue==='select'?120:400});const a=h.audios.at(-1);
      assert(a.src.endsWith('/toy-approved-v1/'+(cue==='summon'?'summon-soft':cue==='cast'?'dark-thread-v2':cue==='final-dash'?'final-dash-v2':cue)+'.m4a'),'approved local file replaces the placeholder');
      await h.advance(cue==='select'?160:460);assert(a.paused&&!a.src,'sound ends within its animation budget');
    }
    session.stop();assert.equal(h.timers.size,0);
  }

  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true,stageId:'approach'});await h.flush();
    assert.equal(h.audios[0].currentTime,0,'a direct second-stage start plays the already trimmed clip from zero');assert(h.audios[0].src.endsWith('vengeance-village.m4a'));
    await h.advance(149500);
    assert(h.audios.slice(0,2).every(a=>!a.paused&&a.volume>0),'both sources overlap during the final second');
    await h.advance(900);assert(h.audios[0].paused);assert(h.audios[1].currentTime>1&&h.audios[1].currentTime<2);
    const position=h.audios[1].currentTime,plays=h.audios.map(a=>a.plays);
    session.setStage('village');await h.flush();
    assert.equal(h.audios[1].currentTime,position);assert.deepEqual(h.audios.map(a=>a.plays),plays,'second to third scene continues without restarting');
    session.setStage('outskirts');await h.advance(600);
    assert(h.audios.slice(0,2).every(a=>!a.paused&&a.volume>0),'changing scenes crossfades instead of cutting');
    session.setMuted(true);const frozen=h.audios[0].currentTime;await h.advance(2000);assert.equal(h.audios[0].currentTime,frozen);
    session.setMuted(false);await h.flush();await h.advance(126500);
    assert(h.audios[0].paused);assert(h.audios[1].currentTime>0&&h.audios[1].currentTime<2,'fourth scene repeats the same 127-second segment as the first');
    session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:false});
    session.setStage('village');assert.equal(h.audios[0].currentTime,0);assert(h.audios[0].src.endsWith('vengeance-village.m4a'));assert(h.audios.every(a=>a.paused));
    session.setMuted(false);await h.flush();await h.advance(500);
    assert(h.audios[0].currentTime>0&&h.audios[0].volume>0&&h.audios[0].volume<.24,'fade-in is relative to the segment start');
    session.setStage('meadow');await h.advance(1400);assert(h.audios[0].paused);assert(h.audios[1].currentTime<2);
    session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();await h.advance(2000);
    h.controls.deferred=[];session.setStage('approach');await h.advance(40);
    session.setStage('outskirts');session.stop();h.controls.deferred.forEach(resolve=>resolve());await h.flush();
    assert(h.audios.every(a=>a.paused));assert.equal(h.frames.size,0,'stale stage transitions never restart a stopped session');
  }
  {
    const h=harness(), session=h.api.open({parent:h.parent,sound:true}); await h.flush();
    const count=h.audios.length;session.play('hope');assert.equal(h.audios.length,count+1);assert(h.audios.at(-1).src.endsWith('spell_02.ogg'));session.stop();
  }
  {
    const h = harness(), session = h.api.open({ parent: h.parent, sound: true }); await h.flush();
    const before = h.audios.length;
    session.play('heart-split');
    assert.equal(h.audios.length, before + 1);
    assert(h.audios.at(-1).src.endsWith('/shell-crack/recorded-v2/open.wav'));
    assert(h.audios.at(-1).volume <= .45 && h.audios.at(-1).playbackRate < 1, 'fracture is softened and lowered in pitch');
    session.play('heart-scatter'); session.play('heart-scatter');
    assert.notEqual(h.audios.at(-1).src, h.audios.at(-2).src, 'fragment tails alternate their recorded texture');
    session.setMuted(true); const mutedCount = h.audios.length;
    session.play('heart-split'); session.play('heart-scatter');
    assert.equal(h.audios.length, mutedCount); assert(h.audios.every(a => a.paused));
    session.setMuted(false); await h.flush(); h.document.hidden = true; h.document.emit('visibilitychange');
    session.play('heart-split'); assert.equal(h.audios.length, mutedCount, 'hidden damage cannot start fracture audio');
    session.stop(); assert.equal(h.timers.size, 0);
  }
  {
    const h = harness(), session = h.api.open({ parent: h.parent, sound: false }); await h.flush();
    session.play('cast'); assert(h.audios.every(a => a.paused)); assert.equal(h.frames.size, 0);
    session.setMuted(false); await h.flush(); assert(!h.audios[0].paused);
    await h.advance(126500); assert(h.audios.slice(0, 2).every(a => !a.paused), 'the loop crossfades two live sources');
    assert(h.audios.slice(0, 2).every(a => a.volume > 0 && a.volume <= .24));
    await h.advance(1800); assert(h.audios[0].paused); assert(!h.audios[1].paused); assert(h.audios[1].currentTime < 4, 'the opening repeats before the later climax');
    session.stop(); session.stop(); assert.equal(h.frames.size, 0); assert.equal(h.parent.listeners.size, 0); assert.equal(h.document.listeners.size, 0);
    assert(h.audios.every(a => a.paused && !a.src));
  }
  {
    const h = harness(), session = h.api.open({ parent: h.parent, sound: true }); await h.flush(); await h.advance(126500);
    for (let i = 0; i < 12; i++) session.play('cast'); await h.flush();
    const effectFiles = h.audios.slice(2).map(a => a.src).filter(Boolean);
    assert.equal(new Set(effectFiles).size,1,'the chosen spell keeps a consistent identity');
    assert(h.audios.filter(a => !a.paused).length <= 6, 'two music voices and at most four effect voices');
    session.play('talk-knight'); session.play('talk-wizard'); assert(h.contexts.length === 1, 'short dialogue cues share the scene context');
    assert(h.contexts[0].nodes.filter(n => n.started && !n.disconnected).length <= 2);
    session.stop(); assert(h.contexts.every(c => c.closed)); assert.equal(h.timers.size, 0); assert(h.audios.every(a => a.paused));
  }
  {
    const h = harness(), session = h.api.open({ parent: h.parent, sound: true }); await h.flush(); await h.advance(2000);
    session.play('strike'); h.document.hidden = true; h.document.emit('visibilitychange');
    const before = h.audios[0].currentTime; await h.advance(9000); assert.equal(h.audios[0].currentTime, before); assert.equal(h.frames.size, 0);
    session.play('cast'); assert(h.audios.every(a => a.paused)); h.document.hidden = false; h.document.emit('visibilitychange'); await h.flush(); await h.advance(1000); assert(h.audios[0].currentTime > before);
    session.setMuted(true); assert(h.audios.every(a => a.paused)); assert.equal(h.frames.size, 0); session.stop();
  }
  {
    const h = harness(), session = h.api.open({ parent: h.parent, sound: true }); await h.flush();
    const steps = [];
    for (let foot = 0; foot < 4; foot++) {
      const before = h.audios.length;
      session.play('step', { kind: 'knight', foot: foot % 2, strength: .8 });
      assert.equal(h.audios.length, before + 1, 'each visible planting produces exactly one footfall');
      steps.push(h.audios.at(-1)); await h.advance(270);
    }
    assert.equal(new Set(steps.map(a => a.playbackRate)).size, 4, 'footfalls subtly vary pitch without changing the chosen recording');
    const beforeWait = h.audios.length; await h.advance(900);
    assert.equal(h.audios.length, beforeWait, 'audio never schedules steps independently from visible movement');
    session.play('windup');const sweep=h.audios.at(-1);assert(sweep.src.endsWith('weapon-swing.m4a'));
    const count=h.audios.length;session.play('strike');assert.equal(h.audios.length,count+1,'one chosen impact per contact');
    assert(h.audios.at(-1).src.endsWith('weapon-hit.m4a'));assert(h.audios.at(-1).volume>sweep.volume);
    session.setMuted(true);assert(h.audios.every(a=>a.paused));assert.equal(h.timers.size,0);session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    session.play('move');assert(h.audios.at(-1).src.endsWith('step-ground.m4a'));
    session.play('step',{kind:'knight'});assert(h.audios.at(-1).src.endsWith('step-armor.m4a'));
    session.play('step',{kind:'knight',mounted:true});assert(h.audios.at(-1).src.endsWith('step-horse.m4a'));
    for(let i=0;i<12;i++)session.play('strike');assert(h.audios.slice(2).filter(a=>!a.paused).length<=4);
    session.stop();assert.equal(h.timers.size,0);
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    const end=session.play('catapult-flight',{durationMs:500});const flight=h.audios.at(-1);
    await h.advance(300);assert(!flight.paused);end();await h.advance(80);assert(flight.paused&&!flight.src,'animation contact fades its flight sound');
    session.play('fire-launch',{durationMs:200});const short=h.audios.at(-1);await h.advance(240);assert(short.paused,'duration caps the sound even if media is longer');
    session.setFire(['ordinary','ordinary','hellfire']);const beds=h.audios.slice(-2),count=h.audios.length;
    for(let i=0;i<20;i++)session.setFire(['ordinary','hellfire']);assert.equal(h.audios.length,count,'re-rendering houses does not duplicate fire sources');
    assert(beds.every(a=>a.loop));session.setMuted(true);assert(beds.every(a=>a.paused));session.setMuted(false);await h.flush();assert(beds.every(a=>!a.paused));
    h.document.hidden=true;h.document.emit('visibilitychange');assert(beds.every(a=>a.paused));h.document.hidden=false;h.document.emit('visibilitychange');await h.flush();
    session.stopEffects();assert(beds.every(a=>a.paused&&!a.src));assert(!h.audios[0].paused,'scene effects stop without cutting campaign music');
    session.stop();assert.equal(h.timers.size,0);
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();
    h.controls.deferred=[];session.play('fire-impact');session.setFire(['ordinary']);session.stop();
    h.controls.deferred.forEach(resolve=>resolve());await h.flush();assert(h.audios.every(a=>a.paused));assert.equal(h.timers.size,0,'late playback cannot revive disposed cues');
  }
  {
    const h = harness(); h.controls.reject = a => a === h.audios[0]; const session = h.api.open({ parent: h.parent, sound: true }); await h.flush();
    assert.equal(h.frames.size, 0, 'autoplay rejection cannot spin a retry frame loop'); h.controls.reject = null; h.parent.emit('pointerdown'); await h.flush(); assert(!h.audios[0].paused);
    h.controls.reject = a => a === h.audios[1]; await h.advance(128600); assert(h.audios[0].currentTime < 4, 'a blocked crossfade never plays beyond the selected 127 seconds'); assert(!h.audios[0].paused); session.stop();
  }
  {
    const h = harness(); h.controls.deferred = []; const session = h.api.open({ parent: h.parent, sound: true }); session.stop(); h.controls.deferred.forEach(resolve => resolve()); await h.flush();
    assert.equal(h.frames.size, 0, 'a stale play promise cannot restart closed music'); assert(h.audios.every(a => a.paused));
  }
  {
    const h = harness(); const first = h.api.talk('knight', true); assert.equal(h.contexts.length, 1);
    assert.equal(h.contexts[0].nodes[0].frequency.events.length, 4, 'one short murmur has four original speech-like pulses');
    const second = h.api.talk('wizard', true); assert(h.contexts[0].closed, 'advancing a page stops the previous murmur');
    assert(h.contexts[1].nodes[0].frequency.events[0][1] < h.contexts[0].nodes[0].frequency.events[0][1]);
    h.document.hidden = true; h.document.emit('visibilitychange'); assert(h.contexts[1].closed); first(); second(); assert.equal(h.timers.size, 0); assert.equal(h.document.listeners.size, 0);
  }
  {
    const h=harness(), session=h.api.open({parent:h.parent,sound:true,finaleAt:120});
    await h.flush(); await h.advance(6000); session.finale(); session.finale();
    await h.advance(650);
    assert(h.audios.slice(0,2).every(a=>!a.paused && a.volume>0),'finale crossfades, without adding another audio source');
    assert(h.audios[1].currentTime>=120 && h.audios[1].currentTime<122);
    const position=h.audios[1].currentTime;
    session.setMuted(true); await h.advance(4000); assert(h.audios.every(a=>a.paused));
    assert.equal(h.audios[1].currentTime,position,'mute freezes final segment');
    session.setMuted(false); await h.flush(); await h.advance(3000);
    assert(h.audios[1].currentTime>123,'finale never loops back to the opening');
    h.document.hidden=true;h.document.emit('visibilitychange');assert.equal(h.frames.size,0);
    h.document.hidden=false;h.document.emit('visibilitychange');await h.flush();
    h.audios[1].currentTime=h.audios[1].duration-1;await h.advance(200);assert(h.audios[1].volume<.12,'the ending fades down before the file ends');
    await h.advance(900);assert.equal(h.frames.size,0,'finished score stops its animation clock');
    const plays=h.audios[1].plays;h.parent.emit('pointerdown');await h.flush();assert.equal(h.audios[1].plays,plays,'later gestures do not restart an ended finale');
    session.stop();assert(h.audios.every(a=>a.paused&&!a.src));
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:false});
    session.finale();assert(h.audios.every(a=>a.paused),'muted finale is deferred');
    session.setMuted(false);await h.flush();await h.advance(1600);
    assert(h.audios[1].currentTime>=92,'default finale cue starts at the end of the draft loop');
    assert(h.audios[0].paused);session.stop();
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();await h.advance(5000);
    h.controls.deferred=[];session.finale();await h.advance(40);session.stop();
    h.controls.deferred.forEach(resolve=>resolve());await h.flush();
    assert(h.audios.every(a=>a.paused));assert.equal(h.frames.size,0,'stale final-segment play cannot revive disposed session');
  }
  {
    const h=harness(),session=h.api.open({parent:h.parent,sound:true});await h.flush();await h.advance(4000);
    h.controls.reject=a=>a===h.audios[1];session.finale();await h.advance(1100);
    assert.equal(h.audios[1].plays,1,'blocked finale uses a bounded retry interval');
    h.controls.reject=null;await h.advance(1600);assert(!h.audios[1].paused);session.stop();
  }
  console.log('PASS toy audio: crossfaded opening loop, bounded voices, landing-synchronised footsteps, windup/contact separation, layered impact with quiet reaction, mute/visibility, rejected and stale playback, dialogue murmurs, complete cleanup.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
