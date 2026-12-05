(function(w){
  'use strict';
  var api,user='',roles={},threads={},drafts={},stops=[],epoch=0,selected='',expanded=false,root,resolveName,launcherUntil=0,launcherTimer;
  var icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 6l9 7 9-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  function t(ru,uk){return w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?uk:ru;}
  function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
  function entries(id){return Object.entries((threads[id]||{}).messages||{}).sort(function(a,b){return a[1].createdAt-b[1].createdAt||a[0].localeCompare(b[0]);});}
  function chatEntries(id){
    return entries(id).filter(([key,msg])=>!(msg.role==='master'&&invitation(msg.text))&&!(msg.role==='player'&&readReport(key)));
  }
  function unread(id){var seen=((threads[id]||{}).read||{})[user]||0;return chatEntries(id).filter(function(pair){return pair[1].senderUid!==user&&pair[1].createdAt>seen;}).length;}
  function name(id){return roles[id]==='player'?t('Мастер','Майстер'):(resolveName&&resolveName(id)||t('Игрок','Гравець'));}
  function button(label,fn,cls){var n=el('button',cls,label);n.type='button';n.addEventListener('click',fn);return n;}
  const lockInvites = ['Мини-игра: Воронёный замок', 'Мінігра: Воронений замок'];
  const lockName = () => t('Вскрыть замок','Відімкнути замок');
  let lockDialog = null;
  const lockLevels = {easy:['Лёгкая','Легка'],normal:['Обычная','Звичайна'],hard:['Сложная','Складна']};
  function lockLevel(value) { return Object.hasOwn(lockLevels,value) ? value : 'normal'; }
  function lockAttempts(value){
    const n=Number(value);
    return Number.isInteger(n)&&n>=1&&n<=10?n:3;
  }
  function invitation(text){
    const [base,levelText,countText]=text.split(' · ');
    const language=lockInvites.indexOf(base);
    if(language<0)return null;
    const level=levelText?Object.keys(lockLevels).find(k=>lockLevels[k][language]===levelText):'normal';
    if(!level)return null;
    return {level,total:lockAttempts(countText?.match(/^(?:Попытки|Спроби): (\d+)$/)?.[1])};
  }
  function resultText(kind,used,total){
    if(kind==='opened')return t('Замок открыт','Замок відкрито');
    return (used>=total?t('Отмычка сломалась. Попытки закончились','Відмичка зламалася. Спроби закінчилися'):
      t('Отмычка сломалась. Осталось попыток: ','Відмичка зламалася. Залишилося спроб: ')+(total-used));
  }
  function reportId(invite,used,kind){return 'lock_'+invite+'_'+used+'_'+kind;}
  function readReport(key){
    const m=/^lock_([\w-]{16,50})_(\d{1,2})_(opened|broken)$/.exec(key);
    return m&&{invite:m[1],used:Number(m[2]),kind:m[3]};
  }
  let pending=[],sending=false,retryTimer;
  function pendingKey(){return 'zg-lock-reports-v1:'+user;}
  function storeReports(){try{localStorage.setItem(pendingKey(),JSON.stringify(pending));}catch(_){}}
  async function flushReports(){
    if(sending||!api)return;
    const item=pending.find(r=>roles[r.sheetId]==='player');
    if(!item)return;
    const session=epoch;
    sending=true;
    let delay=1100;
    try{
      await api.call({action:'message',sheetId:item.sheetId,messageId:item.messageId,text:item.text});
      if(epoch!==session)return;
      const thread=threads[item.sheetId]||(threads[item.sheetId]={});
      const messages=thread.messages||(thread.messages={});
      messages[item.messageId]||={role:'player',senderUid:user,text:item.text,createdAt:Date.now()};
      pending=pending.filter(r=>r.messageId!==item.messageId);
      storeReports();
      paint();
    }catch(_){delay=3500;}
    finally{if(epoch===session){sending=false;clearTimeout(retryTimer);if(pending.length)retryTimer=setTimeout(flushReports,delay);}}
  }
  function progress(id,invite){
    const keys=entries(id).filter(([,m])=>m.role==='player').map(([key])=>key)
      .concat(pending.filter(r=>r.sheetId===id).map(r=>r.messageId));
    let used=0,opened=false;
    for(const key of keys){const r=readReport(key);if(r?.invite===invite){used=Math.max(used,r.used);opened||=r.kind==='opened';}}
    return {used,opened};
  }
  function lockAlert(id,report,total){
    let stack=document.querySelector('.zg-lock-alerts');
    if(!stack){stack=el('aside','zg-lock-alerts');stack.setAttribute('aria-live','polite');document.body.append(stack);}
    const outcome=report.kind==='opened'?'opened':report.used>=total?'failed':'broken';
    const note=el('div','zg-lock-alert');
    note.dataset.outcome=outcome;
    const mark=el('span','zg-lock-mark',{opened:'✓',failed:'×',broken:'!'}[outcome]);
    mark.setAttribute('aria-hidden','true');
    const details=el('div','zg-lock-notice-text');
    details.append(el('small','',name(id)),el('strong','',resultText(report.kind,report.used,total)));
    note.append(mark,details);
    stack.append(note);setTimeout(()=>note.remove(),7500);
  }
  let incomingLocks=[],handledLocks=new Set();
  let lockScript;
  function loadLockGame(){
    if(w.ZargotaLockGame)return Promise.resolve(w.ZargotaLockGame);
    if(!lockScript){
      lockScript=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='gm-lock-game.js?v=10';
        script.onload=()=>resolve(w.ZargotaLockGame);
        script.onerror=()=>{script.remove();lockScript=null;reject(new Error('lock-load'));};
        document.head.append(script);
      });
    }
    return lockScript;
  }
  function rememberClosed(sheetId,inviteId){
    handledLocks.add(sheetId+'/'+inviteId);
    try{localStorage.setItem('zg-closed-locks:'+user,JSON.stringify(Array.from(handledLocks).slice(-250)));}catch(_){}
  }
  function presentNextLock(){
    if(document.hidden||lockDialog?.isConnected)return;
    while(incomingLocks.length){
      const job=incomingLocks.shift();
      const state=progress(job.id,job.key);
      if(roles[job.id]!=='player'||handledLocks.has(job.id+'/'+job.key)||state.opened||state.used>=job.lock.total)continue;
      openLock(job.lock.level,job.lock.total,job.id,job.key);
      break;
    }
  }
  function openLock(level,attempts,sheetId,inviteId) {
    const total=lockAttempts(attempts);
    const assigned=!!inviteId && roles[sheetId]==='player';
    const state=assigned?progress(sheetId,inviteId):{used:0,opened:false};
    if(state.opened||state.used>=total)return;
    if (lockDialog?.isConnected) return;
    const dialog = document.createElement('dialog');
    lockDialog = dialog;
    dialog.className = 'zg-lock-dialog';
    dialog.setAttribute('aria-label', lockName());
    const exitPrompt=document.createElement('dialog');
    exitPrompt.className='zg-lock-exit';
    const question=el('p','',t('Выйти из замка?','Вийти із замка?'));
    question.id='zg-lock-exit-title';exitPrompt.setAttribute('aria-labelledby',question.id);
    const stay=button(t('Продолжить','Продовжити'),()=>{exitPrompt.close();scene.focus({preventScroll:true});});
    const leave=button(t('Выйти','Вийти'),()=>{exitPrompt.close();dialog.close();});
    exitPrompt.append(question,stay,leave);
    function askExit(){if(!finishTimer&&!exitPrompt.open){exitPrompt.showModal();stay.focus();}}
    dialog.addEventListener('cancel',event=>{if(event.target===dialog){event.preventDefault();askExit();}});
    const close = button('×', askExit);
    close.setAttribute('aria-label',t('Закрыть замок','Закрити замок'));
    const session=epoch;
    const scene=el('div','zg-lock-scene');
    scene.tabIndex=-1;
    scene.dataset.zgSound='custom';
    const params=new URLSearchParams({lang:t('ru','uk'),difficulty:lockLevel(level),attempts:total,used:state.used});
    let finishTimer=0,dispose;
    function finish(opened){
      if(exitPrompt.open)exitPrompt.close();
      close.disabled=true;
      // Return to the sheet as soon as the door has lifted.
      finishTimer=setTimeout(()=>{
        dialog.classList.add('is-leaving');
        finishTimer=setTimeout(()=>dialog.close(),220);
      },opened?1480:800);
    }
    function receive(data){
      if(!dialog.open||!['opened','broken'].includes(data.kind)||state.opened||state.used>=total)return;
      if(data.used!==state.used+(data.kind==='broken'?1:0))return;
      state.used=data.used;state.opened=data.kind==='opened';
      if(state.opened||state.used===total)finish(state.opened);
      if(!assigned)return;
      const messageId=reportId(inviteId,state.used,data.kind);
      const text=resultText(data.kind,state.used,total);
      pending.push({sheetId,messageId,text});
      storeReports();paint();flushReports();
    }
    dialog.append(close,scene,exitPrompt);
    dialog.addEventListener('close', () => { clearTimeout(finishTimer);dispose?.();dialog.remove(); if(lockDialog === dialog) lockDialog = null;
      if(epoch===session&&assigned)rememberClosed(sheetId,inviteId);
      presentNextLock(); }, {once:true});
    document.body.append(dialog);
    dialog.showModal();
    scene.focus({preventScroll:true});
    function mountScene(){
      loadLockGame().then(game=>{
        if(dialog.open)dispose=game.mount(scene,params,receive);
      }).catch(()=>{
        if(!dialog.open)return;
        const retry=button(t('Загрузить замок ещё раз','Завантажити замок ще раз'),()=>{retry.remove();mountScene();});
        scene.append(retry);
      });
    }
    mountScene();
  }
  function canInviteLock(id) { return !!api && roles[id] === 'master'; }
  function inviteLock(id,level,attempts) {
    if (!canInviteLock(id)) return Promise.reject(new Error('access-denied'));
    return api.call({action:'message', sheetId:id, messageId:'lockInvite_'+w.crypto.randomUUID(), text:t(...lockInvites) + ' · ' + t(...lockLevels[lockLevel(level)])+' · '+t('Попытки: ','Спроби: ')+lockAttempts(attempts)});
  }
  function ensure(){
    if(root)return;
    root=el('aside','zg-chat');root.id='zg-player-chat';
    var launcher=button('',function(){expanded=!expanded;paint();},'zg-chat-launcher');launcher.innerHTML=icon+'<span></span>';root.append(launcher);
    var panel=el('section','zg-chat-panel');panel.hidden=true;panel.setAttribute('aria-label',t('Переписка с мастером и игроками','Листування з майстром і гравцями'));
    var head=el('header'),title=el('strong','zg-chat-title');head.append(title);
    var close=button('×',function(){expanded=false;paint();returnFocus(launcher);},'zg-chat-close');close.setAttribute('aria-label',t('Свернуть чат','Згорнути чат'));head.append(close);panel.append(head);
    var select=el('select','zg-chat-select');select.setAttribute('aria-label',t('Выберите игрока','Виберіть гравця'));select.addEventListener('change',function(){open(select.value);});panel.append(select);
    var log=el('div','zg-chat-log');log.setAttribute('role','log');log.setAttribute('aria-live','polite');log.setAttribute('aria-relevant','additions');log.addEventListener('scroll',read);panel.append(log);
    panel.append(el('p','zg-chat-note',t('Личная переписка · последние 50 сообщений','Особисте листування · останні 50 повідомлень')));
    var form=el('form','zg-chat-form'),input=el('textarea');input.rows=2;input.maxLength=500;input.placeholder=t('Короткое сообщение…','Коротке повідомлення…');input.setAttribute('aria-label',t('Сообщение','Повідомлення'));
    input.addEventListener('input',function(){var d=drafts[selected]||(drafts[selected]={});d.text=input.value;d.id=null;root.querySelector('.zg-chat-error').textContent='';});
    form.append(input);var send=el('button','zg-chat-send',t('Отправить','Надіслати'));send.type='submit';form.append(send);form.addEventListener('submit',sendMessage);panel.append(form);
    var error=el('p','zg-chat-error');error.setAttribute('role','status');panel.append(error);root.append(panel);document.body.append(root);
    root.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();expanded=false;paint();returnFocus(launcher);}});
    root.addEventListener('click',function(e){e.stopPropagation();});
    viewport();
  }
  function signalMessage(){launcherUntil=Date.now()+10000;clearTimeout(launcherTimer);launcherTimer=setTimeout(paint,10000);}
  function returnFocus(launcher){if(!launcher.hidden)launcher.focus({preventScroll:true});}
  function viewport(){if(!root)return;var v=w.visualViewport;root.style.setProperty('--chat-keyboard',Math.max(0,v?w.innerHeight-v.height-v.offsetTop:0)+'px');root.style.setProperty('--chat-view-height',(v?v.height:w.innerHeight)+'px');root.style.setProperty('--chat-clearance',v&&w.innerHeight-v.height>150?'24px':'110px');}
  function paint(){
    if(!root||!user)return;
    var ids=Object.keys(roles),count=ids.reduce(function(n,id){return n+unread(id);},0),launcher=root.querySelector('.zg-chat-launcher');
    launcher.querySelector('span').textContent=count?String(count):t('Чат','Чат');launcher.setAttribute('aria-label',t('Сообщения','Повідомлення')+(count?': '+count:''));launcher.classList.toggle('has-unread',count>0);launcher.setAttribute('aria-expanded',String(expanded));
    var panel=root.querySelector('.zg-chat-panel');panel.hidden=!expanded;launcher.hidden=expanded||Date.now()>=launcherUntil;
    if(!expanded)return;
    root.querySelector('.zg-chat-panel').setAttribute('aria-label',t('Переписка с мастером и игроками','Листування з майстром і гравцями'));
    root.querySelector('.zg-chat-close').setAttribute('aria-label',t('Свернуть чат','Згорнути чат'));
    root.querySelector('.zg-chat-select').setAttribute('aria-label',t('Выберите игрока','Виберіть гравця'));
    root.querySelector('.zg-chat-note').textContent=t('Личная переписка · последние 50 сообщений','Особисте листування · останні 50 повідомлень');
    root.querySelector('textarea').placeholder=t('Короткое сообщение…','Коротке повідомлення…');
    root.querySelector('textarea').setAttribute('aria-label',t('Сообщение','Повідомлення'));
    root.querySelector('.zg-chat-title').textContent=name(selected);
    var select=root.querySelector('select');select.hidden=ids.length<2;
    ids.forEach(function(id){var option=Array.from(select.options).find(function(o){return o.value===id;});if(!option){option=el('option');option.value=id;select.append(option);}option.textContent=name(id)+(unread(id)?' · '+unread(id):'');});select.value=selected;
    var log=root.querySelector('.zg-chat-log'),rows=chatEntries(selected),nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<32;
    if(log.dataset.sheet!==selected){log.replaceChildren();log.dataset.sheet=selected;nearBottom=true;}
    var present=new Set(rows.map(function(p){return p[0];}));Array.from(log.children).forEach(function(n){if(!present.has(n.dataset.message))n.remove();});
    rows.forEach(function(pair){const existing=Array.from(log.children).find(n=>n.dataset.message===pair[0]);if(existing)return;var msg=pair[1],node=el('article','zg-chat-message'+(msg.senderUid===user?' is-own':''));node.dataset.message=pair[0];node.append(el('p','',msg.text));var at=new Date(msg.createdAt).toLocaleTimeString(t('ru-RU','uk-UA'),{hour:'2-digit',minute:'2-digit'});node.append(el('small','', (msg.senderUid===user?t('Вы','Ви'):name(selected))+' · '+at));log.append(node);});
    if(!rows.length)log.append(el('p','zg-chat-empty',t('Здесь можно написать короткое сообщение.','Тут можна написати коротке повідомлення.')));
    var d=drafts[selected]||{},input=root.querySelector('textarea');if(input.dataset.sheet!==selected){input.value=d.text||'';input.dataset.sheet=selected;root.querySelector('.zg-chat-error').textContent='';}input.disabled=!!d.sending;root.querySelector('.zg-chat-send').disabled=!!d.sending;root.querySelector('.zg-chat-send').textContent=d.sending?t('Отправка…','Надсилання…'):t('Отправить','Надіслати');
    if(nearBottom)log.scrollTop=log.scrollHeight;read();
  }
  var reading={};
  function read(){
    if(!api||!expanded||document.visibilityState==='hidden'||!selected)return;
    var log=root.querySelector('.zg-chat-log');if(log.scrollHeight-log.scrollTop-log.clientHeight>32)return;
    var rows=chatEntries(selected),at=rows.length&&rows[rows.length-1][1].createdAt,id=selected,e=epoch;
    if(!at||!unread(id)||reading[id]>=at)return;reading[id]=at;
    api.readMessages(id,at).catch(function(){if(e===epoch)delete reading[id];});
  }
  async function sendMessage(event){
    event.preventDefault();if(!api||!roles[selected])return;
    var id=selected,d=drafts[id]||(drafts[id]={}),input=root.querySelector('textarea'),text=input.value.trim();if(!text||d.sending)return;
    if(!navigator.onLine){root.querySelector('.zg-chat-error').textContent=t('Нет связи. Текст сохранён здесь — отправьте после подключения.','Немає зв’язку. Текст збережено тут — надішліть після підключення.');return;}
    var e=epoch;d.text=input.value;d.id=d.id||w.crypto.randomUUID();d.sending=true;paint();
    try{await api.call({action:'message',sheetId:id,messageId:d.id,text:text});if(e!==epoch)return;signalMessage();drafts[id]={};if(selected===id){input.value='';root.querySelector('.zg-chat-error').textContent='';}}
    catch(error){if(e!==epoch)return;if(selected===id)root.querySelector('.zg-chat-error').textContent=/message-rate-limit/.test(String(error.message))?t('Подождите секунду и отправьте ещё раз.','Зачекайте секунду й надішліть ще раз.'):t('Не удалось отправить. Текст сохранён — попробуйте ещё раз.','Не вдалося надіслати. Текст збережено — спробуйте ще раз.');}
    finally{if(e===epoch){d.sending=false;paint();}}
  }
  function open(id){if(!roles[id])return;selected=id;expanded=true;ensure();paint();}
  function stop(){incomingLocks=[];handledLocks.clear();clearTimeout(retryTimer);sending=false;pending=[];document.querySelector('.zg-lock-alerts')?.remove();lockDialog?.close();epoch++;clearTimeout(launcherTimer);launcherUntil=0;stops.forEach(function(fn){fn();});stops=[];api=null;user='';roles={};threads={};drafts={};reading={};selected='';expanded=false;if(root)root.remove();root=null;}
  function start(client,uid,ids,names){
    stop();api=client;user=uid;roles=Object.assign({},ids);resolveName=names;
    try{handledLocks=new Set(JSON.parse(localStorage.getItem('zg-closed-locks:'+uid)||'[]'));}catch(_){handledLocks=new Set();}
    const observedLocks=new Set();
    try{pending=JSON.parse(localStorage.getItem(pendingKey())||'[]');if(!Array.isArray(pending))pending=[];}catch(_){pending=[];}flushReports();var e=epoch,notified={},seenReports=new Set();selected=Object.keys(roles)[0]||'';if(!selected||!client.watchMessages)return;ensure();paint();
    Object.keys(roles).forEach(function(id){stops.push(client.watchMessages(id,function(thread){
      if(e!==epoch)return;const initial=!Object.hasOwn(threads,id);threads[id]=thread||{};
      if(roles[id]==='master'){
        for(const [key,msg] of entries(id)){
          const report=readReport(key);
          if(!report||msg.role!=='player'||seenReports.has(key))continue;
          seenReports.add(key);
          const source=thread.messages[report.invite];
          const lock=source?.role==='master'&&invitation(source.text);
          if(lock && (!initial || (msg.createdAt>(thread.read?.[user]||0)&&Date.now()-msg.createdAt<15000)))
            lockAlert(id,report,lock.total);
        }
      }
      if(roles[id]==='player'){
        for(const [key,msg] of entries(id)){
          const token=id+'/'+key;
          if(msg.role!=='master'||observedLocks.has(token))continue;
          const lock=invitation(msg.text);
          if(!lock)continue;
          observedLocks.add(token);
          if(handledLocks.has(token))continue;
          if(initial&&!key.startsWith('lockInvite_')&&msg.createdAt<Date.now()-600000)continue;
          incomingLocks.push({id,key,lock});
        }
        presentNextLock();
      }
      var incoming=chatEntries(id).filter(function(p){return p[1].senderUid!==user;}).pop(),last=incoming&&incoming[0];
      if(last&&last!==notified[id]&&unread(id)){signalMessage();if(!expanded){selected=id;if(roles[id]==='player')expanded=true;}}
      notified[id]=last;paint();
    },function(){if(e!==epoch)return;if(root&&selected===id)root.querySelector('.zg-chat-error').textContent=t('Переписка временно недоступна.','Листування тимчасово недоступне.');}));});
  }
  document.addEventListener('zargota:localechange',paint);document.addEventListener('visibilitychange',()=>{presentNextLock();read();});w.addEventListener('resize',viewport);if(w.visualViewport){w.visualViewport.addEventListener('resize',viewport);w.visualViewport.addEventListener('scroll',viewport);}
  w.ZargotaPlayerMessages={start:start,stop:stop,open:open,openLock,inviteLock,canInviteLock,lockLevels,lockLevel,lockAttempts};
})(window);
