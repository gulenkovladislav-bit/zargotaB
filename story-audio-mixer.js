(function(w){
 'use strict';
 function clamp(v,def){v=Number(v);return Number.isFinite(v)?Math.max(0,Math.min(1,v)):def;}
 function create(report){
  var tracks=new Map(),music=null,policy=null,enabled=true,master=1,musicVolume=.6,frame=0,disposed=false,backgroundScopes=new Map(),backgroundLevel=1;
  const musicDucks=new Map();
  let musicLevel=1;
  // Track fades and user volume set the score's normal level. Transient ducking is
  // applied afterwards, including to both sides of an existing musical crossfade.
  function output(a,r,level){
   level=clamp(level,0);
   if(r.key==='music'){r.normalLevel=level;a.volume=level*musicLevel;}
   else a.volume=level;
  }
  function duckLevel(duck,now){
   const elapsed=now-duck.start;
   if(elapsed<duck.attack)return duck.from+(duck.level-duck.from)*elapsed/duck.attack;
   const releaseTime=elapsed-duck.attack-duck.hold;
   if(releaseTime<0)return duck.level;
   return duck.release?duck.level+(1-duck.level)*clamp(releaseTime/duck.release,1):1;
  }
  function updateMusicLevel(now){
   let next=1;
   for(const [scope,duck] of musicDucks){
    if(now>=duck.start+duck.attack+duck.hold+duck.release)musicDucks.delete(scope);
    else next=Math.min(next,duckLevel(duck,now));
   }
   if(next===musicLevel)return;
   musicLevel=next;
   for(const [a,r] of tracks)if(r.key==='music')output(a,r,r.normalLevel);
  }
  function duckMusic(scope,options){
   if(disposed || !scope || !options)return;
   const now=performance.now(),prior=musicDucks.get(scope);
   const duration=v=>Math.max(0,Math.min(30000,Number(v)||0));
   musicDucks.set(scope,{start:now,from:prior?duckLevel(prior,now):1,level:clamp(options.level,1),
    attack:duration(options.attackMs),hold:duration(options.holdMs),release:duration(options.releaseMs)});
   updateMusicLevel(now);
   if(musicDucks.size&&!frame)frame=requestAnimationFrame(tick);
  }
  function target(r){return enabled?r.gain*master*(r.background?Math.min(backgroundLevel,policy&&!policy.keep.includes(r.key)?policy.level:1):1):0;}
  function refreshBackground(){tracks.forEach(function(r,a){if(r.background&&!r.retiring){if(r.fade)r.fade.to=target(r);else a.volume=target(r);}});}
  // Scene ambience can quiet independently of a music track. The caller supplies
  // a smooth level; update an existing fade's destination without restarting it.
  function syncBackground(){var level=1;backgroundScopes.forEach(function(v){level=Math.min(level,v);});if(level===backgroundLevel)return;backgroundLevel=level;refreshBackground();}
  function backgroundDuck(scope,value){if(disposed||typeof scope!=='string'||!scope)return;var level=clamp(value,1);if(backgroundScopes.get(scope)===level)return;backgroundScopes.set(scope,level);syncBackground();}
  function clearBackgroundDuck(scope){if(backgroundScopes.delete(scope))syncBackground();}
  function tick(){frame=0;var now=performance.now(),pending=false;updateMusicLevel(now);tracks.forEach(function(r,a){if(r.fade){var f=r.fade,p=Math.min(1,(now-f.start)/f.ms);output(a,r,f.from+(f.to-f.from)*p);if(p<1)pending=true;else{r.fade=null;if(f.done)f.done();}}});if(pending||musicDucks.size)frame=requestAnimationFrame(tick);}
  function fade(a,to,ms,done){var r=tracks.get(a);if(!r)return;ms=Math.max(0,Math.min(30000,Number(ms)||0));if(!ms){r.fade=null;output(a,r,to);if(done)done();return;}r.fade={from:r.key==='music'?r.normalLevel:a.volume,to:clamp(to,0),start:performance.now(),ms:ms,done:done};if(!frame)frame=requestAnimationFrame(tick);}
  function refresh(ms){tracks.forEach(function(r,a){if(!r.retiring)fade(a,target(r),ms);});}
  function remove(a){if(!a)return;tracks.delete(a);a.pause();a.removeAttribute('src');a.load();}
  function retire(a,ms){var r=tracks.get(a);if(r){r.retiring=true;fade(a,0,ms,function(){remove(a);});}}
  function register(a,key,background,gain){const r={key:key||'effect',background:!!background,gain:clamp(gain,1),fade:null};tracks.set(a,r);output(a,r,target(r));return a;}
  function stop(ms){var old=music;music=null;policy=null;if(old)retire(old.audio,ms==null?old.event.fadeOutMs:ms);refresh(ms==null?old&&old.event.fadeOutMs:ms);}
  function command(event){if(disposed||!event)return;if(event.action==='stop'){stop(event.fadeOutMs);return;}if(event.action!=='play'||!event.sound)return;
   if(event.continueIfPlaying && music?.event.sound===event.sound)return;
   var a=new Audio(event.sound),old=music,e=Object.assign({loop:true,volume:.75,fadeInMs:1200,fadeOutMs:1200,duck:true,duckVolume:0,keep:[],scope:'scene'},event);a.loop=e.loop!==false;register(a,'music',false,e.volume*musicVolume);output(a,tracks.get(a),0);music={audio:a,event:e};policy=e.duck?{level:clamp(e.duckVolume,0),keep:Array.isArray(e.keep)?e.keep:[]}:null;if(old)retire(old.audio,e.fadeOutMs);tracks.forEach(function(r,track){if(!r.retiring)fade(track,target(r),r.background&&e.duckFadeMs!=null?e.duckFadeMs:e.fadeInMs);});
   a.onended=function(){if(music&&music.audio===a)stop(e.fadeOutMs);else remove(a);};a.onerror=function(){if(music&&music.audio===a)stop(0);else remove(a);if(report)report();};var promise=a.play();if(promise&&promise.catch)promise.catch(function(error){if(error&&error.name==='NotAllowedError')return;a.onerror();});
  }
  function reset(keepScene){
   const carryMusic=keepScene && music?.event.scope==='episode';
   if(!carryMusic){music=null;policy=null;}
   musicDucks.clear();updateMusicLevel(performance.now());
   backgroundScopes.clear();backgroundLevel=1;cancelAnimationFrame(frame);frame=0;
   for(const [a,r] of tracks){
    if(carryMusic && a===music.audio){
     if(r.fade)frame=requestAnimationFrame(tick);
    }else if(keepScene && r.key==='scene'){
     r.fade=null;a.volume=target(r);
    }else remove(a);
   }
  }
  return {duckMusic:duckMusic,backgroundDuck:backgroundDuck,clearBackgroundDuck:clearBackgroundDuck,eventDuck:function(scope,value){if(!music||music.event.scope!==scope||!policy)return;var level=clamp(value,1);if(Math.abs(policy.level-level)<.003)return;policy.level=level;refreshBackground();},eventGain:function(scope,value){if(!music||music.event.scope!==scope)return;music.event.volume=clamp(value,.2);var r=tracks.get(music.audio);if(r){r.gain=music.event.volume*musicVolume;if(r.fade)r.fade.to=target(r);else output(music.audio,r,target(r));}},register:register,unregister:function(a){tracks.delete(a);},gain:function(a,v,fadeMs){var r=tracks.get(a);if(!r)return;r.gain=clamp(v,1);if(fadeMs>0&&!r.retiring){fade(a,target(r),fadeMs);return;}if(r.fade&&!r.retiring)r.fade.to=target(r);else if(!r.retiring)output(a,r,target(r));},command:command,stop:stop,stopScope:function(scope){if(music&&music.event.scope===scope)stop();},setSound:function(value){enabled=!!value;if(!enabled)tracks.forEach(function(r,a){if(r.retiring)remove(a);});refresh(0);if(enabled&&music&&music.audio.paused){var p=music.audio.play();if(p&&p.catch)p.catch(function(){});}},setVolume:function(v){musicVolume=clamp(v,.6);if(music&&tracks.has(music.audio))tracks.get(music.audio).gain=clamp(music.event.volume,.75)*musicVolume;refresh(0);},reset:reset,dispose:function(){reset();disposed=true;},status:function(){return {tracks:tracks.size,music:music&&music.event.sound,duck:policy};}};
 }
 w.ZargotaStoryAudioMixer={create:create};
})(window);
