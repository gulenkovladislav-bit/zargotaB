(function(w){
 'use strict';
 // Scene pacing is saved independently of the apparition's visual phase.
 function create(cfg,saved,ctx){
  if(cfg.direction==='rest-only')return restOnly(cfg,saved,ctx);
  if(cfg.direction==='foraging')return foraging(cfg,saved,ctx);
  const state=saved&&saved.version===1?saved:{version:1,stage:0,age:0,looked:false,stepPlayed:false,reactionStarted:false,unlocked:false};
  if(state.stage===2&&!ctx.completed?.()[cfg.revealNodeId])state.reactionStarted=false;
  let stoppedFor=0,wasMoving=false;
  function advance(stage){state.stage=stage;state.age=0;if(stage===3){state.unlocked=true;ctx.flag?.(cfg.readyFlag);}}
  function count(){const done=ctx.completed?.()||{},flags=ctx.flags?.()||{};return (cfg.activities||[]).filter(a=>a.dialogue?done[a.dialogue]:flags[a.flag]).length+(state.looked?1:0);}
  function tick(dt,view){
   state.age+=dt;if(state.stepPlayed)state.stepAge=(state.stepAge??10)+dt;
   if(view.moving){stoppedFor=0;wasMoving=true;}else stoppedFor+=dt;
   if(state.stage===0&&state.age>=(cfg.calmSeconds||25)&&(count()>=1||state.age>=(cfg.calmFallbackSeconds||60)))advance(1);
   else if(state.stage===1&&state.age>=(cfg.uneaseSeconds||22)&&(count()>=2||state.age>=(cfg.uneaseFallbackSeconds||45)))advance(2);
   if(state.stage>=1&&!state.stepPlayed&&!view.modal&&((stoppedFor>.8&&(wasMoving||state.age>8))||state.stage===2)){
    state.stepPlayed=true;state.stepAge=0;ctx.cue?.(cfg.stepSound,.34);
   }
   if(state.stage===2&&state.age>=(cfg.revealSeconds||10)&&(state.stepAge??10)>=.7&&!view.modal){
    if(!state.reactionStarted){
     if(ctx.dialogue(cfg.revealNodeId)){state.reactionStarted=true;ctx.cue?.(cfg.breathSound,.18);}
     else if(ctx.hasDialogue?.(cfg.revealNodeId)===false)advance(3);
    }else if(ctx.completed?.()[cfg.revealNodeId])advance(3);
   }
   if(state.unlocked)ctx.flag?.(cfg.readyFlag);
  }
  function mix(){
   if(state.stage===0)return {whisper:0,background:1,darkness:0};
   const q=Math.min(1,state.age/16);
   if(state.stage===1)return {whisper:.018*q,background:1-.94*q,darkness:.13*q};
   return {whisper:state.stage===3?.055:.018+.037*Math.min(1,state.age/10),background:.06,darkness:state.stage===3?.25:.13+.12*Math.min(1,state.age/10)};
  }
  return {state,tick,mix,looked:()=>{state.looked=true;},visible:()=>state.stage>=2,unlocked:()=>state.unlocked,
   requestDeparture:function(){if(state.unlocked)return true;ctx.dialogue(cfg.blockedNodeId,true);return false;},
   depart:function(){if(state.unlocked){ctx.flag?.(cfg.leftFlag);ctx.flag?.(cfg.survivedFlag);}}};
 }
 // This version ends at the child's quiet observation. It deliberately does
 // not inherit readiness or apparition progress from the discarded encounter.
 function restOnly(cfg,saved,ctx){
  const state=saved?.version===3&&saved.direction==='rest-only'?saved:{version:3,direction:'rest-only',stage:0,age:0,reactionStarted:false,unlocked:false};
  if(!state.unlocked&&!ctx.completed?.()[cfg.lateNodeId])state.reactionStarted=false;
  function unlock(){state.stage=1;state.unlocked=true;ctx.flag?.(cfg.readyFlag);}
  function tick(dt,view){
   if(view?.modal)return;
   if(state.unlocked){ctx.flag?.(cfg.readyFlag);return;}
   state.age+=Math.max(0,Number(dt)||0);
   if(state.age<Math.max(0,Number(cfg.calmSeconds??20)))return;
   if(ctx.completed?.()[cfg.lateNodeId]){unlock();return;}
   if(!cfg.lateNodeId||ctx.hasDialogue?.(cfg.lateNodeId)===false){unlock();return;}
   if(!state.reactionStarted&&ctx.dialogue(cfg.lateNodeId))state.reactionStarted=true;
  }
  return {state,tick,mix:()=>({whisper:0,background:1,darkness:0}),looked:()=>{},visible:()=>false,unlocked:()=>state.unlocked,
   requestDeparture:()=>{if(state.unlocked)return true;if(!state.reactionStarted)ctx.dialogue(cfg.blockedNodeId,true);return false;},
   depart:()=>{if(state.unlocked)ctx.flag?.(cfg.leftFlag);}};
 }
 // The practical task earns a pause; the second sighting, not a countdown,
 // explains why the child abandons it. Timers are only fallbacks for idle/no-tool play.
 function foraging(cfg,saved,ctx){
  const state=saved?.version===2?saved:{version:2,stage:saved?.unlocked?3:0,age:0,looked:false,stepPlayed:false,shiftRequested:false,shifted:false,shiftVisibleSeconds:0,reactionStarted:false,unlocked:!!saved?.unlocked};
  if(!state.unlocked&&!ctx.completed?.()[cfg.revealNodeId])state.reactionStarted=false;
  let stoppedFor=0;
  function activity(){const done=ctx.completed?.()||{},flags=ctx.flags?.()||{};return (cfg.activities||[]).filter(a=>a.dialogue?done[a.dialogue]:flags[a.flag]).length;}
  function worked(){const flags=ctx.flags?.()||{};return (cfg.activities||[]).some(a=>a.flag&&flags[a.flag]);}
  function advance(stage){state.stage=stage;state.age=0;state.activityAtStage=activity();state.walkedSeconds=0;if(stage===3){state.unlocked=true;ctx.flag?.(cfg.readyFlag);}}
  function tick(dt,view){
   state.age+=dt;stoppedFor=view.moving?0:stoppedFor+dt;
   if(state.stage>0)state.atmosphereAge=(state.atmosphereAge||0)+dt;
   if(view.moving)state.walkedSeconds=(state.walkedSeconds||0)+dt;
   if(state.stepPlayed)state.stepAge=(state.stepAge||0)+dt;
   if(state.stage===0&&(worked()||(state.age>=(cfg.calmSeconds||18)&&activity()>=2)||state.age>=(cfg.calmFallbackSeconds||65)))advance(1);
   if(state.stage===1){
    if(!state.stepPlayed&&!view.modal&&state.age>=2&&(stoppedFor>=1||state.age>=10)){
     state.stepPlayed=true;state.stepAge=0;ctx.cue?.(worked()?cfg.scrapeSound||cfg.stepSound:cfg.stepSound,.28);
    }
    if(state.stepPlayed&&state.stepAge>=8&&state.age>=(cfg.uneaseSeconds||13))advance(2);
   }
   if(state.stage===2){
    if(!state.shifted&&!state.shiftRequested&&state.age>=8&&!view.modal&&(activity()>(state.activityAtStage||0)||(state.walkedSeconds||0)>=4||state.age>=22))state.shiftRequested=true;
    if(state.shifted&&view.visible>.65&&!view.modal)state.shiftVisibleSeconds+=dt;
    const ready=state.shiftVisibleSeconds>=5;
    if(ready&&!view.modal){
     if(ctx.completed?.()[cfg.revealNodeId])advance(3);
     else if(!state.reactionStarted){
      if(ctx.dialogue(cfg.revealNodeId)){state.reactionStarted=true;ctx.cue?.(cfg.breathSound,.16);}
      else if(ctx.hasDialogue?.(cfg.revealNodeId)===false)advance(3);
     }
    }
   }
   if(state.unlocked)ctx.flag?.(cfg.readyFlag);
  }
  function mix(){if(state.stage===0)return {whisper:0,background:1,darkness:0};const q=state.unlocked?1:Math.min(1,(state.atmosphereAge||0)/20);return {whisper:0,background:1-.92*q,darkness:.2*q};}
  return {state,tick,mix,looked:()=>{state.looked=true;},visible:()=>state.stage>=2,unlocked:()=>state.unlocked,
   shiftRequested:()=>state.shiftRequested&&!state.shifted,didShift:()=>{if(state.shiftRequested){state.shifted=true;state.shiftRequested=false;}},
   requestDeparture:()=>{if(state.unlocked)return true;ctx.dialogue(state.stepPlayed?cfg.uneaseBlockedNodeId||cfg.blockedNodeId:cfg.blockedNodeId,true);return false;},
   depart:()=>{if(state.unlocked){ctx.flag?.(cfg.leftFlag);ctx.flag?.(cfg.survivedFlag);}}};
 }
 w.ZargotaGroveRespite={create};
})(window);
