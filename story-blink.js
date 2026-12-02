(function(w){
  'use strict';
  let active=null;
  function run(commit,done){
    if(active)return false;
    const veil=document.createElement('div');
    veil.className='zg-story-blink';veil.setAttribute('aria-hidden','true');veil.setAttribute('popover','manual');
    veil.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;opacity:0;overflow:hidden;pointer-events:auto;z-index:2147483647';
    document.body.append(veil);if(veil.showPopover)veil.showPopover();
    let cancelled=false,animations=[];
    const block=e=>{e.preventDefault();e.stopImmediatePropagation();};
    document.addEventListener('keydown',block,true);document.addEventListener('keyup',block,true);
    function cancel(){cancelled=true;animations.forEach(a=>a.cancel());veil.remove();document.removeEventListener('keydown',block,true);document.removeEventListener('keyup',block,true);if(active===cancel)active=null;}
    active=cancel;
    const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    async function move(closing){
      animations=[veil.animate([{opacity:closing?0:1},{opacity:closing?1:0}],{duration:reduced?80:closing?240:380,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'})];
      await Promise.all(animations.map(a=>a.finished.catch(()=>{})));
    }
    (async()=>{try{await move(true);if(cancelled)return;commit();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(cancelled)return;await move(false);if(!cancelled){cancel();if(done)done();}}finally{cancel();}})();
    return true;
  }
  w.ZargotaStoryBlink={run,cancel:()=>active?.(),busy:()=>!!active};
})(window);
