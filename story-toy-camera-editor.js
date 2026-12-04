(function(w){
 'use strict';
 function create({host,aspect,lang,onChange}){
  const m=w.ZargotaToyLayouts,t=(ru,uk)=>lang==='uk'?uk:ru,make=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls||'';if(text)el.textContent=text;return el;};
  let stage,camera=null,drag=null;
  const root=make('section','zg-tce'),controls=make('div','zg-tce-controls'),canvas=make('div','zg-tce-canvas'),image=make('img','zg-tce-source'),frame=make('div','zg-tce-frame'),caption=make('span','zg-tce-caption',t('Кадр игры','Кадр гри'));
  image.alt=t('Полное изображение локации','Повне зображення локації');image.draggable=false;frame.tabIndex=0;frame.setAttribute('role','group');frame.setAttribute('aria-label',t('Кадр игры: перетаскивай рамку, за углы меняй размер','Кадр гри: перетягуй рамку, за кути змінюй розмір'));frame.append(caption);
  for(const corner of ['nw','ne','sw','se']){const h=make('button','zg-tce-handle');h.type='button';h.dataset.corner=corner;h.setAttribute('aria-label',({nw:t('Верхний левый угол','Верхній лівий кут'),ne:t('Верхний правый угол','Верхній правий кут'),sw:t('Нижний левый угол','Нижній лівий кут'),se:t('Нижний правый угол','Нижній правий кут')})[corner]);frame.append(h);}
  canvas.style.setProperty('--camera-aspect',String(aspect));canvas.append(image,frame);root.append(controls,canvas);host.append(root);
  const button=(text,fn)=>{const b=make('button','',text);b.type='button';b.onclick=fn;controls.append(b);return b;};
  button('−',()=>zoomBy(1/1.15));
  const label=make('label','',t('Масштаб фона','Масштаб тла')),zoom=make('input');zoom.type='range';zoom.max='400';zoom.step='1';zoom.setAttribute('aria-label',label.textContent);label.append(zoom);controls.append(label);
  const value=make('output');controls.append(value);button('+',()=>zoomBy(1.15));
  button(t('Весь фон','Усе тло'),()=>{const r=rect();commit({x:50,y:50,zoom:r.fitZoom});});
  button(t('Заполнить кадр','Заповнити кадр'),()=>{const r=rect();commit({x:r.cx,y:r.cy,zoom:1});});
  button(t('Исходный кадр','Початковий кадр'),()=>{camera=null;paint();onChange(null);});
  const note=make('p','zg-tce-note',t('Весь исходник виден здесь. Двигай рамку по картинке; тяни углы для приближения и отдаления. «Весь фон» помещает картинку целиком, с полями при несовпадении пропорций.','Увесь оригінал видно тут. Рухай рамку по картинці; тягни кути для наближення й віддалення. «Усе тло» вміщує картинку цілком, із полями за різних пропорцій.'));root.append(note);
  const preview=make('div','zg-tce-preview');preview.style.aspectRatio=String(aspect);preview.setAttribute('role','img');preview.setAttribute('aria-label',t('Так будет выглядеть фон в игре','Такий вигляд матиме тло у грі'));canvas.append(preview);
  function rect(){return m.cameraRect(stage,camera,aspect);}
  function dimensions(){const r=rect(),sx=.9/Math.max(1,aspect/m.imageAspect),sy=.9/Math.max(1,m.imageAspect/aspect);return {r,sx,sy,ox:(1-sx)*50,oy:(1-sy)*50};}
  function paint(){if(!stage)return;const {r,sx,sy,ox,oy}=dimensions();image.src=stage.background;Object.assign(image.style,{left:ox+'%',top:oy+'%',width:sx*100+'%',height:sy*100+'%'});Object.assign(frame.style,{left:(ox+r.x*sx)+'%',top:(oy+r.y*sy)+'%',width:r.width*sx+'%',height:r.height*sy+'%'});Object.assign(preview.style,m.background(stage,{x:r.cx,y:r.cy,zoom:r.zoom},aspect));zoom.min=String(Math.round(r.fitZoom*100));zoom.value=String(Math.round(r.zoom*100));value.textContent=Math.round(r.zoom*100)+'%';}
  function commit(next){camera=m.normalizeCamera(next);const r=rect();camera={x:r.cx,y:r.cy,zoom:r.zoom};paint();onChange(camera);}
  function zoomBy(factor){const r=rect();commit({x:r.cx,y:r.cy,zoom:r.zoom*factor});}
  zoom.onchange=()=>{const r=rect();commit({x:r.cx,y:r.cy,zoom:Number(zoom.value)/100});};
  const point=e=>{const r=canvas.getBoundingClientRect(),{sx,sy,ox,oy}=dimensions();return {x:((e.clientX-r.left)/r.width*100-ox)/sx,y:((e.clientY-r.top)/r.height*100-oy)/sy};};
  frame.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const r=rect();drag={pointer:e.pointerId,corner:e.target.dataset.corner,start:point(e),r,camera:camera&&{...camera}};canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!drag||drag.pointer!==e.pointerId)return;const p=point(e),d=drag,r=d.r;
   if(!d.corner)camera={x:r.cx+p.x-d.start.x,y:r.cy+p.y-d.start.y,zoom:r.zoom};
   else{const sx=d.corner.includes('w')?-1:1,sy=d.corner.includes('n')?-1:1;const desiredWidth=r.width+2*sx*(p.x-d.start.x),desiredHeight=r.height+2*sy*(p.y-d.start.y);const factor=Math.max(.1,(desiredWidth/r.width+desiredHeight/r.height)/2);camera={x:r.cx,y:r.cy,zoom:r.zoom/factor};}
   paint();
  };
  function finish(e,cancel){if(!drag||e.pointerId!==drag.pointer)return;const d=drag;drag=null;if(canvas.hasPointerCapture(d.pointer))canvas.releasePointerCapture(d.pointer);if(cancel){camera=d.camera;paint();}else commit(camera);}
  canvas.onpointerup=e=>finish(e,false);canvas.onpointercancel=e=>finish(e,true);canvas.onlostpointercapture=e=>{if(drag)finish(e,true);};
  frame.onkeydown=e=>{const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!move)return;e.preventDefault();e.stopPropagation();const r=rect();if(e.target.dataset.corner)zoomBy(move[0]+move[1]>0?1/1.05:1.05);else commit({x:r.cx+move[0]*(e.shiftKey?5:1),y:r.cy+move[1]*(e.shiftKey?5:1),zoom:r.zoom});};
  return {root,set(nextStage,nextCamera,nextAspect){if(nextAspect){aspect=nextAspect;canvas.style.setProperty('--camera-aspect',String(aspect));preview.style.aspectRatio=String(aspect);}stage=nextStage;camera=nextCamera?{...nextCamera}:null;paint();}};
 }
 w.ZargotaToyCameraEditor={create};
})(window);
