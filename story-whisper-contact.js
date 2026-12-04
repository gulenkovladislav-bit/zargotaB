(function(w){
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 function create(ctx,cfg,id){
  const rules=cfg.contact,root=ctx.root;
  // Old timed saves cannot carry a lethal countdown into the new encounter.
  const saved=ctx.progress[id];
  const state=saved?.mode==='contact'?saved:{mode:'contact',stage:0,met:false,quiet:false,age:0,dead:false};
  ctx.progress[id]=state;
  let frame=0,last=performance.now(),disposed=false,audio=false,intent=0,consumedIntent=0;
  let shown=clamp(state.stage||0,0,3),fromStage=shown,shift=1,level=shown/3,listen=0,grace=0,thought=null,death=null,dying=0;
  const position=()=>ctx.position?.()||{x:50,y:90};
  const distance=p=>Math.hypot(p.x-(rules.focusX??49),p.y-(rules.focusY??24));
  let anchor=distance(position()),furthest=anchor;
  const shade=document.createElement('div');shade.className='zg-dread-vignette';root.append(shade);
  const figure=document.createElement('button');figure.type='button';figure.className='zg-dread-world-creature zg-dread-fog';
  figure.setAttribute('aria-label',t('Прислушаться к голосу','Прислухатися до голосу'));
  for(let i=0;i<6;i++){const img=document.createElement('img');img.src=cfg.sprite;img.alt='';img.draggable=false;img.className='zg-dread-fog-part';img.style.setProperty('--part',i);figure.append(img);}
  ctx.world().append(figure);figure.onclick=e=>{e.stopPropagation();open();};
  root.classList.add('has-staged-dread','has-whisper-contact');
  function onIntent(e){if(!ctx.paused()&&e.target.closest?.('[data-play-world]')&&!e.target.closest('.zg-dread-fog'))intent++;}
  root.addEventListener('click',onIntent,true);
  function tell(nodeId){
   thought?.remove();thought=null;const line=ctx.warning?.(nodeId);if(!line?.text)return;
   thought=document.createElement('div');thought.className='zg-dread-thought';thought.setAttribute('role','status');
   if(line.portrait){const img=document.createElement('img');img.className='zg-dread-thought-portrait';img.src=line.portrait;img.alt='';thought.append(img);}
   const text=document.createElement('p');text.textContent=line.text;thought.append(text);root.append(thought);grace=7;
  }
  function stage(value,warn){
   const next=clamp(value,0,3);if(next!==state.stage){fromStage=shown;state.stage=next;shift=0;}
   anchor=distance(position());furthest=anchor;consumedIntent=intent;
   if(warn)tell(rules.warningNodeIds?.[next-1]);
  }
  function open(){
   if(disposed||state.dead||state.pendingDeath||dying||ctx.paused())return false;
   const node=state.stage===0&&state.met?rules.repeatNodeId:rules.dialogueNodeIds?.[state.stage||0];
   if(!node)return false;
   const opened=ctx.dialogue?.(node);
   if(opened!==false){state.met=true;state.quiet=false;consumedIntent=intent;anchor=distance(position());furthest=anchor;thought?.remove();thought=null;}
   return opened!==false;
  }
  function act(action){
   if(disposed||state.dead||dying)return;
   if(action==='answer'){state.met=true;state.quiet=false;if(state.stage<3)stage(state.stage+1,false);}
   if(action==='listen'){state.met=true;listen=10;}
   if(action==='break'){state.quiet=true;anchor=distance(position());furthest=anchor;consumedIntent=intent;}
   // Only an explicit final reply or a NEW inward movement after the last warning commits defeat.
   if(action==='yield'&&state.stage===3)state.pendingDeath=true;
  }
  function depart(){if(!state.dead){state.stage=0;state.quiet=true;state.pendingDeath=false;}}
  function defeat(){
   if(death)return;state.dead=true;state.pendingDeath=false;ctx.defeat?.();
   thought?.remove();thought=null;
   death=document.createElement('dialog');death.className='zg-dread-death';death.setAttribute('aria-label',t('Эстерос погиб','Естерос загинув'));
   const title=document.createElement('p');title.textContent=t('Эстерос погиб','Естерос загинув');
   const leave=document.createElement('button');leave.textContent=t('Выйти из эпизода','Вийти з епізоду');leave.onclick=()=>ctx.exit?.();
   death.append(title,leave);death.addEventListener('cancel',e=>e.preventDefault());root.append(death);death.showModal();leave.focus();
   ctx.music({action:'stop',fadeOutMs:1000});audio=false;
  }
  function paint(dt){
   shift=Math.min(1,shift+dt/2.4);const target=state.stage||0;
   const visibility=shift<.5?1-shift*2:(shift-.5)*2;
   shown=shift<.5?fromStage:target;
   const poses=rules.poses||cfg.staging?.poses,p=poses[shown]||poses[0];
   level+=(target/3-level)*Math.min(1,dt*1.4);
   const material=clamp(state.age/9,.1,1);
   figure.style.left=p.x+'%';figure.style.top=p.y+'%';figure.style.height=p.height+'px';
   figure.style.opacity=material*(shift<1?visibility:1)*(p.opacity??.55)*(state.quiet ? .66 : 1);
   figure.dataset.dreadStage=String(shown);
   shade.style.opacity=.06+level*.26;
   let touch=target===3 ? .55 : 0;if(dying)touch=clamp(dying/(rules.defeatSeconds||2.8),.55,1);
   root.style.setProperty('--dread-touch',touch.toFixed(3));
   root.style.setProperty('--dread-portrait-opacity',(1-touch).toFixed(3));
   const volume=(state.quiet ? .015 : .027+level*.14)+(listen>0 ? .025 : 0);
   ctx.gain(dying?volume*(1-touch):volume);
   ctx.duck?.(state.quiet ? .9 : clamp(.72-level*.66,.06,.72));
   ctx.zoom(1);
  }
  function tick(now){
   if(disposed)return;const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
   if(!document.hidden){
    const paused=ctx.paused();
    if(!paused&&!audio){ctx.music({action:'play',sound:cfg.sound,loop:true,volume:.027,fadeInMs:3500,fadeOutMs:1200,duck:true,duckVolume:.72,duckFadeMs:8000,scope:'dread'});audio=true;}
    if(!paused&&!state.dead){
     state.age+=dt;listen=Math.max(0,listen-dt);
     if(grace>0){grace=Math.max(0,grace-dt);if(!grace){thought?.remove();thought=null;}}
     if(state.pendingDeath&&!dying){dying=.001;ctx.lock(true);root.classList.add('is-dread-dissolving');}
     if(!state.met&&state.age>=(rules.inviteAfterSeconds||16)&&!ctx.moving?.())open();
     const d=distance(position());
     if(state.stage>0&&!dying&&!state.pendingDeath){
      // Walking away breaks the contact. Sideways path segments do not count as approaching.
      if(d-furthest>=(rules.retreatDistance||10)){
       state.quiet=true;stage(0,false);tell(rules.retreatNodeId);
      }else{
       furthest=Math.min(furthest,d);
       if(intent>consumedIntent&&anchor-d>=(rules.approachDistance||9)&&!grace){
        state.quiet=false;
        consumedIntent=intent;
        if(state.stage===3)state.pendingDeath=true;
        else stage(state.stage+1,true);
       }
      }
     }
    }
    if(dying&&!state.dead){dying+=dt;if(dying>=(rules.defeatSeconds||2.8))defeat();}
    if(!state.dead)paint(dt);
   }
   if(!state.dead)frame=requestAnimationFrame(tick);
  }
  function dispose(){
   disposed=true;cancelAnimationFrame(frame);root.removeEventListener('click',onIntent,true);
   figure.remove();shade.remove();thought?.remove();death?.close();death?.remove();
   root.classList.remove('has-staged-dread','has-whisper-contact','is-dread-dissolving');
   root.style.removeProperty('--dread-touch');root.style.removeProperty('--dread-portrait-opacity');
   if(audio)ctx.music({action:'stop',fadeOutMs:1000});ctx.zoom(1);
  }
  if(state.dead){ctx.lock(true);defeat();}else{paint(0);frame=requestAnimationFrame(tick);}
  return {open,act,depart,dispose};
 }
 w.ZargotaWhisperContact={create};
})(window);
