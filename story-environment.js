(function(w){
  'use strict';
  function clamp(value,min,max,fallback){value=Number(value);return Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;}
  function eligible(zone,flags){return zone.enabled!==false&&(!zone.requires||Object.prototype.hasOwnProperty.call(flags||{},zone.requires)&&!!flags[zone.requires])&&(!zone.unless||!flags?.[zone.unless]);}
  function insidePolygon(p,points){var hit=false;for(var i=0,j=points.length-1;i<points.length;j=i++){var a=points[i],b=points[j];if((a[1]>p.y)!==(b[1]>p.y)&&p.x<(b[0]-a[0])*(p.y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
  function contains(zone,p){if(zone.areaBitmap)return !!w.ZargotaSurfaceZones?.contains(zone.areaBitmap,p);if(zone.points&&zone.points.length>=3)return insidePolygon(p,zone.points);if(zone.radiusCells!=null)return Math.hypot((p.x-zone.x)*(zone.boardWidth||24)/100,(p.y-zone.y)*(zone.boardHeight||16)/100)<=zone.radiusCells;return Math.hypot(p.x-zone.x,p.y-zone.y)<=clamp(zone.radius,1,50,6);}
  function polygonBlock(z,from,to){if(contains(z,from))return contains(z,to);var points=z.points,dx=to.x-from.x,dy=to.y-from.y;for(var i=0;i<points.length;i++){var a=points[i],b=points[(i+1)%points.length],ex=b[0]-a[0],ey=b[1]-a[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;var qx=a[0]-from.x,qy=a[1]-from.y,t=(qx*ey-qy*ex)/den,u=(qx*dy-qy*dx)/den;if(t>=0&&t<=1&&u>=0&&u<=1)return true;}return contains(z,to);}
  function blockedZone(zones,from,to,flags){var hit=null,first=Infinity,dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;(zones||[]).forEach(function(z){if(z.occlusion||!z.blocked||!eligible(z,flags))return;if(z.areaBitmap){if(w.ZargotaSurfaceZones?.blocks(z.areaBitmap,from,to)&&first>0){first=0;hit=z;}return;}if(z.points&&z.points.length>=3){if(polygonBlock(z,from,to)&&first>0){first=0;hit=z;}return;}var x=from.x-Number(z.x),y=from.y-Number(z.y),r=clamp(z.radius,1,50,6),c=x*x+y*y-r*r,b=2*(x*dx+y*dy),d=b*b-4*length*c;if(c<=0){if((to.x-z.x)*(to.x-z.x)+(to.y-z.y)*(to.y-z.y)>r*r)return;if(0<first){first=0;hit=z;}return;}if(!length||d<0)return;var at=(-b-Math.sqrt(d))/(2*length);if(at>=0&&at<=1&&at<first){first=at;hit=z;}});return hit;}
  function entered(zones,point,memory,flags,clickId){return (zones||[]).filter(function(zone){if(zone.surface||zone.occlusion||zone.blocked||zone.spatial||zone.enabled===false||zone.delaySeconds>0&&zone.mode!=='click')return false;var inside=contains(zone,point),before=memory.inside[zone.id];memory.inside[zone.id]=inside;var trigger=zone.mode==='click'?clickId===zone.id:zone.mode==='passage'?(clickId===zone.id||inside&&!before):inside&&!before;if(!trigger||!eligible(zone,flags)||zone.once!==false&&memory.fired[zone.id])return false;memory.fired[zone.id]=true;return true;});}
  // Count exploration time, supplied by the player; reading and hidden tabs do not advance it.
  function delayed(zones,point,memory,flags,elapsedMs){
    memory.elapsed=memory.elapsed||{};var ready=[];
    (zones||[]).forEach(function(z){if(!(z.delaySeconds>0)||z.mode==='click'||z.surface||z.occlusion||z.blocked||z.spatial)return;
      if(!eligible(z,flags)||!contains(z,point)){memory.elapsed[z.id]=0;return;}
      if(z.once!==false&&memory.fired[z.id])return;
      memory.elapsed[z.id]=(memory.elapsed[z.id]||0)+Math.max(0,Math.min(500,Number(elapsedMs)||0));
      if(memory.elapsed[z.id]>=z.delaySeconds*1000&&!ready.length){memory.elapsed[z.id]=0;memory.fired[z.id]=true;ready.push(z);}
    });return ready;
  }
  function runtime(report,mixer){
    var sceneIdentity=null,spatialSuspended=false;
    var traffic=w.ZargotaStoryTraffic?w.ZargotaStoryTraffic.create(mixer):null;
    var enabled=false,volume=.6,tracks=new Set(),ambient=null,settings={},memory={inside:{},fired:{}},holder=null,zoneLoops=new Map(),spatialInside={},lastPoint={x:50,y:50},lastFlags={};
    function stop(keepAmbient){tracks.forEach(function(a){if(keepAmbient&&a===ambient)return;if(mixer)mixer.unregister(a);a.pause();a.removeAttribute('src');a.load();});tracks.clear();zoneLoops.clear();if(keepAmbient&&ambient)tracks.add(ambient);else ambient=null;}
    function play(src,loop,gain,key,started,failed){if(!enabled||!src||tracks.size>=16)return null;var a=new Audio(src);a.loop=!!loop;a._storyGain=clamp(gain,0,1,1);a.volume=volume*a._storyGain;tracks.add(a);if(mixer)mixer.register(a,key||'effect',!!key,volume*a._storyGain);a.onended=function(){tracks.delete(a);if(mixer)mixer.unregister(a);};a.onerror=function(){if(!tracks.has(a))return;tracks.delete(a);if(mixer)mixer.unregister(a);if(failed)failed();if(report)report();};var result=a.play();if(result&&result.then)result.then(function(){if(started)started(a);}).catch(function(error){if(!tracks.has(a))return;tracks.delete(a);if(mixer)mixer.unregister(a);if(failed)failed(error);if(error&&error.name==='NotAllowedError')return;if(report)report();});else if(started)started(a);return a;}
    // Optional intro and loop share the same ambience group across title and gameplay scenes.
    var inAmbientLoop=false, resumeAmbientAt=0;
    function syncAmbientLevel(audio,ms){
      const next=settings.ambienceThen;
      let gain=clamp(inAmbientLoop?next?.volume:settings.volume,0,1,1);
      if(next?.sound && !inAmbientLoop && Number.isFinite(audio.duration) && next.fadeOutMs>0){
        const remaining=(audio.duration-audio.currentTime)*1000;
        gain*=clamp(remaining/next.fadeOutMs,0,1,1);
      }
      audio._storyGain=gain;
      if(mixer)mixer.gain(audio,volume*gain,ms);
      else audio.volume=volume*gain;
    }
    function ambience(){
      if(ambient&&(tracks.has(ambient)||ambient.ended))return;
      if(ambient){ambient.pause();if(mixer)mixer.unregister(ambient);ambient=null;}
      if(!enabled)return;
      const next=settings.ambienceThen;
      const audio=play(inAmbientLoop?next?.sound:settings.ambience,inAmbientLoop||settings.ambienceLoop!==false,
        inAmbientLoop?next?.volume:settings.volume,'scene');
      if(!audio)return;
      ambient=audio;
      const offset=resumeAmbientAt||(!inAmbientLoop?clamp(settings.ambienceStart,0,86400,0):0);
      if(offset)try{audio.currentTime=offset;}catch(e){audio.onloadedmetadata=function(){audio.currentTime=offset;};}
      if(!next?.sound)return;
      if(inAmbientLoop){
        audio.volume=0;
        syncAmbientLevel(audio,next.fadeInMs);
        return;
      }
      audio.ontimeupdate=function(){
        if(ambient===audio && next.fadeOutMs && (audio.duration-audio.currentTime)*1000<=next.fadeOutMs)
          syncAmbientLevel(audio,180);
      };
      const cleanup=audio.onended;
      audio.onended=function(){
        cleanup();
        if(ambient!==audio || !enabled || !settings.ambienceThen?.sound)return;
        ambient=null;resumeAmbientAt=0;inAmbientLoop=true;
        ambience();
      };
    }
    function syncSpatial(point,flags){if(traffic)traffic.position(point);lastPoint=point;lastFlags=flags;var seen={};(settings.zones||[]).filter(function(z){return z.spatial&&!z.occlusion;}).forEach(function(z){seen[z.id]=true;var distance=Math.hypot((point.x-z.x)*(settings.boardWidth||24)/100,(point.y-z.y)*(settings.boardHeight||16)/100),radius=Math.max(.25,Number(z.radiusCells)||4),gain=eligible(z,flags)?(z.global?1:Math.pow(Math.max(0,1-distance/radius),clamp(z.attenuation,.1,5,1)))*clamp(z.volume,0,1,1):0,inside=gain>0,before=!!spatialInside[z.id],a=zoneLoops.get(z.id);if(!enabled||spatialSuspended){spatialInside[z.id]=false;if(a)a.pause();return;}if(!z.loop){if(!inside){spatialInside[z.id]=false;if(a){a.pause();tracks.delete(a);if(mixer)mixer.unregister(a);zoneLoops.delete(z.id);}return;}if(!before){var pending={};spatialInside[z.id]=pending;var shot=play(z.sound,false,gain,'zone:'+z.id,function(){if(spatialInside[z.id]===pending)spatialInside[z.id]=true;},function(){if(zoneLoops.get(z.id)===shot)zoneLoops.delete(z.id);if(spatialInside[z.id]===pending)spatialInside[z.id]=false;});if(shot)zoneLoops.set(z.id,shot);else spatialInside[z.id]=false;}else if(a){a._storyGain=gain;if(mixer)mixer.gain(a,volume*gain);else a.volume=volume*gain;}return;}spatialInside[z.id]=inside;if(inside){if(!a){a=play(z.sound,true,gain,'zone:'+z.id);if(a)zoneLoops.set(z.id,a);}else{a._storyGain=gain;if(mixer)mixer.gain(a,volume*gain);else a.volume=volume*gain;if(a.paused){var result=a.play();if(result&&result.catch)result.catch(function(){if(report)report();});}}}else if(a){a.pause();if(z.resume===false)a.currentTime=0;}});Object.keys(spatialInside).forEach(function(id){if(!seen[id])delete spatialInside[id];});}
    function playZone(z){if(z.enabled===false||z.spatial)return;var a=play(z.sound,z.loop,z.volume==null?1:z.volume,z.loop?'zone:'+z.id:null);if(a&&z.loop)zoneLoops.set(z.id,a);}
    function configureScene(value,world,id,flags){var next=value||{},same=id!=null&&id===sceneIdentity,previous=settings,group=String(next.ambienceGroup||"").trim(),keep=!!(enabled&&ambient&&tracks.has(ambient)&&next.ambience&&previous.ambience===next.ambience&&next.ambienceContinue!==false&&group&&group===String(previous.ambienceGroup||"").trim());if(previous.ambience!==next.ambience || (!same && (!group || group!==previous.ambienceGroup || next.ambienceContinue===false))){inAmbientLoop=false;resumeAmbientAt=0;}if(!same){stop(keep);memory={inside:{},fired:{}};spatialInside={};}else{zoneLoops.forEach(function(a,key){var before=(previous.zones||[]).find(function(z){return z.id===key;}),after=(next.zones||[]).find(function(z){return z.id===key;});if(!after||!before||before.sound!==after.sound||after.enabled===false){a.pause();tracks.delete(a);if(mixer)mixer.unregister(a);zoneLoops.delete(key);}});}if(previous.ambience!==next.ambience&&ambient){ambient.pause();tracks.delete(ambient);if(mixer)mixer.unregister(ambient);ambient=null;}settings=next;(next.zones||[]).forEach(function(z){if(z.areaBitmap)w.ZargotaSurfaceZones?.prepare(z.areaBitmap);});sceneIdentity=id;if(holder)holder.remove();holder=render(settings,world);if(traffic)traffic.mount(settings,world,id);if((!same&&!keep)||previous.ambience!==next.ambience)ambience();else if(ambient){ambient.loop=inAmbientLoop||next.ambienceLoop!==false;syncAmbientLevel(ambient);}
      if(!same && next.entryMusic && eligible(next.entryMusic,flags))mixer?.command(next.entryMusic);
    }
    return {getAmbientAudio:function(){return tracks.has(ambient)&&!ambient.ended?ambient:null;},surfaceStep:function(point,world,scene,reduced){w.ZargotaSurfaceZones?.step(settings,lastFlags,point,world,scene,reduced,play);},getVolume:function(){return volume;},suspendSpatial:function(value){spatialSuspended=!!value;syncSpatial(lastPoint,lastFlags);},position:syncSpatial,play:play,playZone:playZone,stop:stop,setSound:function(value){enabled=!!value;if(traffic)traffic.setSound(enabled);if(!enabled){if(settings.ambienceThen && ambient)resumeAmbientAt=Number(ambient.currentTime)||0;stop();}else{ambience();syncSpatial(lastPoint,lastFlags);(settings.zones||[]).forEach(function(z){if(z.loop&&!zoneLoops.has(z.id)&&memory.inside[z.id]&&memory.fired[z.id])playZone(z);});}},setVolume:function(value){volume=clamp(value,0,1,.6);if(traffic)traffic.setVolume(volume);tracks.forEach(function(a){if(mixer)mixer.gain(a,volume*a._storyGain);else a.volume=volume*a._storyGain;});},scene:configureScene,check:function(point,flags,clickId,elapsedMs){syncSpatial(point,flags);zoneLoops.forEach(function(a,id){var z=(settings.zones||[]).find(function(z){return z.id===id;});if(z&&z.spatial)return;if(!z||!contains(z,point)){a.pause();tracks.delete(a);if(mixer)mixer.unregister(a);zoneLoops.delete(id);}});var events=entered(settings.zones,point,memory,flags,clickId);return events.length?events:delayed(settings.zones,point,memory,flags,elapsedMs);},dispose:function(){stop();if(traffic)traffic.dispose();if(holder)holder.remove();holder=null;}};
  }
  // Seeded paths remain stable on redraw. CSS owns playback: no per-frame JS or timers.
  function renderFlies(el,item){
    var seed=2166136261;String(item.id||'flies').split('').forEach(function(c){seed=Math.imul(seed^c.charCodeAt(0),16777619);});
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    var width=clamp(item.size,10,1000,180),height=clamp(item.height,10,1000,110),count=Math.round(clamp(item.count,1,64,20)),speed=clamp(item.speed,.2,3,1),dotSize=clamp(item.dotSize,1,5,2.2);
    el.style.width=width+'px';el.style.height=height+'px';el.style.opacity=clamp(item.opacity,0,1,.85);
    for(var i=0;i<count;i++){
      var dot=document.createElement('i'),points=[],cx=width*(.3+random()*.4),cy=height*(.3+random()*.4),rx=width*(.12+random()*.16),ry=height*(.12+random()*.16),phase=random()*Math.PI*2;
      for(var j=0;j<12;j++){var angle=phase+j*Math.PI*2/12;points.push([cx+Math.cos(angle)*rx*(.35+random()*.65),cy+Math.sin(angle)*ry*(.35+random()*.65)]);}
      var path='M '+points[0].join(' ');
      for(var k=0;k<12;k++){var a=points[(k+11)%12],b=points[k],c=points[(k+1)%12],d=points[(k+2)%12];path+=' C '+[b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1]].map(function(n){return n.toFixed(2);}).join(' ');}
      dot.className='zg-story-fly';dot.style.offsetPath='path("'+path+' Z")';dot.style.width=(dotSize*(.7+random()*.5))+'px';dot.style.height=(dotSize*(.6+random()*.3))+'px';dot.style.setProperty('--fly-period',((2.4+random()*3.8)/speed)+'s');dot.style.animationDelay=(-random()*12)+'s';dot.style.opacity=.55+random()*.45;el.appendChild(dot);
    }
  }
  // Small independent disturbances, separated by quiet intervals; no rain or splashes.
  function renderRipples(el,item){
    var seed=2166136261;String(item.id||'ripples').split('').forEach(function(c){seed=Math.imul(seed^c.charCodeAt(0),16777619);});
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    var width=clamp(item.size,20,2400,320),height=clamp(item.height,20,1600,180),count=Math.round(clamp(item.count,1,12,3)),diameter=clamp(item.rippleSize,12,240,80),flat=clamp(item.flatness,.2,1,.45),period=clamp(item.duration,4,40,12);
    el.style.width=width+'px';el.style.height=height+'px';el.style.opacity=clamp(item.opacity,0,1,.48);
    el.style.transform='translate(-50%,-50%) rotate('+clamp(item.rotation,-360,360,0)+'deg)';
    for(var i=0;i<count;i++){
      var spot=document.createElement('span'),size=Math.min(diameter*(.7+random()*.3),width*.8,height*.8/flat),h=size*flat;
      spot.className='zg-story-ripple-source';spot.style.width=size+'px';spot.style.height=h+'px';spot.style.left=(size/2+random()*(width-size))+'px';spot.style.top=(h/2+random()*(height-h))+'px';
      var cycle=period*(.8+random()*.4),phase=random()*cycle;
      for(var k=0;k<3;k++){var ring=document.createElement('i');ring.className='zg-story-ripple-ring';ring.style.animationDuration=cycle+'s';ring.style.animationDelay=(-phase+k*.32)+'s';spot.appendChild(ring);}
      el.appendChild(spot);
    }
  }
  // Shared presets drive both the palette and renderer. Seeded motion survives editor redraws.
  var naturePresets=[
    {kind:'fallingLeaves',name:'Падающие листья',nameUk:'Опале листя в повітрі',size:480,height:360,count:9,particleSize:9,speed:1,opacity:.8},
    {kind:'groundLeaves',name:'Листья по земле',nameUk:'Листя по землі',size:480,height:180,count:7,particleSize:9,speed:1,opacity:.8},
    {kind:'swampMist',name:'Низкая болотная дымка',nameUk:'Низький болотний серпанок',size:600,height:220,count:5,particleSize:100,speed:1,opacity:.22},
    {kind:'worms',name:'Ползающие черви',nameUk:'Повзучі черв’яки',size:260,height:160,count:4,particleSize:14,speed:1,opacity:.85},
    {kind:'beetles',name:'Ползающие жуки',nameUk:'Повзучі жуки',size:260,height:160,count:5,particleSize:6,speed:1,opacity:.9},
    {kind:'reedFluff',name:'Пух камыша на ветру',nameUk:'Пух очерету на вітрі',size:360,height:180,count:6,particleSize:5,speed:1,opacity:.45,ambient:true,countMax:24,particleMin:2,particleMax:16},
    {kind:'waterBubbles',name:'Пузырьки на воде',nameUk:'Бульбашки на воді',size:240,height:140,count:3,particleSize:10,speed:1,opacity:.45,ambient:true,countMax:12,particleMin:4,particleMax:28},
    {kind:'gnats',name:'Мошки над водой',nameUk:'Мошки над водою',size:180,height:110,count:9,particleSize:3,speed:1,opacity:.55,ambient:true,countMax:24,particleMin:1,particleMax:6},
    {kind:'roofDrips',name:'Капли с крыши',nameUk:'Краплі з даху',size:160,height:180,count:3,particleSize:5,speed:1,opacity:.45,ambient:true,countMax:12,particleMin:2,particleMax:12},
    {kind:'hearthSmoke',name:'Тонкий печной дым',nameUk:'Тонкий пічний дим',size:160,height:260,count:4,particleSize:48,speed:1,opacity:.2,ambient:true,countMax:8,particleMin:16,particleMax:120}
  ];
  function naturePreset(kind){return naturePresets.find(function(p){return p.kind===kind;});}
  function natureLimits(kind){var p=naturePreset(kind)||{},mist=kind==='swampMist';return {countMax:p.countMax||(mist?12:32),particleMin:p.particleMin||(mist?40:3),particleMax:p.particleMax||(mist?240:32)};}
  // Sparse local ambience uses only seeded transforms/opacity; no timers or canvas per area.
  function renderAmbientNature(el,item,random,width,height,count,size,speed){
    for(var i=0;i<count;i++){
      var mover=document.createElement('span'),body=document.createElement('i'),kind=item.kind,
        period=(kind==='reedFluff'?18+random()*12:kind==='waterBubbles'?8+random()*7:kind==='gnats'?10+random()*9:kind==='roofDrips'?6+random()*7:12+random()*8)/speed,
        diameter=Math.min(size*(.75+random()*.5),width*.35,height*.35),phase=-random()*period;
      mover.className='zg-nature-particle zg-ambient-particle';body.className='zg-nature-body';
      mover.style.setProperty('--ambient-period',period+'s');mover.style.setProperty('--ambient-delay',phase+'s');
      mover.style.setProperty('--particle-alpha',(.6+random()*.4).toFixed(3));
      mover.style.animationDuration=period+'s';mover.style.animationDelay=phase+'s';
      body.style.width=diameter+'px';body.style.height=diameter+'px';
      if(kind==='reedFluff'||kind==='gnats'){
        // Waypoints remain inside the rectangle even at the smallest supported size.
        var margin=diameter*1.4,spanX=Math.max(0,width-margin*2),spanY=Math.max(0,height-margin*2),cx=.25+random()*.5,cy=.25+random()*.5;
        for(var point=0;point<5;point++){
          var px,py;
          if(kind==='reedFluff'){px=.05+point*.225;py=.15+random()*.7;}
          else{var angle=point*Math.PI/2,rx=.1+random()*.15,ry=.12+random()*.16;px=cx+Math.cos(angle)*rx;py=cy+Math.sin(angle)*ry;}
          mover.style.setProperty('--p'+point+'x',(margin+spanX*Math.max(0,Math.min(1,px))).toFixed(2)+'px');
          mover.style.setProperty('--p'+point+'y',(margin+spanY*Math.max(0,Math.min(1,py))).toFixed(2)+'px');
        }
        body.style.setProperty('--wobble',(3+random()*3)/speed+'s');
      }else if(kind==='hearthSmoke'){
        mover.style.left=(35+random()*30)+'%';mover.style.top='87%';
        mover.style.setProperty('--smoke-rise',(-height*.76).toFixed(2)+'px');
        mover.style.setProperty('--smoke-drift',((random()-.5)*width*.35).toFixed(2)+'px');
        mover.style.setProperty('--smoke-turn',((random()-.5)*35).toFixed(2)+'deg');
        body.style.height=diameter*1.8+'px';
      }else{
        mover.style.left=(10+random()*80)+'%';mover.style.top=(kind==='roofDrips'?3:15+random()*65)+'%';
        var ring=document.createElement('b');ring.className='zg-ambient-ring';mover.appendChild(ring);
        mover.style.setProperty('--ring-size',diameter*(kind==='roofDrips'?2.5:2)+'px');
        mover.style.setProperty('--drop-distance',(height*(.7+random()*.15)).toFixed(2)+'px');
      }
      mover.appendChild(body);el.appendChild(mover);
    }
  }
  function renderNature(el,item){
    var preset=naturePreset(item.kind),limits=natureLimits(item.kind),seed=2166136261;
    String(item.id||item.kind).split('').forEach(function(c){seed=Math.imul(seed^c.charCodeAt(0),16777619);});
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    var width=clamp(item.size,20,2400,preset.size),height=clamp(item.height,20,1600,preset.height),
      mist=item.kind==='swampMist',fall=item.kind==='fallingLeaves',ground=item.kind==='groundLeaves',
      count=Math.round(clamp(item.count,1,limits.countMax,preset.count)),speed=clamp(item.speed,.2,3,1),
      size=clamp(item.particleSize,limits.particleMin,limits.particleMax,preset.particleSize);
    el.classList.add('zg-nature-area');el.style.width=width+'px';el.style.height=height+'px';
    el.style.opacity=clamp(item.opacity,0,1,preset.opacity);
    el.style.transform='translate(-50%,-50%) rotate('+clamp(item.rotation,-360,360,0)+'deg)';
    if(preset.ambient){renderAmbientNature(el,item,random,width,height,count,size,speed);return;}
    if(mist){
      // Percentage geometry scales continuously with the editor's live bounds.
      // The PNG already has soft alpha edges; no second mask/blur is needed.
      for(var m=0;m<count;m++){
        var cloud=document.createElement('span'),texture=document.createElement('i');
        var cloudWidth=clamp(size/100*.72,.28,.82)*(.92+random()*.08),cloudHeight=clamp(size/100*.7,.3,.82)*(.9+random()*.1);
        var duration=(30+random()*24)/speed;
        cloud.className='zg-nature-particle';texture.className='zg-nature-body';
        cloud.style.width=(cloudWidth*100)+'%';cloud.style.height=(cloudHeight*100)+'%';
        cloud.style.left=((1-cloudWidth)*50+(random()-.5)*4)+'%';
        cloud.style.top=((1-cloudHeight)*50+(random()-.5)*6)+'%';
        // Rebuilding an inspector preview must not restart the drift phase.
        cloud.style.animationDuration=duration+'s';cloud.style.animationDelay=(-random()*duration*2-(w.performance?w.performance.now()/1000:0))+'s';
        cloud.appendChild(texture);el.appendChild(cloud);
      }
      return;
    }
    for(var i=0;i<count;i++){
      var mover=document.createElement('span'),body=document.createElement('i'),period=(mist?30+random()*24:fall?12+random()*12:ground?15+random()*13:22+random()*24)/speed;
      mover.className='zg-nature-particle';body.className='zg-nature-body';
      mover.style.animationDuration=period+'s';mover.style.animationDelay=(-random()*period)+'s';
      mover.style.setProperty('--travel-period',mover.style.animationDuration);mover.style.setProperty('--travel-delay',mover.style.animationDelay);
      body.style.setProperty('--wobble',(2+random()*3)/speed+'s');if(!ground)body.style.animationDelay=(-random()*5)+'s';
      var length=size*(.7+random()*.6);body.style.width=length+'px';body.style.height=(mist?length*.3:item.kind==='worms'?length*.2:length*.55)+'px';
      {
        var x=width*(.1+random()*.65),y=height*(.15+random()*.7),path;
        if(fall){path='M '+x+' -16 C '+(x-width*.23)+' '+height*.18+' '+(x+width*.25)+' '+height*.35+' '+x+' '+height*.48+' S '+(x-width*.2)+' '+height*.78+' '+(x+width*.13)+' '+(height+16);}
        else if(ground){path='M '+width*.06+' '+y+' C '+width*.25+' '+(y-height*.22)+' '+width*.48+' '+(y+height*.2)+' '+width*.6+' '+y+' S '+width*.78+' '+(y-height*.16)+' '+width*.94+' '+y;}
        else {path='M '+x+' '+y+' C '+width*.12+' '+height*.15+' '+width*.88+' '+height*.12+' '+width*.8+' '+height*.55+' S '+width*.2+' '+height*.9+' '+width*.15+' '+height*.65+' S '+width*.4+' '+height*.3+' '+x+' '+y+' Z';}
        mover.style.offsetPath='path("'+path+'")';
        if(fall||ground)body.style.background=['#95502e','#ad6339','#6e422c','#805136'][Math.floor(random()*4)];
        if(item.kind==='worms')for(var segment=0;segment<5;segment++){var link=document.createElement('b');link.style.left=segment*19+'%';link.style.animationDelay=(-segment*.18)+'s';body.appendChild(link);}
      }
      mover.appendChild(body);el.appendChild(mover);
    }
  }
  function rustlingShrub(item){
    const group=document.createElement('div'), canopy=document.createElement('div');
    group.className='zg-story-rustling-shrub';group.dataset.effectId=item.id;
    const width=clamp(item.widthPercent,.5,99,5),height=clamp(item.heightPercent,.5,99,15);
    const x=clamp(item.x,0,100-width,0),y=clamp(item.y,0,100-height,0);
    group.style.cssText='left:'+x+'%;top:'+y+'%;width:'+width+'%;height:'+height+'%';
    canopy.className='zg-story-shrub-crop';
    canopy.style.backgroundImage='url('+JSON.stringify(item.image)+')';
    canopy.style.backgroundSize=(10000/width)+'% '+(10000/height)+'%';
    canopy.style.backgroundPosition=(100*x/(100-width))+'% '+(100*y/(100-height))+'%';
    canopy.style.clipPath=item.silhouette;group.append(canopy);
    let seed=Array.from(item.id||'shrub').reduce((value,c)=>Math.imul(value^c.charCodeAt(0),16777619),2166136261);
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    for(let index=0;index<9;index++){
      const leaf=document.createElement('i');leaf.className='zg-story-shrub-leaf';
      leaf.style.left=(23+random()*46)+'%';leaf.style.top=(30+random()*38)+'%';
      leaf.style.setProperty('--leaf-x',(21+random()*40)+'px');
      leaf.style.setProperty('--leaf-y',(17+random()*35)+'px');
      leaf.style.setProperty('--leaf-turn',(90+random()*150)+'deg');
      leaf.style.setProperty('--leaf-size',(4+random()*4)+'px');
      leaf.style.setProperty('--leaf-delay',(index<6?random()*.45:3.6+random()*.35)+'s');
      leaf.style.setProperty('--leaf-hue',Math.round(46+random()*24));
      group.append(leaf);
    }
    return group;
  }
  function render(settings,world){
    var host=document.createElement('div');host.className='zg-story-environment';host.setAttribute('aria-hidden','true');world.appendChild(host);
    var defaultImages={fire:'assets/stories/animations/fire-overlay-v2.png',lamp:'assets/stories/animations/lamp-glow-v2.png',water:'assets/stories/animations/water-current-v1.png'};
    (settings.decorations||[]).filter(function(i){return i.enabled!==false;}).slice(0,60).forEach(function(item){
      if(item.kind==='rustlingShrub' && item.image){host.append(rustlingShrub(item));return;}
      var el=document.createElement('div'),kind=(['cloud','fire','lamp','water','flies','ripples'].indexOf(item.kind)>=0||naturePreset(item.kind))?item.kind:'cloud',lightKind=kind==='fire'||kind==='lamp',water=kind==='water',surf=water&&item.waterMode==='surf';
      el.className='zg-story-decoration is-'+kind+(water?(surf?' is-surf':' is-current'):'');el.setAttribute('data-effect-id',item.id||'');
      el.style.left=clamp(item.x,0,100,50)+'%';el.style.top=clamp(item.y,0,100,50)+'%';el.style.width=clamp(item.size,10,water?2400:1000,water?360:180)+'px';el.style.height=water?clamp(item.height,10,1600,180)+'px':el.style.width;
      el.style.setProperty('--texture-opacity',clamp(item.opacity,0,1,lightKind?1:.5));el.style.setProperty('--light-opacity',clamp(item.lightOpacity,0,1,kind==='fire'?.62:.52));
      el.style.setProperty('--drift',clamp(item.drift,0,150,water?18:20)+'px');
      var period=clamp(item.duration,.3,120,water?6:kind==='fire'?.9:kind==='lamp'?2.8:16);
      el.style.setProperty('--period',period+'s');el.style.setProperty('--half-period',(-period/2)+'s');
      if(water)el.style.transform='translate(-50%,-50%) rotate('+clamp(item.rotation,-360,360,0)+'deg)';
      if(water&&item.waterMask&&item.waterMask.data){
        el.classList.add('has-water-mask');
        el.style.width=clamp(item.size,1,16000,360)+'px';el.style.height=clamp(item.height,1,16000,180)+'px';
        el.style.maskImage=el.style.webkitMaskImage='url("data:image/png;base64,'+item.waterMask.data+'")';
        el.style.maskSize=el.style.webkitMaskSize='100% 100%';
        el.style.maskRepeat=el.style.webkitMaskRepeat='no-repeat';
      }
      if(lightKind&&item.lightEnabled!==false){var light=document.createElement('span');light.className='zg-story-effect-light';el.appendChild(light);}
      if(naturePreset(kind)){renderNature(el,item);host.appendChild(el);return;}
      if(surf&&item.waterMask&&w.ZargotaSurfFoam){host.appendChild(el);if(item.showTexture!==false)w.ZargotaSurfFoam.render(el,item);return;}
      if(kind==='flies'){renderFlies(el,item);host.appendChild(el);return;}
      if(kind==='ripples'){renderRipples(el,item);host.appendChild(el);return;}
      if(item.showTexture!==false){
        if(lightKind||water||item.image){
          for(var layer=0;layer<(water?2:1);layer++){
            var masked=water&&item.waterMask&&item.waterMask.data;
            var img=document.createElement(masked?'span':'img');img.className='zg-story-effect-texture'+(layer?' is-second':'');
            var source=item.image||(surf?'assets/stories/animations/water-surf-v1.png':defaultImages[kind]);
            if(masked)img.style.backgroundImage='url('+JSON.stringify(source)+')';else{img.src=source;img.alt='';img.draggable=false;}el.appendChild(img);
          }
        }else{var texture=document.createElement('i');texture.className='zg-story-effect-texture';el.appendChild(texture);}
      }
      host.appendChild(el);
    });
    if(settings.rain){var rain=document.createElement('div');rain.className='zg-story-rain';rain.style.opacity=clamp(settings.rain,0,1,.3);host.appendChild(rain);}
    if(settings.fog){var fog=document.createElement('div');fog.className='zg-story-fog';fog.style.opacity=clamp(settings.fog,0,1,.3);host.appendChild(fog);}
    return host;
  }
  w.ZargotaStoryEnvironment={naturePresets:naturePresets,naturePreset:naturePreset,natureLimits:natureLimits,create:runtime,entered:entered,delayed:delayed,render:render,blockedZone:blockedZone,contains:contains};
})(window);
