(function(w){
  'use strict';
  const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
  function geometry(start,edge,dx,dy,width,height){
    const a=(Number(start.rotation)||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),lx=dx*c+dy*s,ly=-dx*s+dy*c;
    const ex=edge.includes('e')?1:edge.includes('w')?-1:0,ey=edge.includes('s')?1:edge.includes('n')?-1:0;
    const min=start.kind==='ripples'||start.kind==='swampMist'?20:10,maxW=start.kind==='flies'?1000:2400,maxH=start.kind==='flies'?1000:1600;
    const size=ex?Math.max(min,Math.min(maxW,start.size+ex*lx)):start.size,h=ey?Math.max(min,Math.min(maxH,start.height+ey*ly)):start.height;
    const sx=ex*(size-start.size)/2,sy=ey*(h-start.height)/2;
    return {...start,size,height:h,x:Math.max(0,Math.min(100,start.x+(sx*c-sy*s)/width*100)),y:Math.max(0,Math.min(100,start.y+(sx*s+sy*c)/height*100))};
  }
  function mount(area,map,item,preview,commit){
    let drag=null;
    const labels={n:['Верхний край','Верхній край'],s:['Нижний край','Нижній край'],e:['Правый край','Правий край'],w:['Левый край','Лівий край'],nw:['Верхний левый угол','Верхній лівий кут'],ne:['Верхний правый угол','Верхній правий кут'],sw:['Нижний левый угол','Нижній лівий кут'],se:['Нижний правый угол','Нижній правий кут']};
    Object.entries(labels).forEach(([edge,label])=>{const h=document.createElement('span');h.className='zg-effect-resize-handle';h.dataset.resizeEdge=edge;h.title=t(...label)+t(' · потяните для изменения размера',' · потягніть для зміни розміру');area.append(h);});
    function stop(cancel){if(!drag)return;const d=drag;drag=null;document.removeEventListener('keydown',escape,true);if(area.hasPointerCapture(d.pointer))area.releasePointerCapture(d.pointer);if(cancel||!d.next)preview(d.start);else commit(d.next);}
    function escape(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(true);}}
    area.addEventListener('pointerdown',e=>{const edge=e.target.dataset.resizeEdge;if(!edge||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();const box=map.getBoundingClientRect();drag={pointer:e.pointerId,edge,x:e.clientX,y:e.clientY,scaleX:box.width/map.offsetWidth,scaleY:box.height/map.offsetHeight,start:{...item,size:parseFloat(area.style.width),height:parseFloat(area.style.height)}};area.setPointerCapture(e.pointerId);document.addEventListener('keydown',escape,true);});
    area.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();drag.next=geometry(drag.start,drag.edge,(e.clientX-drag.x)/drag.scaleX,(e.clientY-drag.y)/drag.scaleY,map.offsetWidth,map.offsetHeight);preview(drag.next);});
    area.addEventListener('pointerup',e=>{if(!drag||drag.pointer!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();stop(false);});
    area.addEventListener('pointercancel',e=>{if(!drag)return;e.stopImmediatePropagation();stop(true);});
    area.addEventListener('lostpointercapture',()=>stop(true));
    area.addEventListener('click',e=>{if(e.target.dataset.resizeEdge){e.preventDefault();e.stopImmediatePropagation();}});
  }
  w.ZargotaEffectResize={mount,geometry};
})(window);
