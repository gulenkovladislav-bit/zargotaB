/* Read-only, concealed visions; no mutations of hero data. */
(() => {
 'use strict';
 const t=(ru,uk)=>window.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const subjects={'lin-yin':['truth','witch','empress'],evan:['release','demon','war'],esteros:['lich','knight','engineer'],melissa:['martyr','grove','beast'],vrotik:['shadows','voice','scout']};
 const sourceIcons={personal:'source-personal-v1',mastery:'source-mastery-v1',folio:'source-folio-v2'};
 function artPath(hero,id){return subjects[hero]?.includes(id)?'images/ui/character-lore/path-omens-v2/'+hero+'-'+id+'.webp':'';}
 function iconPath(key){const[family,name]=String(key||'').split('/');if(!/^[a-z-]+$/.test(name||''))return '';const dirs={effect:'brush-v2/categories',bonus:'brush-v2/bonuses',action:'brush-v2/actions',stat:'stats',damage:'catalog/damage',item:'item-icons'};return family==='source'?(sourceIcons[name]?'images/ui/mobile-skills/'+sourceIcons[name]+'.png':''):dirs[family]?'images/ui/'+dirs[family]+'/'+name+'.png':'';}
 const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;};

 // Continuous, asymmetric density field; no moving image rectangle or smoke sprite.
 const grain=new Float32Array(4096);let seed=7183;for(let i=0;i<grain.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;grain[i]=seed/4294967296;}
 const clamp=x=>Math.max(0,Math.min(1,x));const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
 function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y);let a=smooth(x-ix),b=smooth(y-iy);const n=(dx,dy)=>grain[((iy+dy)&63)*64+((ix+dx)&63)];return(n(0,0)*(1-a)+n(1,0)*a)*(1-b)+(n(0,1)*(1-a)+n(1,1)*a)*b;}
 function atmosphere(canvas){
  const ctx=canvas.getContext('2d'),mask=document.createElement('canvas'),layer=document.createElement('canvas');
  mask.width=80;mask.height=144;const mc=mask.getContext('2d'),lc=layer.getContext('2d'),alpha=mc.createImageData(80,144);
  return function(progress,seconds,source,origin){
   const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
   const w=Math.round(rect.width),h=Math.round(rect.height);if(canvas.width!==w||canvas.height!==h){canvas.width=layer.width=w;canvas.height=layer.height=h;}
   // The painting occupies the whole scene from frame one. Only its cloudy
   // opacity field opens: no preceding fog overlay, no image translation.
   const settled=smooth((progress-.72)/.28),begin=smooth(progress/.10);
   for(let y=0;y<144;y++)for(let x=0;x<80;x++){
    const u=x/79,v=y/143,i=(y*80+x)*4;
    const curl=noise(u*3.7+seconds*.028,v*5.3-seconds*.018);
    const bank=noise(u*6.4+curl*1.7-seconds*.018,v*8.3+curl*2.4+seconds*.022);
    const wisps=noise(u*15.3+bank*1.7,v*21.1+curl*3-seconds*.045);
    const field=.62*bank+.25*curl+.13*wisps;
    const distance=Math.hypot((u-origin.x)*.8,(v-origin.y)*.75);
    const front=smooth((progress*1.5-distance+(field-.5)*.54+.04)/.30);
    const edgeDistance=Math.min(u*w,(1-u)*w,v*h,(1-v)*h);
    const rimWidth=Math.min(w,h)*(.065+field*.065);
    const rim=.73+.27*smooth(edgeDistance/rimWidth);
    const density=(front*(1-settled)+settled)*begin*rim;
    alpha.data[i]=alpha.data[i+1]=alpha.data[i+2]=255;alpha.data[i+3]=Math.round(density*255);
   }
   mc.putImageData(alpha,0,0);ctx.clearRect(0,0,w,h);
   if(source.complete&&source.naturalWidth){
    lc.clearRect(0,0,w,h);lc.globalCompositeOperation='source-over';
    const scale=Math.max(w/source.naturalWidth,h/source.naturalHeight),iw=source.naturalWidth*scale,ih=source.naturalHeight*scale;
    lc.drawImage(source,(w-iw)*.5,(h-ih)*.5,iw,ih);
    lc.globalCompositeOperation='destination-in';lc.drawImage(mask,0,0,w,h);lc.globalCompositeOperation='source-over';ctx.drawImage(layer,0,0);
   }
  };
 }
 function mount(stage,visions){
  if(stage.dataset.bonusConcept||!Array.isArray(visions)||!visions.some(v=>Array.isArray(v.bonuses)))return false;
  stage.dataset.bonusConcept='true';
  const dialog=stage.closest('dialog'),gallery=stage.querySelector('.zgml-path-gallery'),choices=[...gallery.querySelectorAll('.zgml-vision')];
  dialog.dataset.hiddenPaths='true';
  const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fit=()=>{const header=dialog.querySelector(':scope > header');dialog.style.setProperty('--zgp-header-height',(header?.getBoundingClientRect().height||56)+'px');};
  fit();const resize=new ResizeObserver(fit);resize.observe(dialog);
  choices.forEach((button,i)=>{button.setAttribute('aria-label',t('Неизвестный путь ','Невідомий шлях ')+(i+1));const caption=el('span','zgp-choice-caption'),sign=el('span','zgp-choice-sign');sign.setAttribute('aria-hidden','true');caption.append(sign,el('span','zgp-choice-label',t('Неизвестный путь','Невідомий шлях')));button.append(caption);button.querySelectorAll('img').forEach(img=>{img.alt='';img.draggable=false;});});
  const focus=el('section','zgp-focus');focus.hidden=true;
  const portal=el('button','zgp-portal');portal.type='button';portal.setAttribute('aria-label',t('Отдалить видение','Віддалити видіння'));
  const painting=el('canvas','zgp-atmosphere');painting.setAttribute('aria-hidden','true');const source=new Image();const draw=atmosphere(painting);
  const back=el('button','zgp-back','‹');back.type='button';back.setAttribute('aria-label',t('К видениям','До видінь'));
  const concealed=el('div','zgp-concealed');concealed.setAttribute('aria-hidden','true');
  const title=el('div','zgp-path-title'),description=el('div','zgp-path-description');concealed.append(title,description);
  const gifts=el('section','zgp-gifts');const heading=el('h3','',t('Возможные приобретения','Можливі надбання')),list=el('div','zgp-bonuses');gifts.append(heading,list);
  const foot=el('small','zgp-uncertain',t('Будущее ещё не определено','Майбутнє ще не визначене'));
  focus.append(painting,portal,back,concealed,gifts,foot);stage.append(focus);
  let selected=-1,phase='idle',progress=0,target=0,frame=0,last=0,lastDraw=0,origin={x:.5,y:.3};
  function finishClose(){if(!stage.isConnected)return;const index=selected;focus.hidden=true;gallery.inert=false;stage.classList.remove('zgp-selected','zgp-closing');choices.forEach(b=>b.setAttribute('aria-pressed','false'));selected=-1;phase='idle';progress=0;cancelAnimationFrame(frame);frame=0;choices[index]?.focus({preventScroll:true});}
  function visuals(now){
   draw(progress,reduced()?0:now/1000,source,origin);
   gallery.style.opacity=String(1-smooth(progress/.55));
   const visibility=smooth((progress-.72)/.28);gifts.style.opacity=String(visibility);gifts.style.filter='blur('+((1-visibility)*7)+'px)';
   concealed.style.opacity=String(smooth((progress-.38)/.4)*.33);foot.style.opacity=String(visibility);
   [...list.children].forEach((item,i)=>{const p=smooth((progress-.65-i*.025)/.22);item.style.opacity=String(p);item.style.filter='blur('+((1-p)*8)+'px)';});
  }
  function tick(now){frame=0;if(!stage.isConnected||document.hidden||phase==='idle')return;const dt=last?Math.min(60,now-last):0;last=now;progress=target===1?Math.min(1,progress+dt/1550):Math.max(0,progress-dt/1050);
   if(now-lastDraw>65||(progress===target&&phase!=='open')){visuals(now);lastDraw=now;}
   if(target===0&&progress===0){gallery.style.opacity='';finishClose();return;}if(progress===1)phase='open';
   if(!reduced())frame=requestAnimationFrame(tick);
  }
  function start(){cancelAnimationFrame(frame);last=0;if(reduced()){progress=target;visuals(0);if(!target){gallery.style.opacity='';finishClose();}else phase='open';}else frame=requestAnimationFrame(tick);}
  function close(){if(phase==='idle'||phase==='closing')return;target=0;phase='closing';stage.classList.add('zgp-closing');start();}
  function open(index){
   if(phase!=='idle')return;const button=choices[index],vision=visions[index];if(!vision)return;
   const box=button.getBoundingClientRect(),area=stage.getBoundingClientRect();origin={x:(box.x+box.width*.5-area.x)/area.width,y:(box.y+box.height*.5-area.y)/area.height};
   selected=index;phase='opening';progress=0;target=1;source.src=button.querySelector('img').getAttribute('src');
   title.textContent=t(vision.title,vision.titleUk)||t('Неизвестный путь','Невідомий шлях');description.textContent=t(vision.description,vision.descriptionUk)||'';
   list.replaceChildren();list.style.setProperty('--zgp-cols',Math.min(3,Math.max(1,vision.bonuses?.length||1)));
   (vision.bonuses||[]).forEach(b=>{const item=el('div','zgp-bonus'),img=el('img');img.src=iconPath(b.icon);img.alt='';item.append(img,el('span','',t(b.label,b.labelUk)));list.append(item);});
   focus.hidden=false;gallery.inert=true;button.setAttribute('aria-pressed','true');fit();stage.classList.add('zgp-selected');visuals(performance.now());start();portal.focus({preventScroll:true});
  }
  const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else if(phase!=='idle')start();};document.addEventListener('visibilitychange',visibility);
  source.onload=()=>{if(phase!=='idle'&&reduced())visuals(0);};
  gallery.addEventListener('click',e=>{const b=e.target.closest('.zgml-vision');if(b)open(choices.indexOf(b));});
  portal.onclick=close;back.onclick=close;concealed.onclick=close;
  const keydown=e=>{if(selected>=0&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}};
  dialog.addEventListener('keydown',keydown,true);
  // Closing the dialog mid-flight never leaves a running observer or stale state.
  const removal=new MutationObserver(()=>{if(!stage.isConnected){cancelAnimationFrame(frame);resize.disconnect();removal.disconnect();document.removeEventListener('visibilitychange',visibility);dialog.removeEventListener('keydown',keydown,true);}});
  removal.observe(dialog.parentNode,{childList:true,subtree:true});
  return true;
 }
 window.ZargotaPathDetails={mount,iconPath,artPath};
})();
