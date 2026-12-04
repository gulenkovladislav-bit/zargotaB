(function(w){
'use strict';
var frames=new Set(),generation=0;
function t(ru,uk){return w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?uk:ru;}
function cancel(){generation++;frames.forEach(cancelAnimationFrame);frames.clear();}
function run(actions,scene,world,done){
 var ticket=generation,index=0;
 function next(){if(ticket!==generation)return;var action=(actions||[])[index++];if(!action){done();return;}if(Array.isArray(action.parallel)){var pending=action.parallel.length;if(!pending){next();return;}action.parallel.forEach(function(child){run([child],scene,world,function(){if(ticket!==generation)return;if(--pending===0)next();});});return;}var token=(scene.tokens||[]).find(function(t){return t.id===action.tokenId;});var el=world.querySelector('[data-token-id="'+action.tokenId+'"]');if(!token||!el){next();return;}token.visible=true;el.hidden=false;el.style.display='';el.style.opacity='1';
 if(action.arrival==='throughFoliage' && el.animate && !w.matchMedia('(prefers-reduced-motion: reduce)').matches){
   const reveal=el.animate([
     {clipPath:'inset(100% 35% 0 10% round 35%)',opacity:.3},
     {clipPath:'inset(29% 8% 0 3% round 26%)',opacity:.92,offset:.45},
     {clipPath:'inset(0 round 0)',opacity:1}
   ],{duration:Number(action.durationMs)||850,easing:'cubic-bezier(.2,.65,.34,1)'});
   reveal.finished.catch(()=>{});
 }
 var points=(action.points||[]).slice(),part=0;
 function step(){if(ticket!==generation)return;var to=points[part++];if(!to){w.ZargotaStoryWalk.stop(el);if(action.hide){token.visible=false;el.hidden=true;}next();return;}var from={x:token.x,y:token.y},start=performance.now(),duration=Math.max(80,Number(action.durationMs)||1800)/Math.max(1,points.length),last=0;
 function tick(now){if(ticket!==generation)return;var p=Math.min(1,(now-start)/duration);token.x=from.x+(to[0]-from.x)*p;token.y=from.y+(to[1]-from.y)*p;el.style.left=token.x+'%';el.style.top=token.y+'%';w.ZargotaStoryWalk.update(el,world,scene,token,now,matchMedia('(prefers-reduced-motion: reduce)').matches);if(p<1)schedule(tick);else step();}schedule(tick);
 }step();
 }function schedule(fn){var id=requestAnimationFrame(function(now){frames.delete(id);fn(now);});frames.add(id);}next();
}
function enhance(data,node,host,save){
 w.ZargotaStoryCameraEvents.enhance(data,node,host,save);
 var sourceScene=((data.scenes||[]).find(function(r){return r.id===node.sceneId;})||{}).scene||data.scene;var box=document.createElement('fieldset');box.className='zg-story-extra';var legend=document.createElement('legend');legend.textContent=t('↝ Действия и маршрут','↝ Дії та маршрут');box.appendChild(legend);host.appendChild(box);
 function field(label,value,fn,type){var l=document.createElement('label');l.className='zg-story-field';l.textContent=label;var i=document.createElement('input');i.type=type||'text';i.value=value;i.onchange=function(){fn(i.value);};l.appendChild(i);box.appendChild(l);return i;}
 function change(fn){save(function(p){fn(p.nodes.find(function(n){return n.id===node.id;}));});}
 field(t('Новая цель задания','Нова мета завдання'),node[w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?'objectiveUk':'objective']||'',function(v){change(function(n){n[w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?'objectiveUk':'objective']=v;});});
 var damage=field(t('Урон герою при этой реплике','Шкода герою за цієї репліки'),node.damage||0,function(v){change(function(n){n.damage=Math.max(0,Number(v)||0);});},'number');damage.min=0;
 var timing=node.beforeActions&&node.beforeActions.length?'beforeActions':'afterActions';var action=(node[timing]||[])[0]||{tokenId:'',points:[],durationMs:2400,hide:false};
 function put(a){change(function(n){n.beforeActions=[];n.afterActions=[];n[timing]=a.tokenId?[a]:[];});}
 var select=document.createElement('select');select.setAttribute('aria-label',t('Токен для движения','Токен для руху'));var empty=document.createElement('option');empty.textContent=t('Без движения','Без руху');empty.value='';select.appendChild(empty);(sourceScene.tokens||[]).filter(function(t){return t.id!==data.heroTokenId;}).forEach(function(token){var o=document.createElement('option');o.value=token.id;o.textContent=token.name;select.appendChild(o);});select.value=action.tokenId;select.onchange=function(){put(Object.assign({},action,{tokenId:select.value,points:[]}));};box.appendChild(select);if(!action.tokenId)return;var when=document.createElement('select');when.setAttribute('aria-label',t('Когда двигаться','Коли рухатися'));[['afterActions',t('После реплики','Після репліки')],['beforeActions',t('До реплики','До репліки')]].forEach(function(pair){var o=document.createElement('option');o.value=pair[0];o.textContent=pair[1];when.appendChild(o);});when.value=timing;when.onchange=function(){timing=when.value;put(action);};box.appendChild(when);
 var note=document.createElement('p');note.textContent=t('Нажимайте на карту: точки задают путь по порядку.','Натискайте на карту: точки задають шлях за порядком.');box.appendChild(note);
 var map=document.createElement('div');map.className='zg-sequence-map';var img=document.createElement('img');img.src=(sourceScene.layers||[])[0]?.image||'';img.alt=t('Маршрут движения','Маршрут руху');map.appendChild(img);var points=action.points||[],token=(sourceScene.tokens||[]).find(function(t){return t.id===action.tokenId;});if(!token){var missing=document.createElement('p');missing.textContent=t('Выберите токен этой локации.','Оберіть токен цієї локації.');box.appendChild(missing);return;}var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');var line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',[[token.x,token.y]].concat(points).map(function(p){return p.join(',');}).join(' '));svg.appendChild(line);map.appendChild(svg);points.forEach(function(p,i){var dot=document.createElement('b');dot.textContent=i+1;dot.style.left=p[0]+'%';dot.style.top=p[1]+'%';map.appendChild(dot);});map.onclick=function(e){var r=map.getBoundingClientRect();put(Object.assign({},action,{points:points.concat([[Math.round((e.clientX-r.left)/r.width*1000)/10,Math.round((e.clientY-r.top)/r.height*1000)/10]])}));};box.appendChild(map);
 field(t('Время движения, мс','Час руху, мс'),action.durationMs||2400,function(v){put(Object.assign({},action,{durationMs:Math.max(80,Number(v)||2400)}));},'number');var hide=field(t('Исчезнуть в конце','Зникнути наприкінці'),'',function(){put(Object.assign({},action,{hide:hide.checked}));},'checkbox');hide.checked=!!action.hide;
 var preview=document.createElement('button');preview.type='button';preview.textContent=t('▶ Предпросмотр пути','▶ Попередній перегляд шляху');preview.onclick=function(){var dot=document.createElement('i');dot.className='zg-sequence-preview';map.appendChild(dot);var frames=[[token.x,token.y]].concat(points).map(function(p){return{left:p[0]+'%',top:p[1]+'%'};});var animation=dot.animate(frames,{duration:action.durationMs||2400,fill:'forwards'});animation.onfinish=function(){dot.remove();};};box.appendChild(preview);var clear=document.createElement('button');clear.type='button';clear.textContent=t('↶ Очистить путь','↶ Очистити шлях');clear.onclick=function(){put(Object.assign({},action,{points:[]}));};box.appendChild(clear);
}
w.ZargotaStorySequence={run:run,cancel:cancel,enhance:enhance};
})(window);
