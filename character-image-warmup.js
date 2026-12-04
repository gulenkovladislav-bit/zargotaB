/* Best-effort browser-cache warming. Never blocks login or changes a character. */
(function(w){
 'use strict';
 let hero=null, timer=0, busy=false, lastInput=0, pending=false, owner=null;
 const seen=new Set(), queue=[];
 function allowed(){const c=navigator.connection;return !document.hidden&&navigator.onLine!==false&&!(c&&(c.saveData||/^(slow-2g|2g)$/.test(c.effectiveType)));}
 function schedule(){if(!timer&&hero)timer=setTimeout(()=>{timer=0;if(w.requestIdleCallback)w.requestIdleCallback(step);else step();},800);}
 function add(src){if(typeof src!=='string'||!src||seen.size>=160)return;let url;try{url=new URL(src,document.baseURI);}catch(_){return;}if(url.origin!==location.origin||!/^https?:$/.test(url.protocol)||seen.has(url.href))return;seen.add(url.href);queue.push(url.href);}
 function collect(c){
  add(c.portrait);
  (w.ZargotaMobileInventory?.preloadImages(c)||[]).forEach(add);
  (w.ZargotaMobileSkills?.preloadImages(c)||[]).forEach(add);
  ['images/ui/character-lore/mist-crossroads.webp','images/ui/character-lore/mist-edge.webp','images/vtt-ui/status-icons-painted-v2.webp','images/vtt-ui/status-vrotik-v1.webp'].forEach(add);
 }
 function step(){
  if(!hero||busy)return;
  if(!allowed())return;
  if(performance.now()-lastInput<1200){schedule();return;}
  if(pending){pending=false;try{collect(hero);}catch(_){/* Missing optional art must not interrupt the sheet. */}}
  const src=queue.shift();if(!src)return;
  busy=true;const img=new Image();img.decoding='async';img.fetchPriority='low';let finished=false;
  const timeout=setTimeout(()=>{img.removeAttribute('src');done();},15000);
  function done(){if(finished)return;finished=true;clearTimeout(timeout);img.onload=img.onerror=null;busy=false;if(queue.length||pending)schedule();}
  img.onload=done;img.onerror=done;img.src=src;
 }
 function warm(c){const id=c?String(c.id):null;if(id!==owner){queue.length=0;seen.clear();owner=id;}hero=c||null;if(!hero){pending=false;return;}pending=true;schedule();}
 ['pointerdown','touchstart','wheel','keydown'].forEach(type=>document.addEventListener(type,()=>{lastInput=performance.now();},{passive:true}));
 document.addEventListener('visibilitychange',schedule);w.addEventListener('online',schedule);navigator.connection?.addEventListener('change',schedule);
 w.ZargotaCharacterImages={warm};
 function ready(){w.ZargotaPersistentCharacters?.warmOwnImages();}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})(window);
