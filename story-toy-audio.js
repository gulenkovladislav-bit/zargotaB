(function (w) {
  'use strict';
  const BASE = 'assets/stories/audio/esteros/toy-meadow-v1/';
  const CROSSFADE = 1, MUSIC_VOLUME = .24, MAX_EFFECTS = 4, DEFAULT_FINALE_AT = 92;
  const LOOPS = Object.freeze({
    meadow: Object.freeze({start:0,end:127}),
    approach: Object.freeze({start:128,end:278}),
    village: Object.freeze({start:128,end:278}),
    outskirts: Object.freeze({start:0,end:127})
  });
  const CLIPS = Object.freeze({opening:'vengeance-opening.m4a',village:'vengeance-village.m4a'});
  const clipFor = loop => loop.start === 128 ? CLIPS.village : CLIPS.opening;
  const SFX = '../toy-approved-v1/';
  const sound = (name, volume, rate=1) => [[SFX+name+'.m4a',volume,rate]];
  const CUES = {
    'finale-crown-impact':[['../toy-finale-preview-v1/dragon-studio-epic-spell-impact-478364.mp3',.72,1]],
    'finale-soul-release':[['../toy-finale-preview-v1/soul-steal-01-98129.mp3',.60,1]],
    'finale-rupture-charge':[['../toy-finale-preview-v1/casting-magic-4-382380.mp3',.60,1]],
    'finale-rupture-impact':[['../toy-finale-preview-v1/dark-impact-echo.wav',.82,1]],
    step:sound('step-ground',.20), armor:sound('step-armor',.22), hoof:sound('step-horse',.25),
    'spirit-move':sound('spirit-drift-v2',.23), 'spirit-death':sound('spirit-death',.22), windup:sound('weapon-swing',.17),
    'arrow-release':sound('arrow-flight',.26), 'arrow-hit':sound('arrow-hit',.3),
    'final-dash':sound('final-dash-v2',.38), cast:sound('dark-thread-v2',.32), summon:sound('summon-soft',.32),
    'life-drain':sound('life-drain',.27), select:sound('select',.18), upgrade:sound('upgrade',.25),
    'fire-launch':sound('fire-launch',.35), 'fire-impact':sound('fire-impact',.37),
    strike:sound('weapon-hit',.4), guard:sound('shield-place',.32), block:sound('shield-block',.33),
    'heart-split':[['../shell-crack/recorded-v2/open.wav',.42,.82]],
    'heart-scatter':[['../shell-crack/recorded-v2/hit-02.wav',.28,.76],['../shell-crack/recorded-v2/hit-03.wav',.26,.8]],
    'house-break':sound('house-break',.35), 'hope-flight':sound('hope-flight',.37),
    'hope-absorb':sound('hope-flight',.25), 'hope-shield':sound('hope-shield',.5),
    'inspire-horn':sound('inspire-horn',.38), 'catapult-flight':sound('catapult-flight',.35),
    'catapult-impact':sound('catapult-impact',.45), renewal:sound('renewal',.38), sweep:sound('sweep',.3),
    'horse-fall':sound('horse-fall',.3), door:sound('door',.2),
    hope:[['spell_02.ogg',.12,1.16]], turn:sound('turn',.13), finish:sound('scene-end',.25)
  };
  const attempt = action => { try { const promise = action(); promise?.catch?.(() => {}); } catch (_) {} };
  function releaseAudio(audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }

  // A short original toy-story murmur, rather than a recording of a human voice.
  function murmur(kind, context, ended) {
    if (!context) return () => {};
    let stopped = false, fallback = 0;
    const dark = kind === 'wizard', oscillator = context.createOscillator(), formant = context.createBiquadFilter(), gain = context.createGain();
    const at = context.currentTime, base = dark ? 89 : 128, length = .52;
    oscillator.type = 'sawtooth'; formant.type = 'bandpass'; formant.frequency.value = dark ? 480 : 720; formant.Q.value = 1.8;
    gain.gain.setValueAtTime(.0001, at);
    [1, 1.055, .965, 1.02].forEach((pitch, i) => {
      const t = at + i * .12;
      oscillator.frequency.setValueAtTime(base * pitch, t);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(dark ? .022 : .018, t + .018);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .085);
    });
    oscillator.connect(formant); formant.connect(gain); gain.connect(context.destination);
    function stop() {
      if (stopped) return; stopped = true; clearTimeout(fallback); oscillator.onended = null;
      attempt(() => oscillator.stop()); oscillator.disconnect(); formant.disconnect(); gain.disconnect(); ended?.();
    }
    oscillator.onended = stop; oscillator.start(at); oscillator.stop(at + length); fallback = setTimeout(stop, 900);
    attempt(() => context.resume()); return stop;
  }

  let stopTalk = null;
  function talk(kind, sound) {
    stopTalk?.();
    if (sound === false || document.hidden || !(w.AudioContext || w.webkitAudioContext)) return () => {};
    let context, end = null, stopped = false;
    try { context = new (w.AudioContext || w.webkitAudioContext)(); } catch (_) { return () => {}; }
    function stop() {
      if (stopped) return; stopped = true; end?.(); attempt(() => context.close());
      document.removeEventListener('visibilitychange', visibility);
      if (stopTalk === stop) stopTalk = null;
    }
    function visibility() { if (document.hidden) stop(); }
    stopTalk = stop; document.addEventListener('visibilitychange', visibility);
    try { end = murmur(kind, context, stop); } catch (_) { stop(); }
    return stop;
  }

  function open(options) {
    options = options || {};
    let loop=LOOPS[options.stageId]||LOOPS.meadow,stagePending=false;
    const parent = options.parent || document, ambience = new Map(), effects = new Set(), counters = Object.create(null), music = [0, 1].map(() => {
      const a = new Audio(BASE + clipFor(loop)); a.preload = 'auto'; a.volume = 0; a._toyFile=clipFor(loop);a.hidden=true;
      if(a.dataset)a.dataset.toyMusic='true';(parent===document?document.body:parent)?.append?.(a);return a;
    });
    // Warm both small, independently playable clips before a later scene needs one.
    for(const file of [...Object.values(CLIPS),'vengeance-finale-416-impact445.m4a'])attempt(()=>w.fetch?.(BASE+file,{cache:'force-cache'}).then(r=>r.arrayBuffer()));
    for(const file of new Set(Object.values(CUES).flat().map(c=>c[0]).filter(f=>f.startsWith(SFX))))attempt(()=>w.fetch?.(BASE+file,{cache:'force-cache'}).then(r=>r.arrayBuffer()));
    let muted = options.sound === false, stopped = false, context = null, primary = 0, fading = false, crossStarting = false, starting = false, playing = false, raf = 0, generation = 0, retryAt = 0;
    function prepare(a,file,at=0){if(a._toyFile!==file){a.pause();a.src=BASE+file;a._toyFile=file;a.load();}a.currentTime=at;}
    let finaleAt = Number.isFinite(options.finaleAt) ? Math.max(0, options.finaleAt) : DEFAULT_FINALE_AT;
    let sceneClockStart=null,sceneMode=false,sceneElapsed=0,sceneTick=0,scenePlayError=null,musicHeld=options.holdMusic===true;
    let finaleRequested = false, finaleFinished = false, transitionFade = null, musicPaused=false, musicEnd=null;
    const smooth = n => { n = Math.max(0, Math.min(1, n)); return n * n * (3 - 2 * n); };
    function reserve(stop) {
      while (effects.size >= MAX_EFFECTS) effects.values().next().value.stop();
      const entry = { stop: () => { if (!effects.delete(entry)) return; stop(); } }; effects.add(entry); return entry;
    }
    function clearEffects() { [...effects].forEach(entry => entry.stop()); }
    function schedule() { if (!raf && playing && !muted && !stopped && !document.hidden) raf = requestAnimationFrame(tick); }
    function tick() {
      raf = 0; if (stopped || muted || document.hidden || !playing) return;
      const a = music[primary], b = music[1 - primary];
      if (finaleRequested || stagePending) { tickTransition(a, b); return; }
      const end=Math.min(loop.end-loop.start,Number.isFinite(a.duration)?a.duration:Infinity);
      if (!fading && !crossStarting && a.currentTime >= end - CROSSFADE && performance.now() >= retryAt) {
        crossStarting = true; prepare(b,clipFor(loop)); b.volume = 0; const version = generation, index = primary;
        try {
          Promise.resolve(b.play()).then(() => {
            if (version !== generation) return;
            if (stopped || muted || document.hidden || index !== primary) { b.pause(); return; }
            crossStarting = false;
            fading = true;
          }).catch(() => { if (version === generation) { b.pause(); crossStarting = false; fading = false; retryAt = performance.now() + 1200; } });
        } catch (_) { crossStarting = false; fading = false; retryAt = performance.now() + 1200; }
      }
      if (fading) {
        const u = smooth(Math.max((a.currentTime - (end - CROSSFADE)) / CROSSFADE,b.currentTime/CROSSFADE));
        a.volume = MUSIC_VOLUME * Math.cos(u * Math.PI / 2); b.volume = MUSIC_VOLUME * Math.sin(u * Math.PI / 2);
        if (u >= 1) { a.pause(); a.currentTime = 0; primary = 1 - primary; fading = false; music[primary].volume = MUSIC_VOLUME; }
      } else {
        a.volume = MUSIC_VOLUME * smooth(a.currentTime / CROSSFADE) * smooth((end-a.currentTime)/CROSSFADE);
        // A blocked second source cannot accidentally continue into the dramatic later track.
        if (a.ended || a.currentTime >= end) { a.currentTime = 0; retryAt = 0; attempt(()=>a.play()); }
      }
      schedule();
    }
    // The musical accent is a configurable draft cue, not a beat-synchronised cut.
    function tickTransition(a, b) {
      if (finaleFinished) {
        if(musicEnd){a.volume=MUSIC_VOLUME*smooth((musicEnd.at-a.currentTime)/musicEnd.fade);if(a.currentTime>=musicEnd.at){holdMusic();return;}schedule();return;}
        a.volume = MUSIC_VOLUME * (Number.isFinite(a.duration)?smooth((a.duration-a.currentTime)/2):1);
        if (a.ended) { playing = false; return; }
      } else if (transitionFade) {
        const u = smooth((b.currentTime - transitionFade.start) / (finaleRequested?1.25:CROSSFADE));
        a.volume = transitionFade.volume * Math.cos(u * Math.PI / 2);
        b.volume = MUSIC_VOLUME * Math.sin(u * Math.PI / 2);
        if (u >= 1) { a.pause(); a.currentTime = 0; primary = 1 - primary; finaleFinished = finaleRequested; stagePending=false; transitionFade = null;if(!finaleRequested)prepare(a,clipFor(loop)); }
      } else if (!crossStarting && performance.now() >= retryAt) {
        crossStarting = true;
        const version = generation, index = primary;
        const destination=finaleRequested?finaleAt:0;
        prepare(b,finaleRequested?(sceneMode?'vengeance-finale-416-impact445.m4a':'vengeance-instrumental.mp3'):clipFor(loop),destination);
        b.volume = 0;
        const failed = () => { if (version !== generation) return; b.pause(); crossStarting = false; retryAt = performance.now() + 1200; };
        try { Promise.resolve(b.play()).then(() => {
          if (version !== generation) return;
          if (stopped || muted || document.hidden || index !== primary) { b.pause(); return; }
          crossStarting = false; transitionFade = {start:b.currentTime, volume:a.volume};
        }).catch(failed); } catch (_) { failed(); }
      }
      schedule();
    }
    function finale(scene=false, sourceAt) {
      if (stopped || finaleRequested) return;
      musicHeld=false;sceneMode=scene; if(scene){finaleAt=0;sceneClockStart=performance.now();}
      finaleRequested = true; generation++; starting = false; crossStarting = false; fading = false; retryAt = 0;transitionFade=null;stagePending=false;
      const other = music[1 - primary]; other.pause(); other.volume = 0;
      if(scene){scenePlayError=null;music[primary].pause();prepare(music[primary],Number.isFinite(sourceAt)?'vengeance-instrumental.mp3':'vengeance-finale-416-impact445.m4a',Number.isFinite(sourceAt)?Math.max(0,sourceAt):0);sceneElapsed=music[primary].currentTime;musicEnd=null;music[primary].volume=MUSIC_VOLUME;finaleFinished=true;playing=false;sceneTick=performance.now();}
      unlock(); schedule();
    }
    function fadeMusic(ms=1800){if(stopped)return;musicEnd={at:music[primary].currentTime+ms/1000,fade:ms/1000};schedule();}
    function pauseMusic(value){if(stopped)return;if(value){sceneTime();musicPaused=true;pause();}else{musicPaused=false;sceneTick=performance.now();unlock();}}
    function holdMusic(){
      if(stopped)return;
      pause();musicHeld=true;finaleRequested=false;finaleFinished=false;sceneMode=false;sceneClockStart=null;sceneElapsed=0;
    }
    function setStage(stageId) {
      const next=LOOPS[stageId];
      if(stopped||finaleRequested||!next||next.start===loop.start&&next.end===loop.end)return;
      loop=next;generation++;starting=false;crossStarting=false;retryAt=0;
      if((fading||transitionFade)&&music[1-primary].volume>music[primary].volume)primary=1-primary;
      fading=false;transitionFade=null;const other=music[1-primary];other.pause();other.volume=0;
      stagePending=playing&&!muted&&!document.hidden;
      prepare(other,clipFor(loop));
      if(!stagePending){prepare(music[primary],clipFor(loop));music[primary].volume=0;playing=false;}
      unlock();schedule();
    }
    function sceneTime(){
      if(sceneClockStart==null)return 0;if(musicPaused)return sceneElapsed;
      const now=performance.now(),delta=Math.max(0,(now-sceneTick)/1000);sceneTick=now;
      const track=music[primary];
      if(!document.hidden){
        if(!muted&&(!track.paused||track.ended)&&!track.error)sceneElapsed=track.currentTime;
        else if(muted)sceneElapsed+=delta;
      }
      return sceneElapsed;
    }
    function scenePlayback(){
      if(muted)return 'muted';
      const track=music[primary];
      if(track.error||scenePlayError&&scenePlayError!=='NotAllowedError')return 'error';
      if(scenePlayError==='NotAllowedError')return 'blocked';
      return playing&&!track.paused&&track.currentTime>0?'playing':'loading';
    }
    function waitForImpact(leadMs=420) {
      // Follow actual playback, including buffering, rather than a separate cutscene timer.
      const accent=Number.isFinite(options.finaleImpactAt)?options.finaleImpactAt:finaleAt+2;
      const started=performance.now();
      return new Promise(resolve=>{function poll(){
        if(stopped||muted||document.hidden||performance.now()-started>5000){resolve();return;}
        const track=finaleFinished?music[primary]:finaleRequested&&transitionFade?music[1-primary]:null;
        if(track&&!track.paused&&track.currentTime>=accent-leadMs/1000){resolve();return;}
        requestAnimationFrame(poll);
      }poll();});
    }
    function unlock() {
      if (stopped || muted || musicPaused || musicHeld || document.hidden || finaleFinished && music[primary].ended) return;
      if (context) attempt(() => context.resume());
      if (playing || starting) return;
      starting = true; const version = generation, active = music[primary];
      if(sceneMode){if(active.error)active.load();scenePlayError=null;active.volume=MUSIC_VOLUME;}
      try {
        Promise.resolve(active.play()).then(() => {
          if (version !== generation) return;
          if (stopped || muted || document.hidden) { active.pause(); return; }
          starting = false; playing = true;scenePlayError=null;
          if (fading) {
            const other = music[1 - primary];
            try { Promise.resolve(other.play()).catch(() => { other.pause(); fading = false; }); } catch (_) { fading = false; }
          }
          schedule();
        }).catch(error => { if (version === generation) { starting = false; playing = false;if(sceneMode)scenePlayError=error?.name||'PlaybackError'; } });
      } catch (error) { starting = false; playing = false;if(sceneMode)scenePlayError=error?.name||'PlaybackError'; }
    }
    function sample(file, volume, rate, durationMs, fadeMs = 45) {
      const audio = new Audio(BASE + file); audio.volume = Math.max(0, Math.min(1, volume)); audio.playbackRate = rate; audio.preservesPitch = false;
      let timer=0,fade=0,closed=false;
      const entry=reserve(()=>{closed=true;clearTimeout(timer);clearTimeout(fade);audio.onended=null;audio.onerror=null;releaseAudio(audio);});
      const fadeOut=()=>{if(closed||fade)return;const start=performance.now(),level=audio.volume;
        const tick=()=>{const p=(performance.now()-start)/fadeMs;if(p>=1){entry.stop();return;}audio.volume=level*(1-p);fade=setTimeout(tick,15);};tick();};
      audio.onended=entry.stop;audio.onerror=entry.stop;
      timer=setTimeout(fadeOut,Number.isFinite(durationMs)?Math.max(0,durationMs-fadeMs):6500);
      try { Promise.resolve(audio.play()).then(()=>{if(closed)audio.pause();}).catch(entry.stop); } catch (_) { entry.stop(); }
      return fadeOut;
    }
    // Two quiet beds per scene, never one audio instance per burning object.
    function setFire(kinds=[]) {
      const wanted=new Set(kinds);
      for(const [kind,a] of ambience)if(!wanted.has(kind)){releaseAudio(a);ambience.delete(kind);}
      for(const kind of ['ordinary','hellfire'])if(wanted.has(kind)&&!ambience.has(kind)&&!stopped){
        const a=new Audio(BASE+SFX+(kind==='ordinary'?'fire-camp-228497-loop':'fire-magic-loop')+'.wav');a.loop=true;a.volume=kind==='ordinary'?.085:.065;ambience.set(kind,a);
      }
      syncFireAudio();
    }
    function syncFireAudio(){for(const a of ambience.values()){
      if(stopped||muted||document.hidden)a.pause();else if(a.paused)attempt(()=>a.play().then(()=>{if(stopped||muted||document.hidden||![...ambience.values()].includes(a))a.pause();}));
    }}
    function stopEffects(){clearEffects();setFire([]);}
    function play(cue, detail) {
      if (stopped || muted || document.hidden) return;
      unlock();
      if (cue === 'talk-knight' || cue === 'talk-wizard') {
        if (!(w.AudioContext || w.webkitAudioContext)) return;
        let entry;
        try {
          context = context || new (w.AudioContext || w.webkitAudioContext)(); let stopVoice = () => {};
          entry = reserve(() => stopVoice()); stopVoice = murmur(cue.slice(5), context, () => entry.stop());
        } catch (_) { entry?.stop(); }
        return;
      }
      cue = cue === 'move' ? 'step' : cue === 'swing' ? 'windup' : cue;
      if(cue==='step')cue=detail?.mounted?'hoof':['knight','archer','spearman'].includes(detail?.kind)?'armor':'step';
      const pool=CUES[cue];if(!pool)return;
      const index=counters[cue]||0;counters[cue]=index+1;
      const [file,volume,rate]=pool[index%pool.length],strength=Number.isFinite(detail?.strength)?Math.max(.35,Math.min(1.15,detail.strength)):1;
      const pitch=['step','armor','hoof'].includes(cue)?[.97,1.025,.99,1.045][index%4]:1;
      return sample(file,volume*strength*(Number.isFinite(detail?.gain)?Math.max(0,Math.min(1,detail.gain)):1)*(Number.isFinite(options.effectsVolume)?Math.max(0,Math.min(1,options.effectsVolume)):1),rate*pitch,detail?.durationMs,cue==='finale-rupture-charge'?300:cue==='finale-rupture-impact'?900:cue==='finale-soul-release'?600:cue==='summon'?180:45);
    }
    function pause() {
      if (transitionFade) { primary = 1 - primary; transitionFade = null; finaleFinished = finaleRequested; stagePending=false; }
      generation++; starting = false; crossStarting = false; playing = false; cancelAnimationFrame(raf); raf = 0; music.forEach(a => a.pause()); ambience.forEach(a=>a.pause()); clearEffects(); attempt(() => context?.suspend());
    }
    function setMuted(value) { if (stopped) return; if(sceneMode)sceneTime();muted = !!value;if(sceneMode&&!muted)music[primary].currentTime=sceneElapsed; if (muted) pause(); else {unlock();syncFireAudio();} }
    function visibility() { if (document.hidden) pause(); else {unlock();syncFireAudio();} }
    function gesture() { unlock();syncFireAudio(); }
    function stop() {
      if (stopped) return; stopped = true; pause(); setFire([]); music.forEach(a=>{releaseAudio(a);a.remove?.();}); attempt(() => context?.close()); context = null;
      document.removeEventListener('visibilitychange', visibility); parent.removeEventListener('pointerdown', gesture, true); parent.removeEventListener('keydown', gesture, true);
    }
    document.addEventListener('visibilitychange', visibility); parent.addEventListener('pointerdown', gesture, true); parent.addEventListener('keydown', gesture, true);
    unlock(); return { fadeMusic, pauseMusic, holdMusic, sceneTime, scenePlayback, setFire, stopEffects, play, unlock, setMuted, setStage, finale, waitForImpact, stop };
  }
  w.ZargotaToyAudio = { open, talk, loops:LOOPS, clips:CLIPS };
})(window);
