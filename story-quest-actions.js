(function(w){
 'use strict';
 function list(q){return q.actions|| (q.reveal?[Object.assign({type:'reveal',actionId:'legacy-reveal'},q.reveal)]:[]);}
 function key(a){return JSON.stringify([a.sceneId||'',a.kind||'tokens',a.id]);}
 function apply(scene,sceneId,state){var copy=JSON.parse(JSON.stringify(scene));Object.values(state.actionObjects||{}).forEach(function(p){if(p.sceneId!==sceneId)return;var group=p.kind==='layers'?(copy.layers=copy.layers||[]):p.kind==='tokens'?(copy.tokens=copy.tokens||[]):((copy.story=copy.story||{})[p.kind]=copy.story[p.kind]||[]),item=group.find(function(i){return i.id===p.id;});if(!item&&p.spawn){item={id:p.id};group.push(item);}if(item)Object.assign(item,p.values);});return copy;}
 function run(actions,ctx,done){var stopped=false,index=0,timer,cleanups=[],heroMove=null;
  function stop(){if(stopped)return;stopped=true;clearTimeout(timer);w.ZargotaStorySequence.cancel();if(heroMove){syncHeroPosition(heroMove.action,heroMove.token);heroMove=null;}cleanups.forEach(function(fn){fn();});}
  function patch(a,values,spawn){ctx.state.actionObjects=ctx.state.actionObjects||{};var k=key(a),old=ctx.state.actionObjects[k];ctx.state.actionObjects[k]={sceneId:a.sceneId||'',kind:a.kind||'tokens',id:a.id,spawn:spawn||old&&old.spawn,values:Object.assign({},old&&old.values,values)};}
  // The player renders its hero from live position, not from the quest overlay.
  function isLiveHero(a){return !!ctx.heroTokenId&&a.id===ctx.heroTokenId&&(a.kind||'tokens')==='tokens'&&a.sceneId===ctx.sceneId()&&typeof ctx.updatePosition==='function';}
  function syncHeroPosition(a,token){if(!isLiveHero(a)||!token||!Number.isFinite(token.x)||!Number.isFinite(token.y))return;patch(a,{x:token.x,y:token.y,visible:token.visible});ctx.updatePosition({x:token.x,y:token.y});}
  function tossPaper(action){
   const token=Array.from(ctx.world()?.querySelectorAll('[data-token-id]')||[]).find(el=>el.dataset.tokenId===action.id);
   const paper=token?.querySelector('img');
   if(!paper){next();return;}
   token.classList.add('is-arriving');
   paper.style.visibility='hidden';
   function arrive(){
    if(stopped)return;
    const bounds=paper.getBoundingClientRect();
    paper.style.visibility='';
    const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration=reduced?360:1100;
    const start=-100*bounds.right/Math.max(1,bounds.width)-40;
    const flight=paper.animate(reduced?[{opacity:0},{opacity:1}]:[
     {offset:0,transform:'translate('+start+'%,-210%) rotate(-210deg)',easing:'ease-in'},
     {offset:.50,transform:'translate(-115%,0) rotate(-65deg)',easing:'ease-out'},
     {offset:.65,transform:'translate(-65%,-61%) rotate(-38deg)',easing:'ease-in'},
     {offset:.83,transform:'translate(-18%,0) rotate(-9deg)',easing:'ease-out'},
     {offset:1,transform:'translate(0,0) rotate(0)'}
    ],{duration:duration});
    let timers=[];
    flight.ready.then(function(){
     if(stopped)return;
     timers=[.50,.83].map((at,i)=>setTimeout(()=>ctx.sound(action.sound,i?.36:.62),Math.max(0,duration*at-flight.currentTime)));
    },function(){});
    cleanups.push(function(){timers.forEach(clearTimeout);flight.cancel();});
    flight.onfinish=function(){token.classList.remove('is-arriving');next();};
   }
   paper.decode().then(arrive,arrive);
  }
  function next(){if(stopped)return;var a=actions[index++];if(!a){done();return;}if(a.enabled===false){next();return;}
   if(a.type==='coachForestRide' || a.type==='coachStop'){
    if(typeof ctx[a.type]!=='function'){next();return;}
    const cancel=a.type==='coachStop'?ctx.coachStop(next):ctx.coachForestRide(a.rideStages || Math.max(1,Number(a.durationMs)||11000),next);
    if(cancel)cleanups.push(cancel);
    return;
   }
   if(a.type==='inspectTravelMap'){if(ctx.inspectTravelMap){var closeMap=ctx.inspectTravelMap(a.itemId,next);if(closeMap)cleanups.push(closeMap);}else next();return;}
   if(a.type==='giveItem'){var reward=ctx.giveItem&&ctx.giveItem(a.itemId,a.qty,a.equip,a.actionId,a.updateExisting);if(a.showPickup&&reward&&reward.received&&ctx.presentItem){var dismiss=ctx.presentItem(reward,a,next);if(dismiss)cleanups.push(dismiss);}else next();return;}
   if(a.type==='timeline'){if(ctx.timeline){var cancelTimeline=ctx.timeline(a.timelineId,next);if(cancelTimeline)cleanups.push(cancelTimeline);}else next();return;}
   if(a.type==='travel'){var travel=ctx.travel||(w.ZargotaStoryPlayer&&w.ZargotaStoryPlayer.travel);if(travel&&a.sceneId)travel(a.sceneId,next);else next();return;}
   if(a.type==='music'){if(ctx.music)ctx.music(a.musicEvent);next();return;}
   if(a.type==='sound'){
    const audio=a.sound && ctx.sound(a.sound);
    if(audio?.pause)cleanups.push(()=>audio.pause());
    const maxWait=Math.min(60000,Number(a.waitForEndMs)||0);
    if(maxWait>0 && audio?.addEventListener && !audio.ended && !audio.error){
     // A scene change disposes its sounds. Wait for this cue to finish, including decode time.
     const timeout=setTimeout(finish,maxWait);
     function detach(){
      clearTimeout(timeout);
      audio.removeEventListener('ended',finish);
      audio.removeEventListener('error',finish);
     }
     function finish(){detach();next();}
     audio.addEventListener('ended',finish);
     audio.addEventListener('error',finish);
     cleanups.push(detach);
    }else next();
    return;
   }
   if(a.type==='fx'){cleanups.push(w.ZargotaStoryScreenFx.run(ctx.root,{screenFx:a.screenFx||{type:'damage',intensity:.55,durationMs:1800}}));timer=setTimeout(next,Math.max(300,Number(a.screenFx&&a.screenFx.durationMs)||1800));return;}
   if(a.type==='projectile'){
    var world=ctx.world(),origin=ctx.position(),record=ctx.records.find(function(r){return r.id===ctx.sceneId();}),target=(ctx.view(record).tokens||[]).find(function(t){return t.id===a.targetId;});
    if(!world||!origin||!target){next();return;}
    var pebble=document.createElement('span'),x=target.x+(Number(a.offsetX)||0),y=target.y+(Number(a.offsetY)||0),duration=Math.max(200,Number(a.durationMs)||850);
    pebble.style.cssText='position:absolute;width:18px;height:14px;border-radius:48%;background:radial-gradient(ellipse at 30% 20%,#c8bc99,#665b45 70%);box-shadow:0 4px 5px #0008;z-index:80;pointer-events:none';world.appendChild(pebble);
    var flight=pebble.animate([{left:origin.x+'%',top:origin.y+'%',transform:'translate(-50%,-50%)'},{left:(origin.x+x)/2+'%',top:((origin.y+y)/2-8)+'%',transform:'translate(-50%,-50%) rotate(140deg)'},{left:x+'%',top:y+'%',transform:'translate(-50%,-50%) rotate(280deg)'}],{duration:duration,fill:'forwards',easing:'ease-in'});
    cleanups.push(function(){flight.cancel();pebble.remove();});timer=setTimeout(function(){pebble.remove();next();},duration+180);return;
   }
   if(a.type==='wait'){timer=setTimeout(next,Math.max(0,Number(a.durationMs)||0));return;}
if(a.type==='follow'||a.type==='unfollow'){ctx.state.followers=ctx.state.followers||{};if(a.type==='unfollow'){var f=ctx.state.followers[a.id];if(f)patch(Object.assign({},a,{sceneId:f.sceneId,kind:'tokens'}),Object.assign({},f.token,f.position,{visible:true,enabled:true,hidden:false,opacity:1}),true);delete ctx.state.followers[a.id];}else{var r=ctx.records.find(function(r){return r.id===a.sceneId;}),v=r?ctx.view(r):{tokens:[]},actor=(v.tokens||[]).find(function(t){return t.id===a.id;});if(actor)ctx.state.followers[a.id]={pending:actor.hidden===true||actor.visible===false,scope:a.followScope||'all',originSceneId:a.sceneId,sceneIds:a.followSceneIds||[],token:JSON.parse(JSON.stringify(actor)),gapCells:Math.max(.5,Number(a.gapCells)||1.2),sceneId:a.sceneId,position:{x:actor.x,y:actor.y},trail:[{x:actor.x,y:actor.y}]};}ctx.redraw();next();return;}
   if(a.type==='spawn'){
    const arriving=a.arrival==='paperToss' && a.sceneId===ctx.sceneId() && !ctx.state.actionObjects?.[key(a)]?.spawn;
    patch(a,Object.assign({},a.object,{id:a.id,enabled:true,visible:true,hidden:false}),true);
    if(arriving){ctx.redraw();tossPaper(a);return;}
   }
   if(a.type==='reveal'){var source=ctx.records.find(function(r){return r.id===a.sceneId;}),base=source&&source.scene,group=base&&(a.kind==='layers'?base.layers:a.kind==='tokens'?base.tokens:(base.story||{})[a.kind]),original=(group||[]).find(function(o){return o.id===a.id;});patch(a,{visible:true,enabled:true,hidden:false,opacity:original&&original.opacity!=null?original.opacity:1});}
   if(a.type==='hide'){
    const hide=()=>patch(a,{visible:false,markerVisible:false,opacity:0});
    if(a.departure==='coachDoor' && ctx.passengerExit && a.sceneId===ctx.sceneId()){
     const dismiss=ctx.passengerExit(a,()=>{hide();ctx.redraw();},next);
     if(dismiss)cleanups.push(dismiss);
     return;
    }
    hide();
   }
   if(a.type==='enable'||a.type==='disable')patch(a,{enabled:a.type==='enable'});
   if(a.type==='move'){
    var record=ctx.records.find(function(r){return r.id===a.sceneId;}),view=ctx.view(record),token=(view.tokens||[]).find(function(t){return t.id===a.id;}),points=a.toHero?[[ctx.position().x,ctx.position().y]]:a.points||[];
    if(!token){next();return;}
    var live=isLiveHero(a)&&typeof ctx.position==='function'?ctx.position():null;
    patch(a,Object.assign({visible:true,enabled:true},live&&Number.isFinite(live.x)&&Number.isFinite(live.y)?{x:live.x,y:live.y}:{}));ctx.redraw();
    if(a.sceneId===ctx.sceneId()){
     view=ctx.view(record);var movingToken=(view.tokens||[]).find(function(t){return t.id===a.id;});
     if(isLiveHero(a))heroMove={action:a,token:movingToken};
     w.ZargotaStorySequence.run([{tokenId:a.id,points:points,durationMs:a.durationMs||2400,hide:a.hide,arrival:a.arrival}],view,ctx.world(),function(){if(stopped)return;var moved=view.tokens.find(function(t){return t.id===a.id;});if(moved){patch(a,{x:moved.x,y:moved.y,visible:moved.visible});syncHeroPosition(a,moved);}heroMove=null;ctx.redraw();next();});return;
    }
    if(points.length)patch(a,{x:points[points.length-1][0],y:points[points.length-1][1],visible:!a.hide});
   }
   ctx.redraw();next();
  }next();return stop;
 }
 w.ZargotaStoryQuestActions={list:list,apply:apply,run:run};
})(window);
