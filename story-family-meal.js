(function (w) {
  'use strict';
  var people = ['mother', 'father', 'self'];
  function shareCount(value) { return Number.isInteger(value) && value > 0 && value <= 24 ? value : 6; }
  function empty() { return { mother: 0, father: 0, self: 0 }; }
  function total(allocation) { return people.reduce(function (sum, key) { return sum + allocation[key]; }, 0); }
  function admissible(allocation, shares) {
    return !!allocation && people.every(function (key) {
      return Number.isInteger(allocation[key]) && allocation[key] >= 0 && allocation[key] <= shares;
    }) && total(allocation) <= shares;
  }
  function createAllocation(initial, shares) {
    shares = shareCount(shares);
    if (!admissible(initial, shares)) return empty();
    return { mother: initial.mother, father: initial.father, self: initial.self };
  }
  function valid(allocation, shares) {
    shares = shareCount(shares);
    return admissible(allocation, shares) && total(allocation) === shares;
  }
  function changeAllocation(allocation, person, delta, shares) {
    shares = shareCount(shares);
    var next = createAllocation(allocation, shares);
    if (people.indexOf(person) < 0 || !Number.isInteger(delta)) return next;
    next[person] += delta;
    return admissible(next, shares) ? next : createAllocation(allocation, shares);
  }
  function insideEllipse(point, box, shape) {
    if (!point || !box || box.width <= 0 || box.height <= 0) return false;
    shape = shape || { x: .5, y: .5, rx: .5, ry: .5 };
    var dx = (point.x - box.left - box.width * shape.x) / (box.width * shape.rx);
    var dy = (point.y - box.top - box.height * shape.y) / (box.height * shape.ry);
    return Number.isFinite(dx) && Number.isFinite(dy) && dx * dx + dy * dy <= 1;
  }
  function createLadleGesture() {
    var state = { held: false, loaded: false, phase: 'resting', candidate: null }, origin = null, armed = false;
    function aim(target) {
      if (!state.held || state.phase === 'scooping' || state.phase === 'pouring') return null;
      state.candidate = (!state.loaded && target === 'pot') || (state.loaded && people.indexOf(target) >= 0) ? target : null;
      return state.candidate;
    }
    return {
      state: state,
      take: function (point) { state.held = true; state.loaded = false; state.phase = 'empty'; state.candidate = null; origin = point; armed = false; },
      drop: function () { state.held = state.loaded = armed = false; state.phase = 'resting'; state.candidate = null; origin = null; },
      aim: aim,
      move: function (point, zones) {
        if (state.phase === 'scooping') {
          if (!insideEllipse(point, zones.pot)) { state.phase = 'empty'; state.candidate = null; }
          return null;
        }
        if (!armed && point && (!origin || Math.hypot(point.x - origin.x, point.y - origin.y) >= 7)) armed = true;
        if (!armed || !point) return aim(null);
        var target = insideEllipse(point, zones.pot) ? 'pot' : people.find(function (person) {
          return insideEllipse(point, zones[person], { x: .5, y: .51, rx: .33, ry: .19 });
        });
        return aim(target);
      },
      begin: function (target) {
        if (!target || aim(target) !== target) return false;
        state.phase = target === 'pot' ? 'scooping' : 'pouring'; state.candidate = null; return true;
      },
      finish: function () {
        if (state.phase !== 'scooping' && state.phase !== 'pouring') return false;
        state.loaded = state.phase === 'scooping'; state.phase = state.loaded ? 'carrying' : 'empty'; state.candidate = null; return true;
      },
      cancel: function () { state.phase = state.loaded ? 'carrying' : 'empty'; state.candidate = null; }
    };
  }
  function open(config, onDone) {
    config = config || {};
    var parent = config.parent || w.document.body, doc = parent.ownerDocument;
    var uk = (config.lang || w.ZargotaI18n?.getLocale()) === 'uk';
    function t(ru, ua) { return uk ? ua : ru; }
    var shares = shareCount(config.shares), allocation = createAllocation(config.initial, shares);
    var ingredients = (Array.isArray(config.ingredients) ? config.ingredients : []).filter(function (item) { return item && item.itemId && Number.isInteger(item.qty) && item.qty > 0; });
    var core = w.ZargotaFamilyMealState, stock = core?.toppingStock ? core.toppingStock(ingredients) : [];
    function emptyToppings() { return {mother:{},father:{},self:{}}; }
    var toppings = core?.validToppings && core.validToppings(ingredients, allocation, config.initialToppings) ? JSON.parse(JSON.stringify(config.initialToppings)) : emptyToppings();
    var pieceHistory = {mother:[],father:[],self:[]};
    people.forEach(function (person) { Object.keys(toppings[person]).forEach(function (id) { for (var i=0;i<toppings[person][id];i++) pieceHistory[person].push(id); }); });
    var art = 'assets/stories/esteros/family-meal-v1/';
    var cookedIds = ['esteros-food-roots','esteros-food-eggs','esteros-food-mussel','esteros-food-worms','esteros-martyuk-berries'];
    var pieceNames = [t('Корень','Корінь'),t('Яйцо','Яйце'),t('Мидия','Мідія'),t('Червь','Черв’як'),t('Ягода','Ягода')];
    function pieceName(id) { var index=cookedIds.indexOf(id);return index<0?id:pieceNames[index]; }
    var priorFocus = doc.activeElement, closed = false, busy = false, selected = null, pointer = null, gesture = createLadleGesture(), hoverTimer = null, hoverTarget = null, toolAngle = -12, pourAnchor = null;
    var animations = new Set(), audioNodes = new Set(), soundContext = null;
    var scoopSequence=0,scoopActive=false,settleTimers=new Map(),swayFrame=0,swayLast=0,swayTilt=0,swayVelocity=0,swayTarget=0,pointerSample=null;
    var reducedQuery = w.matchMedia?.('(prefers-reduced-motion: reduce)'), reduced = !!reducedQuery?.matches;
    var dialog = doc.createElement('dialog'); dialog.className = 'zg-family-meal';
    dialog.setAttribute('aria-label', t('Разделить ужин','Поділити вечерю'));
    dialog.innerHTML = '<div class="zg-family-meal-table"><header><p class="zg-family-meal-eyebrow"></p><h2></h2><p class="zg-family-meal-instruction"></p></header><div class="zg-family-meal-serving"><button type="button" class="zg-family-meal-pot"><img alt="" draggable="false"><span class="zg-family-meal-pot-interior" aria-hidden="true"><span class="zg-family-meal-pot-liquid"><span class="zg-family-meal-broth-texture"></span></span><span class="zg-family-meal-morsels"></span></span><span class="zg-family-meal-steam" aria-hidden="true"><i></i><i></i><i></i></span><span class="zg-family-meal-pot-label"></span></button><button type="button" class="zg-family-meal-scoop"><img alt="" draggable="false"></button><div class="zg-family-meal-bowls"></div><div class="zg-family-meal-moving-ladle" hidden aria-hidden="true"><img draggable="false" alt=""></div><div class="zg-family-meal-stream" hidden aria-hidden="true"><i></i><i></i></div><span class="zg-family-meal-flying-piece" hidden aria-hidden="true"></span></div><p class="zg-family-meal-empty" hidden></p><div class="zg-family-meal-ingredients" role="group"></div><p class="zg-family-meal-stock-note"></p><p class="zg-family-meal-remaining" role="status" aria-live="polite" aria-atomic="true"></p><footer><button type="button" class="zg-family-meal-back"></button><button type="button" class="zg-family-meal-reset"></button><button type="button" class="zg-family-meal-confirm"></button></footer></div>';
    function q(selector) { return dialog.querySelector(selector); }
    q('.zg-family-meal-eyebrow').textContent=t('У огня','Біля вогню');q('h2').textContent=t('Ужин на троих','Вечеря на трьох');
    var instruction=q('.zg-family-meal-instruction'), status=q('.zg-family-meal-remaining');
    var stage=q('.zg-family-meal-serving'),pot=q('.zg-family-meal-pot'),scoop=q('.zg-family-meal-scoop');
    var moving=q('.zg-family-meal-moving-ladle'),stream=q('.zg-family-meal-stream'),flying=q('.zg-family-meal-flying-piece');
    var ladleArt='<span class="zg-family-meal-ladle-art"><img draggable="false" alt=""><span class="zg-family-meal-ladle-cup"><span class="zg-family-meal-ladle-liquid"><span class="zg-family-meal-broth-texture"></span></span></span></span>';
    scoop.innerHTML=ladleArt;moving.innerHTML=ladleArt;
    var ladleLiquid=moving.querySelector('.zg-family-meal-ladle-liquid');
    function liquidLayers(surface){surface.insertAdjacentHTML('afterbegin','<span class="zg-family-meal-liquid-depth" aria-hidden="true"></span>');surface.querySelector('.zg-family-meal-broth-texture').insertAdjacentHTML('afterend','<span class="zg-family-meal-liquid-sheen" aria-hidden="true"></span>');}
    liquidLayers(pot.querySelector('.zg-family-meal-pot-liquid'));liquidLayers(ladleLiquid);
    pot.querySelector('.zg-family-meal-pot-liquid').insertAdjacentHTML('beforeend','<span class="zg-family-meal-scoop-ring" aria-hidden="true"></span><span class="zg-family-meal-scoop-ring second" aria-hidden="true"></span>');
    function image(img,file) {img.src=art+file;img.onerror=function(){img.hidden=true;};}
    image(pot.querySelector('img'),'pot.png');image(scoop.querySelector('img'),'ladle.png');image(moving.querySelector('img'),'ladle.png');
    pot.setAttribute('aria-label',t('Зачерпнуть бульон','Зачерпнути бульйон'));
    scoop.setAttribute('aria-label',t('Взять или положить черпак','Взяти або покласти черпак'));
    var tray=q('.zg-family-meal-ingredients'),pieceButtons={};tray.setAttribute('aria-label',t('Кусочки к супу','Шматочки до супу'));
    var caption=doc.createElement('span');caption.className='zg-family-meal-ingredients-label';caption.textContent=t('Добавить в миску:','Додати до миски:');tray.appendChild(caption);
    stock.forEach(function(item){
      var index=cookedIds.indexOf(item.itemId);if(index<0)return;
      var button=doc.createElement('button');button.type='button';button.className='zg-family-meal-ingredient';button.dataset.mealIngredient=item.itemId;
      var icon=doc.createElement('span');icon.className='zg-family-meal-piece-icon';icon.setAttribute('aria-hidden','true');icon.style.setProperty('--morsel-crop',index*25+'%');
      var label=doc.createElement('span');label.textContent=pieceName(item.itemId);var count=doc.createElement('small');
      button.append(icon,label,count);button.onclick=function(){if(busy||remainingStock(item.itemId)<1)return;clearHover();gesture.drop();selected=selected===item.itemId?null:item.itemId;playSound('clay');render();syncTool();};
      tray.appendChild(button);pieceButtons[item.itemId]={button:button,count:count};
    });
    q('.zg-family-meal-stock-note').textContent=t('Оставшиеся кусочки останутся в котелке.','Решта шматочків залишиться в казанку.');
    if(!stock.length){tray.hidden=true;q('.zg-family-meal-stock-note').hidden=true;}
    function remainingStock(id){var item=stock.find(function(item){return item.itemId===id;});return Math.max(0,(item?item.qty:0)-people.reduce(function(n,person){return n+(toppings[person][id]||0);},0));}
    function sprite(element,id){element.style.setProperty('--morsel-crop',cookedIds.indexOf(id)*25+'%');element.dataset.ingredientId=id;}
    function syncMorsels(container,quantities,variant){
      var wanted=new Set(),index=0;
      Object.keys(quantities).forEach(function(id){
        var type=cookedIds.indexOf(id);if(type<0)return;
        for(var n=0;n<Math.min(quantities[id],12)&&index<24;n++,index++){
          var key=id+':'+n;wanted.add(key);
          var morsel=Array.from(container.children).find(function(el){return el.dataset.pieceKey===key;});
          if(morsel)continue;
          morsel=doc.createElement('span');morsel.className='zg-family-meal-morsel';morsel.dataset.pieceKey=key;sprite(morsel,id);
          var angle=(index*2.39996+variant*.63),radius=index?Math.min(31,13+index*3):13;
          morsel.style.setProperty('--morsel-x',(50+Math.cos(angle)*radius)+'%');morsel.style.setProperty('--morsel-y',(50+Math.sin(angle)*radius*.74)+'%');
          morsel.style.setProperty('--morsel-angle',((index*29+variant*17)%70-35)+'deg');morsel.style.setProperty('--morsel-duration',(5.2+type*.7+n*.17)+'s');morsel.style.setProperty('--morsel-delay',(-type*.83-n*.57-variant*.4)+'s');
          container.appendChild(morsel);
        }
      });
      Array.from(container.children).forEach(function(el){if(!wanted.has(el.dataset.pieceKey))el.remove();});
    }
    var controls={},names={mother:t('Маме','Мамі'),father:t('Отцу','Батькові'),self:t('Себе','Собі')};
    function hunger(person){return core?.hungerLevel?core.hungerLevel(allocation[person],toppings[person]):Math.min(3,allocation[person]);}
    function hungerText(person,level){return [t('Сильный голод','Сильний голод'),t('Голод','Голод'),t('Лёгкий голод','Легкий голод'),person==='mother'?t('Сыта','Сита'):t('Сыт','Ситий')][level];}
    people.forEach(function(person,personIndex){
      var group=doc.createElement('section');group.className='zg-family-meal-place';group.dataset.person=person;
      var bowl=doc.createElement('button');bowl.type='button';bowl.className='zg-family-meal-bowl';bowl.dataset.mealAdd=person;
      bowl.innerHTML='<img class="zg-family-meal-pottery" alt="" draggable="false"><span class="zg-family-meal-soup" aria-hidden="true"><span class="zg-family-meal-broth-texture"></span><span class="zg-family-meal-morsels"></span><span class="zg-family-meal-ripple"></span><span class="zg-family-meal-ripple second"></span></span><span class="zg-family-meal-splash" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="zg-family-meal-steam" aria-hidden="true"><i></i><i></i><i></i></span>';
      liquidLayers(bowl.querySelector('.zg-family-meal-soup'));
      image(bowl.querySelector('img'),'clay-bowl.png');bowl.onclick=function(event){if(selected&&selected!=='ladle')addPiece(person,selected);else if(event.detail===0&&selected==='ladle'&&gesture.state.loaded){pointer=clientPoint(bowl,.5,.5);gesture.aim(person);pour(person);}};group.appendChild(bowl);
      var name=doc.createElement('h3');name.textContent={mother:t('Мама','Мама'),father:t('Отец','Батько'),self:t('Я','Я')}[person];group.appendChild(name);
      var hungerLabel=doc.createElement('p');hungerLabel.className='zg-family-meal-hunger';group.appendChild(hungerLabel);
      var row=doc.createElement('div');row.className='zg-family-meal-adjust';
      var minus=doc.createElement('button');minus.type='button';minus.dataset.mealRemove=person;minus.textContent='−';minus.setAttribute('aria-label',t('Вернуть один черпак: ','Повернути один черпак: ')+names[person].toLowerCase());
      minus.onclick=function(){if(busy||!allocation[person])return;allocation=changeAllocation(allocation,person,-1,shares);if(!allocation[person]){toppings[person]={};pieceHistory[person]=[];}playSound('scoop');render();syncTool();};row.appendChild(minus);
      
      var undo=doc.createElement('button');undo.type='button';undo.dataset.mealRemoveTopping=person;undo.textContent='↶';undo.setAttribute('aria-label',t('Вернуть последний кусочек: ','Повернути останній шматочок: ')+names[person].toLowerCase());
      undo.onclick=function(){if(busy||!pieceHistory[person].length)return;var id=pieceHistory[person].pop();if(--toppings[person][id]===0)delete toppings[person][id];playSound('clay');render();syncTool();};row.appendChild(undo);
      group.appendChild(row);q('.zg-family-meal-bowls').appendChild(group);controls[person]={bowl:bowl,minus:minus,undo:undo,hunger:hungerLabel,index:personIndex};
    });
    var back=q('.zg-family-meal-back'),reset=q('.zg-family-meal-reset'),confirm=q('.zg-family-meal-confirm');
    back.textContent=t('Пока отойти','Поки відійти');reset.textContent=t('Разделить заново','Поділити наново');confirm.textContent=t('Подать ужин','Подати вечерю');
    function render(){
      var remaining=shares-total(allocation),locked=busy;
      if(!busy&&selected!=='ladle')gesture.drop();
      var isPiece=selected&&selected!=='ladle';
      dialog.classList.toggle('is-pouring',busy);dialog.classList.toggle('has-ladle',selected==='ladle');dialog.classList.toggle('has-piece',!!isPiece);dialog.setAttribute('aria-busy',String(busy));
      people.forEach(function(person){var item=controls[person],count=allocation[person],level=hunger(person);
        item.bowl.dataset.shareCount=String(count);item.bowl.dataset.hungerLevel=String(level);item.bowl.style.setProperty('--meal-fill',count/shares);item.bowl.classList.toggle('is-empty',!count);
        item.bowl.querySelector('.zg-family-meal-soup').hidden=!count;item.hunger.textContent=hungerText(person,level);item.hunger.dataset.level=String(level);
        item.bowl.setAttribute('aria-label',names[person]+': '+hungerText(person,level)+'. '+(isPiece?t('Добавить: ','Додати: ')+pieceName(selected):t('Налить один черпак','Налити один черпак')));
        item.bowl.disabled=locked||!ingredients.length||(isPiece&&(!count||remainingStock(selected)<1));
        item.minus.disabled=locked||!count;item.undo.disabled=locked||!pieceHistory[person].length;item.minus.hidden=!count;item.undo.hidden=!pieceHistory[person].length;
        syncMorsels(item.bowl.querySelector('.zg-family-meal-morsels'),toppings[person],item.index);
      });
      var inPot=Math.max(0,remaining-(gesture.state.loaded?1:0));
      pot.style.setProperty('--pot-fill',inPot/shares);pot.dataset.remainingShares=String(remaining);pot.classList.toggle('is-empty',!inPot);
      pot.disabled=locked||!remaining||!ingredients.length;scoop.disabled=locked||!ingredients.length||(!remaining&&selected!=='ladle');scoop.setAttribute('aria-pressed',String(selected==='ladle'));
      q('.zg-family-meal-pot-label').textContent=remaining?t('Общий ужин','Спільна вечеря'):t('Бульон разлит','Бульйон розлито');
      var left={};stock.forEach(function(item){var count=remainingStock(item.itemId);left[item.itemId]=count;var control=pieceButtons[item.itemId];if(control){control.count.textContent='× '+count;control.button.dataset.stock=String(count);control.button.disabled=locked||!count;control.button.setAttribute('aria-pressed',String(selected===item.itemId));control.button.setAttribute('aria-label',pieceName(item.itemId)+t('. Осталось: ','. Залишилося: ')+count);}});syncMorsels(pot.querySelector('.zg-family-meal-morsels'),left,2);
      instruction.textContent=isPiece?t('Добавить в миску','Додати до миски'):selected==='ladle'?(gesture.state.loaded?t('Поднеси к миске','Піднеси до миски'):remaining?t('Опусти черпак в котелок','Опусти черпак у казанок'):t('Бульон разлит','Бульйон розлито')):remaining?t('Возьми черпак','Візьми черпак'):'';
      status.textContent=busy?(gesture.state.phase==='scooping'?t('Зачерпываю','Зачерпую'):t('Наливаю','Наливаю')):instruction.textContent;
      reset.hidden=!total(allocation);reset.disabled=locked||!total(allocation);confirm.disabled=locked||!ingredients.length||!valid(allocation,shares)||(core?.validToppings&&!core.validToppings(ingredients,allocation,toppings));
    }
    function animate(element,frames,options){if(closed||reduced||!element.animate)return Promise.resolve();var animation=element.animate(frames,options);animations.add(animation);return animation.finished.catch(function(){}).finally(function(){animations.delete(animation);animation.cancel();});}
    function playSound(kind){
      if(!config.sound||closed||!(w.AudioContext||w.webkitAudioContext))return;
      try{
        soundContext=soundContext||new(w.AudioContext||w.webkitAudioContext)();soundContext.resume().catch(function(){});
        var context=soundContext,now=context.currentTime,duration=kind==='pour'?.48:kind==='scoop'?.22:.13;
        function envelope(node,peak,filter){var gain=context.createGain();gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(peak,now+.018);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);if(filter){node.connect(filter);filter.connect(gain);}else node.connect(gain);gain.connect(context.destination);audioNodes.add(node);node.onended=function(){audioNodes.delete(node);node.disconnect();gain.disconnect();if(filter)filter.disconnect();};node.start(now);node.stop(now+duration+.025);}
        if(kind==='pour'||kind==='scoop'){var buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate),samples=buffer.getChannelData(0);for(var i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(.45+.2*Math.sin(i/context.sampleRate*53));var source=context.createBufferSource();source.buffer=buffer;var filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.setValueAtTime(kind==='pour'?1550:850,now);filter.frequency.exponentialRampToValueAtTime(420,now+duration);envelope(source,kind==='pour'?.028:.018,filter);}
        var tone=context.createOscillator();tone.type=kind==='clay'?'triangle':'sine';tone.frequency.setValueAtTime(kind==='clay'?570:kind==='plop'?210:145,now);tone.frequency.exponentialRampToValueAtTime(kind==='clay'?330:65,now+duration);envelope(tone,kind==='clay'?.012:.023);
      }catch(_){/* Optional audio must never interrupt dinner. */}
    }
    function positionOf(element,x,y){var box=element.getBoundingClientRect(),base=stage.getBoundingClientRect();return{x:box.left-base.left+box.width*x,y:box.top-base.top+box.height*y};}
    function transform(point,angle){return'translate('+point.x+'px,'+point.y+'px) rotate('+angle+'deg)';}
    function prepareLadle(){var size=Math.min(scoop.clientWidth,scoop.clientHeight)||110;moving.style.width=moving.style.height=size+'px';return size;}
    function clientPoint(element,x,y){var box=element.getBoundingClientRect();return{x:box.left+box.width*x,y:box.top+box.height*y};}
    function pointerPosition(size,point){point=point||pointer;var base=stage.getBoundingClientRect();return{x:point.x-base.left-size*.262,y:point.y-base.top-size*.6945};}
    function restPosition(size){var center=positionOf(scoop,.5,.5);return{x:center.x-size/2,y:center.y-size/2};}
    function liquidFrame(level){return{transform:'translateY('+((1-level)*47)+'%) scale('+(.68+level*.32)+','+(.3+level*.7)+')',opacity:level};}
    function setLiquid(level){var frame=liquidFrame(level);ladleLiquid.style.transform=frame.transform;ladleLiquid.style.opacity=frame.opacity;moving.dataset.fill=String(level);}
    async function changeLiquid(from,to,duration){setLiquid(to);await animate(ladleLiquid,[liquidFrame(from),liquidFrame(to)],{duration:duration,easing:'ease-in-out'});}
    function pulse(element,cls,duration){
      var prior=settleTimers.get(element);if(prior){w.clearTimeout(prior.timer);element.classList.remove(prior.cls);}
      element.classList.add(cls);var id=w.setTimeout(function(){element.classList.remove(cls);settleTimers.delete(element);},duration);
      settleTimers.set(element,{timer:id,cls:cls});
    }
    function stopSway(){if(swayFrame)w.cancelAnimationFrame(swayFrame);swayFrame=0;swayLast=0;swayTilt=swayVelocity=swayTarget=0;moving.style.setProperty('--ladle-slosh','0deg');}
    function sway(time){
      swayFrame=0;if(closed||reduced||!gesture.state.loaded||gesture.state.phase!=='carrying'){stopSway();return;}
      var dt=Math.min(.032,Math.max(.001,swayLast?(time-swayLast)/1000:.016));swayLast=time;
      if(!pointerSample||time-pointerSample.time>85)swayTarget=0;
      swayVelocity+=((swayTarget-swayTilt)*95-swayVelocity*16)*dt;swayTilt+=swayVelocity*dt;
      moving.style.setProperty('--ladle-slosh',swayTilt.toFixed(3)+'deg');
      if(Math.abs(swayTarget)+Math.abs(swayTilt)+Math.abs(swayVelocity)>.015)swayFrame=w.requestAnimationFrame(sway);else stopSway();
    }
    function noteMotion(point){
      var time=w.performance.now();
      if(!reduced&&pointerSample&&gesture.state.loaded&&gesture.state.phase==='carrying'){
        var dt=Math.max(12,time-pointerSample.time),vx=(point.x-pointerSample.x)/dt;
        swayTarget=Math.max(-4.5,Math.min(4.5,-vx*3.2));if(!swayFrame)swayFrame=w.requestAnimationFrame(sway);
      }
      pointerSample={x:point.x,y:point.y,time:time};
    }
    function syncTool(){
      if(closed)return;
      var held=selected==='ladle'&&gesture.state.held,size=prepareLadle();
      if(!held){setLiquid(0);moving.dataset.phase='resting';stopSway();}
      else if(gesture.state.phase!=='carrying')stopSway();
      scoop.classList.toggle('is-lifted',held);moving.hidden=!held;
      if(held){
        moving.dataset.phase=gesture.state.phase;
        var position=pourAnchor?pointerPosition(size,pourAnchor):pointer?pointerPosition(size):restPosition(size);
        moving.style.transform=transform(position,toolAngle);
        if(pourAnchor)positionStream(position,size);
      }
    }
    function positionStream(point,size){
      var radians=toolAngle*Math.PI/180,lipX=.262+Math.cos(radians)*.04-Math.sin(radians)*.115,lipY=.6945+Math.sin(radians)*.04+Math.cos(radians)*.115;
      stream.style.left=(point.x+size*lipX-4)+'px';stream.style.top=(point.y+size*lipY-4)+'px';
    }
    function zones(){var result={pot:pot.querySelector('.zg-family-meal-pot-liquid').getBoundingClientRect()};people.forEach(function(person){result[person]=controls[person].bowl.getBoundingClientRect();});return result;}
    function clearHover(){if(hoverTimer!==null)w.clearTimeout(hoverTimer);hoverTimer=null;hoverTarget=null;}
    function trackGesture(){
      if(closed||busy||selected!=='ladle'||!pointer||total(allocation)>=shares){clearHover();return;}
      var target=gesture.move(pointer,zones());
      if(target===hoverTarget)return;
      clearHover();if(!target)return;hoverTarget=target;
      hoverTimer=w.setTimeout(function(){hoverTimer=null;hoverTarget=null;if(closed||busy||gesture.move(pointer,zones())!==target)return;if(target==='pot')scoopBroth();else pour(target);},150);
    }
    async function scoopBroth(){
      if(closed||busy||selected!=='ladle'||!ingredients.length||total(allocation)>=shares||!gesture.begin('pot'))return;
      var ticket=++scoopSequence;clearHover();scoopActive=true;busy=true;toolAngle=-12;render();syncTool();
      var surface=zones().pot,at=pointer||clientPoint(pot.querySelector('.zg-family-meal-pot-liquid'),.5,.5);
      pot.style.setProperty('--scoop-x',Math.max(4,Math.min(96,(at.x-surface.left)/surface.width*100))+'%');
      pot.style.setProperty('--scoop-y',Math.max(4,Math.min(96,(at.y-surface.top)/surface.height*100))+'%');
      moving.classList.remove('is-lifting');moving.classList.add('is-dipping');pot.classList.add('is-scooping');playSound('scoop');
      setLiquid(1);
      await animate(ladleLiquid,[Object.assign(liquidFrame(0),{offset:0}),Object.assign(liquidFrame(0),{offset:.22}),Object.assign(liquidFrame(.86),{offset:.8}),Object.assign(liquidFrame(1),{offset:1})],{duration:620,easing:'ease-in-out'});
      if(closed||ticket!==scoopSequence)return;
      if(!pointer||!insideEllipse(pointer,zones().pot)||gesture.state.phase!=='scooping'){interruptScoop();return;}
      gesture.finish();scoopActive=false;pot.classList.remove('is-scooping');moving.classList.remove('is-dipping');
      pulse(moving,'is-lifting',260);pulse(pot,'is-disturbed',650);busy=false;pointerSample=null;render();syncTool();
    }
    function interruptScoop(){
      if(!scoopActive)return;
      scoopSequence++;scoopActive=false;gesture.cancel();animations.forEach(function(animation){animation.cancel();});setLiquid(0);
      moving.classList.remove('is-dipping');pot.classList.remove('is-scooping');pulse(moving,'is-lifting',260);pulse(pot,'is-disturbed',650);
      busy=false;toolAngle=-12;render();syncTool();
    }
    function chooseLadle(event){
      if(busy||closed||!ingredients.length)return;
      clearHover();
      if(selected==='ladle'){selected=null;gesture.drop();setLiquid(0);render();syncTool();return;}
      if(total(allocation)>=shares)return;
      selected='ladle';pointer=event?.detail&&Number.isFinite(event.clientX)?{x:event.clientX,y:event.clientY}:null;
      gesture.take(pointer);toolAngle=-12;setLiquid(0);render();syncTool();
    }
    async function pour(person){
      if(closed||busy||selected!=='ladle'||!ingredients.length||total(allocation)>=shares||!controls[person]||!gesture.begin(person))return;
      clearHover();busy=true;var bowl=controls[person].bowl;
      pourAnchor=pointer?{x:pointer.x,y:pointer.y}:clientPoint(bowl,.5,.5);toolAngle=-28;render();syncTool();
      // Tilt where the player placed the cup. The stream starts at its actual rim.
      stream.hidden=false;bowl.classList.add('is-receiving');playSound('pour');
      await Promise.all([changeLiquid(1,0,480),animate(stream,[{opacity:0,scale:'0.5 0.2'},{opacity:1,scale:'1 1',offset:.15},{opacity:.9,scale:'.75 1',offset:.7},{opacity:0,scale:'.2 1'}],{duration:480,easing:'ease-out'})]);if(closed)return;
      gesture.finish();allocation=changeAllocation(allocation,person,1,shares);stream.hidden=true;bowl.classList.remove('is-receiving');
      pourAnchor=null;toolAngle=-12;busy=false;render();syncTool();pulse(bowl,'is-settling',1100);
    }
    async function addPiece(person,id){
      if(closed||busy||!allocation[person]||remainingStock(id)<1)return;
      busy=true;render();playSound('clay');var bowl=controls[person].bowl,button=pieceButtons[id].button;
      if(!reduced){var start=positionOf(button,.5,.5),target=positionOf(bowl,.5,.57);sprite(flying,id);flying.hidden=false;flying.style.left=(start.x-18)+'px';flying.style.top=(start.y-18)+'px';
        await animate(flying,[{transform:'translate(0,0) scale(.85)',opacity:1},{transform:'translate('+(target.x-start.x)*.5+'px,'+((target.y-start.y)*.5-35)+'px) scale(1.05)',offset:.5},{transform:'translate('+(target.x-start.x)+'px,'+(target.y-start.y)+'px) scale(.65)',opacity:.9}],{duration:360,easing:'ease-in',fill:'forwards'});if(closed)return;}
      flying.hidden=true;toppings[person][id]=(toppings[person][id]||0)+1;pieceHistory[person].push(id);if(!remainingStock(id))selected=null;bowl.classList.add('is-receiving');render();playSound('plop');
      await animate(bowl.querySelector('.zg-family-meal-ripple'),[{transform:'scale(.2)',opacity:.9},{transform:'scale(1.4)',opacity:0}],{duration:300,easing:'ease-out'});if(closed)return;
      bowl.classList.remove('is-receiving');busy=false;render();syncTool();
    }
    scoop.onclick=chooseLadle;
    pot.onclick=function(event){
      if(busy||selected!=='ladle'||gesture.state.loaded)return;
      if(event.detail===0){pointer=clientPoint(pot.querySelector('.zg-family-meal-pot-liquid'),.5,.5);gesture.aim('pot');scoopBroth();}
    };
    dialog.addEventListener('pointermove',function(event){if(event.pointerType==='touch')return;pointer={x:event.clientX,y:event.clientY};noteMotion(pointer);if(scoopActive){gesture.move(pointer,zones());if(gesture.state.phase!=='scooping')interruptScoop();}syncTool();trackGesture();},true);
    // Touch and assistive/native clicks can arrive without a preceding pointermove.
    // Use their actual position and the same liquid hit test, never a target's centre.
    stage.addEventListener('pointerdown',function(event){if(selected!=='ladle'||busy||event.button!==0||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;pointer={x:event.clientX,y:event.clientY};syncTool();trackGesture();});
    dialog.addEventListener('pointerleave',function(){clearHover();pointer=null;pointerSample=null;interruptScoop();});
    dialog.addEventListener('contextmenu',function(event){if(selected!=='ladle'||busy)return;event.preventDefault();clearHover();selected=null;gesture.drop();render();syncTool();});
    function layoutChanged(){clearHover();pointerSample=null;interruptScoop();syncTool();}
    w.addEventListener('resize',layoutChanged);dialog.addEventListener('scroll',layoutChanged);
    function cleanup(){if(closed)return;closed=true;scoopSequence++;scoopActive=false;stopSway();clearHover();settleTimers.forEach(function(entry){w.clearTimeout(entry.timer);});settleTimers.clear();w.removeEventListener('resize',layoutChanged);dialog.removeEventListener('scroll',layoutChanged);gesture.drop();animations.forEach(function(animation){animation.cancel();});animations.clear();audioNodes.forEach(function(node){try{node.stop();}catch(_){}node.disconnect();});audioNodes.clear();if(soundContext){soundContext.close().catch(function(){});soundContext=null;}if(dialog.open&&typeof dialog.close==='function')dialog.close();dialog.remove();if(priorFocus?.isConnected&&typeof priorFocus.focus==='function')priorFocus.focus({preventScroll:true});}
    function finish(result){if(closed)return;cleanup();if(typeof onDone==='function')onDone(result);}
    back.onclick=function(){finish({status:'cancelled'});};reset.onclick=function(){if(busy)return;allocation=empty();toppings=emptyToppings();pieceHistory={mother:[],father:[],self:[]};clearHover();selected=null;gesture.drop();playSound('clay');render();syncTool();};
    confirm.onclick=function(){if(busy||!ingredients.length||!valid(allocation,shares)||(core?.validToppings&&!core.validToppings(ingredients,allocation,toppings)))return;finish({status:'confirmed',allocation:createAllocation(allocation,shares),shares:shares,toppings:JSON.parse(JSON.stringify(toppings))});};
    dialog.addEventListener('cancel',function(event){event.preventDefault();finish({status:'cancelled'});});dialog.addEventListener('close',function(){if(!closed)finish({status:'cancelled'});});
    dialog.addEventListener('keydown',function(event){event.stopPropagation();if(event.key==='Tab')dialog.classList.add('is-keyboard');if(event.key==='Escape'){event.preventDefault();finish({status:'cancelled'});return;}if(event.key!=='Tab')return;var available=Array.from(dialog.querySelectorAll('button:not(:disabled)')).filter(function(button){return button.getClientRects().length;});var first=available[0],last=available[available.length-1];if(event.shiftKey&&(doc.activeElement===first||!dialog.contains(doc.activeElement))){event.preventDefault();last?.focus();}else if(!event.shiftKey&&(doc.activeElement===last||!dialog.contains(doc.activeElement))){event.preventDefault();first?.focus();}});
    ['keyup','pointerdown','pointerup','click'].forEach(function(type){dialog.addEventListener(type,function(event){if(type==='pointerdown')dialog.classList.remove('is-keyboard');event.stopPropagation();});});
    if(!ingredients.length){stage.hidden=true;tray.hidden=true;q('.zg-family-meal-stock-note').hidden=true;q('.zg-family-meal-empty').hidden=false;q('.zg-family-meal-empty').textContent=t('Пока нечего положить на стол.','Поки нічого покласти на стіл.');status.hidden=instruction.hidden=reset.hidden=confirm.hidden=true;}
    parent.appendChild(dialog);render();if(typeof dialog.showModal==='function')dialog.showModal();else{dialog.setAttribute('open','');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');}dialog.tabIndex=-1;(ingredients.length?dialog:back).focus({preventScroll:true});return cleanup;
  }
  var api = { open: open, valid: valid, createAllocation: createAllocation, changeAllocation: changeAllocation, total: total, insideEllipse: insideEllipse, createLadleGesture: createLadleGesture };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (w) w.ZargotaFamilyMeal = api;
})(typeof window === 'undefined' ? globalThis : window);
