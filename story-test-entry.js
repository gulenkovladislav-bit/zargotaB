(function(w){
 const t=(a,b)=>w.ZargotaI18n?.getLocale()==='uk'?b:a;
 // Search isolated runtime states, never the editor's scene ordering.
 function prepare(data,target,limit=3000){
  const copy=x=>JSON.parse(JSON.stringify(x)),rules=w.ZargotaStoryRules;
  const initial=rules.createState(data);initial.sceneId=data.startSceneId||data.scenes?.[0]?.id||data.activeSceneId;
  const queue=[{state:initial,node:'',entry:'',route:[],used:[]}],seen=new Set();let index=0;
  const records=data.scenes||[],nodeById=id=>(data.nodes||[]).find(n=>n.id===id);
  function allowed(o,s){return !o.requires||!!s.flags[o.requires];}
  function equipped(o,s){return !o.requiresEquippedItem||(s.character?.inventoryItems||[]).some(i=>i.itemId===o.requiresEquippedItem&&i.equipped&&i.qty!==0);}
  function actions(list,s,questActions=false){for(const a of list||[]){if(a.enabled===false)continue;
   if(a.type==='giveItem'){
    if(!questActions&&a.actionId&&s.receivedItemActions?.[a.actionId])continue;
    const item=w.ZargotaStoryItems.list(data).find(i=>i.itemId===a.itemId);if(!item||!s.character)return false;
    const result=w.ZargotaStoryItems.award(s.character,item,a.qty,!questActions&&a.equip);s.character=result.character;
    if(!questActions&&a.actionId)(s.receivedItemActions||(s.receivedItemActions={}))[a.actionId]=true;
   }else if(a.type==='travel'){if(!records.some(r=>r.id===a.sceneId))return false;s.sceneId=a.sceneId;}
   else if(['reveal','hide','enable','disable','spawn'].includes(a.type)){
    const key=JSON.stringify([a.sceneId||'',a.kind||'tokens',a.id]),all=s.quests.actionObjects||(s.quests.actionObjects={}),old=all[key];
    const values=a.type==='reveal'?{visible:true,enabled:true,hidden:false,opacity:1}:a.type==='hide'?{visible:false,markerVisible:false,opacity:0}:a.type==='spawn'?Object.assign({},a.object,{id:a.id,enabled:true,visible:true,hidden:false}):{enabled:a.type==='enable'};
    all[key]={sceneId:a.sceneId||'',kind:a.kind||'tokens',id:a.id,spawn:a.type==='spawn'||old?.spawn,values:Object.assign({},old?.values,values)};
   }else if(!['sound','music','wait','fx','projectile'].includes(a.type))return false;
  }return true;}
  function push(row,state,node,entry,step,key){if(queue.length>=limit)return;queue.push({state,node:node||'',entry:entry||'',route:row.route.concat(step),used:row.used.concat(key||[])});}
  while(index<queue.length&&index<limit){const row=queue[index++],s=row.state;
   if(s.sceneId===target)return {ok:true,state:s,route:row.route,examined:index};
   const signature=JSON.stringify([s,row.node,row.entry,row.used.slice().sort()]);if(seen.has(signature))continue;seen.add(signature);
   if(row.node){
    const base=nodeById(row.node);if(!base||s.visited.includes(base.id))continue;
    // Outcomes of games and spatial sequences cannot be inferred safely.
    if(base.beforeActions?.length||base.afterActions?.length||base.openTravelMap||w.ZargotaCardGame?.match(data,base.id))continue;
    const n=w.ZargotaStoryBranch?w.ZargotaStoryBranch.resolve(data,base):base;
    const entered=copy(s);entered.visited.push(n.id);entered.nodeId=n.id;
    if(!actions(n.beforeWorldActions,entered))continue;if(n.effect)entered.flags[n.effect]=true;
    if(n.damage&&entered.character)entered.character.hp=Math.max(0,Number(entered.character.hp)-Math.max(0,Number(n.damage)||0));
    const pages=w.ZargotaStoryPages?w.ZargotaStoryPages.pages(n):[n,...(n.slides||[])];
    if(pages.some(p=>p.afterActions?.length)||!pages.every(p=>actions(p.afterPageActions,entered)))continue;
    const last=pages[pages.length-1];
    const links=pages[pages.length-1].links||n.links||[],choices=[];
    for(const link of links){const next=copy(entered),destination=rules.choose(Object.assign({},data,{nodes:[Object.assign({},n,{links}),...(data.nodes||[]).filter(x=>x.id!==n.id)]}),next,n.id,link.id);if(destination)choices.push({next,destination,link});}
    if(!choices.length&&links.length)continue;
    if(!links.length)choices.push({next:copy(entered),destination:{},link:null});
    for(const choice of choices){const next=choice.next;
     if(last.afterEffect)next.flags[last.afterEffect]=true;if(!actions(last.afterWorldActions,next))continue;
     w.ZargotaStorySideQuests?.complete(data,next,n.id);
     const q=w.ZargotaStoryQuests.complete(data,next.quests,n.id);if(q){if(q.flag)next.flags[q.flag]=true;if(!actions(w.ZargotaStoryQuestActions.list(q),next,true))continue;}
     const d=choice.destination;if(d.sceneId)next.sceneId=d.sceneId;
     if(!d.to&&!d.sceneId)next.completedDialogues[row.entry||n.id]=true;
     push(row,next,d.to,d.to?(row.entry||n.id):'',{sceneId:s.sceneId,nodeId:n.id,linkId:choice.link?.id||''});
    }continue;
   }
   w.ZargotaStoryQuests.enter(data,s.quests,s.sceneId);
   const q=(data.quests||[]).find(q=>q.id===s.quests.active);
   const milestone=(q?.milestones||[]).find(m=>{const ids=Array.from(new Set(m.dialogueIds||[])),min=Number(m.minCompleted);return m.id&&!s.dialogueMilestones?.[m.id]&&(!m.sceneId||m.sceneId===s.sceneId)&&(m.requiresFlags||[]).every(flag=>s.flags[flag])&&equipped(m,s)&&nodeById(m.nodeId)&&Number.isInteger(min)&&min>=0&&min<=ids.length&&ids.filter(id=>s.completedDialogues[id]).length>=min;});
   if(milestone){const next=copy(s);(next.dialogueMilestones||(next.dialogueMilestones={}))[milestone.id]=true;push(row,next,milestone.nodeId,milestone.nodeId,{sceneId:s.sceneId,milestoneId:milestone.id});continue;}
   const record=records.find(r=>r.id===s.sceneId);if(!record)continue;
   const view=w.ZargotaStoryQuests.gatedScene(data,record.scene,s.sceneId,s.quests);
   for(const o of [...(view.tokens||[]),...(view.story?.zones||[])]){
    const key=s.sceneId+':'+o.id;if(row.used.includes(key)||s.consumed?.[key]||o.enabled===false||o.visible===false||o.blocked||o.spatial||!allowed(o,s)||!equipped(o,s))continue;
    const interaction=data.interactions?.[o.id],entry=o.entryId||(interaction?.main?data.entryId:interaction?.entryId);
    const next=copy(s);if(o.pickup){if(!w.ZargotaStorySecrets.collect(data,next,s.sceneId,o).ok)continue;}
    else if(!entry&&!o.sceneId&&!o.effect)continue;
    if((view.story?.zones||[]).includes(o)&&o.effect)next.flags[o.effect]=true;if(o.hideAfterInteraction)(next.consumed||(next.consumed={}))[key]=true;
    if(o.sceneId)next.sceneId=o.sceneId;
    const routed=entry&&w.ZargotaStorySideQuests?w.ZargotaStorySideQuests.route(data,next,entry):entry;
    push(row,next,routed,routed,{sceneId:s.sceneId,objectId:o.id,toSceneId:o.sceneId||''},key);
   }
  }
  return {ok:false,reason:queue.length>=limit?'limit':'unresolved',route:[],examined:index};
 }
 // Runtime reachability protects the current location even when old editor ownership is stale.
 function locationIds(data,target){
  const ids=new Set(w.ZargotaStoryLocationDialogues.nodes(data,target).map(n=>n.id));
  const seen=new Set(),by=new Map((data.nodes||[]).map(n=>[n.id,n]));
  function visit(id){if(!id||seen.has(id)||!by.has(id))return;seen.add(id);ids.add(id);const n=by.get(id);
   for(const page of [n,...(n.slides||[])])for(const link of page.links||[])if(!link.sceneId||link.sceneId===target)visit(link.to);
   for(const game of [data.minigames?.snakeReach,data.minigames?.rootPull,...(data.minigames?.shellCrack?.enabled?(data.minigames.shellCrack.encounters||[]).map(e=>({...e,enabled:true})):[])])if(game?.enabled&&game.startNodeId===id){visit(game.successNodeId);visit(game.failureNodeId);visit(game.abortNodeId);visit(game.failureRepeatNodeId);visit(game.repeatNodeId);}
  }
  const record=(data.scenes||[]).find(r=>r.id===target),scene=target===data.activeSceneId?data.scene:record?.scene;
  visit(scene?.story?.firstVisitDialogueId);
  if(target===(data.startSceneId||data.scenes?.[0]?.id))visit(data.entryId);
  for(const o of [...(scene?.tokens||[]),...(scene?.story?.zones||[])]){if(o.sceneId&&o.sceneId!==target)continue;const a=data.interactions?.[o.id];visit(o.entryId||(a?.main?data.entryId:a?.entryId));}
  return ids;
 }
 function defaultQuest(data,target){const ids=locationIds(data,target);return (data.quests||[]).find(q=>[q.dialogueId,...(q.dialogueIds||[])].some(id=>ids.has(id)))?.id||data.initialQuestId||'';}
 // An explicit late-scene test preset snapshots only authored prerequisites.
 // It never plays animations/dialogues or gives their branching rewards.
 function prepareSelectedQuest(data,state,target,selected){
  const quest=(data.quests||[]).find(q=>q.id===selected),preset=quest?.testPreparation;
  if(!preset||preset.sceneId!==target)return;
  const selectedEnds=new Set([quest.dialogueId,...(quest.dialogueIds||[])].filter(Boolean));
  function patch(a){
   if(a.enabled===false||a.sceneId!==target||!a.id)return;
   const kind=a.kind||'tokens',record=(data.scenes||[]).find(r=>r.id===target),scene=record?.scene;
   const original=(kind==='tokens'?scene?.tokens:kind==='layers'?scene?.layers:scene?.story?.[kind])?.find(o=>o.id===a.id);
   if(!original)return;
   let values;
   if(a.type==='reveal')values={visible:true,hidden:false,enabled:true,opacity:original.opacity??1};
   else if(a.type==='hide')values={visible:false,markerVisible:false,opacity:0};
   else if(a.type==='enable'||a.type==='disable')values={enabled:a.type==='enable'};
   else if(a.type==='move'&&!a.toHero&&a.points?.length){const p=a.points.at(-1);if(p.length===2&&p.every(Number.isFinite))values={x:p[0],y:p[1],visible:!a.hide,enabled:true};}
   if(!values)return;
   const key=JSON.stringify([target,kind,a.id]),objects=state.quests.actionObjects||(state.quests.actionObjects={});
   objects[key]={sceneId:target,kind,id:a.id,values:Object.assign({},objects[key]?.values,values)};
  }
  for(const id of preset.nodeIds||[]){
   const node=(data.nodes||[]).find(n=>n.id===id);
   if(!node||selectedEnds.has(id)||node.editorSceneId!==target)continue;
   const completed=(data.quests||[]).filter(q=>q.id!==selected&&[q.dialogueId,...(q.dialogueIds||[])].includes(id));
   for(const q of completed){if(!state.quests.done.includes(q.id))state.quests.done.push(q.id);if(q.flag)state.flags[q.flag]=true;(w.ZargotaStoryQuestActions.list(q)||[]).forEach(patch);}
   for(const page of [node,...(node.slides||[])]){
    (page.beforeWorldActions||[]).forEach(patch);if(page.effect)state.flags[page.effect]=true;
    (page.afterPageActions||[]).forEach(patch);if(page.afterEffect)state.flags[page.afterEffect]=true;
    (page.afterWorldActions||[]).forEach(patch);
   }
   state.completedDialogues[id]=true;if(!state.visited.includes(id))state.visited.push(id);
  }
  for(const id of new Set(preset.ingredientIds||[])){
   const item=w.ZargotaStoryItems.list(data).find(i=>i.itemId===id);
   if(item&&!(state.character?.inventoryItems||[]).some(i=>i.itemId===id&&Number(i.qty??1)>0))w.ZargotaStoryItems.give(state.character,item,1);
  }
  state.quests.active=selected;
 }
 // Test-only union of rewards and completion from every earlier editor location.
 function prepareAll(data,target,selectedQuestId){
  const records=data.scenes||[],index=records.findIndex(r=>r.id===target);
  if(index<0)return {ok:false,reason:'missing'};
  const protectedIds=locationIds(data,target),protectedQuests=new Set();
  let questId=selectedQuestId===undefined?defaultQuest(data,target):selectedQuestId;
  while(questId&&!protectedQuests.has(questId)){protectedQuests.add(questId);const q=(data.quests||[]).find(q=>q.id===questId);for(const id of [q?.dialogueId,...(q?.dialogueIds||[])].filter(Boolean))protectedIds.add(id);questId=q?.nextId;}
  const source=data;
  data=Object.assign({},data,{nodes:(data.nodes||[]).filter(n=>!protectedIds.has(n.id)),quests:(data.quests||[]).filter(q=>!protectedQuests.has(q.id)&&![q.dialogueId,...(q.dialogueIds||[])].some(id=>protectedIds.has(id)))});
  const state=w.ZargotaStoryRules.createState(source),helpers=w.ZargotaStoryTestTools;
  const prior=records.slice(0,index),quests=new Map();
  for(const record of prior){
   state.sceneId=record.id;
   const scoped=Object.assign({},data,{activeSceneId:record.id,scene:record.scene||{}});
   const plan=helpers.plan(scoped,state,scoped.scene);
   plan.rewards.forEach(reward=>helpers.give(data,state,reward));
   plan.quests.forEach(q=>quests.set(q.id,q));
   for(const node of w.ZargotaStoryLocationDialogues.nodes(scoped,record.id)){
    if(!state.visited.includes(node.id))state.visited.push(node.id);
    state.completedDialogues[node.id]=true;
    for(const page of [node,...(node.slides||[])]){
     if(page.effect)state.flags[page.effect]=true;
     if(page.afterEffect)state.flags[page.afterEffect]=true;
     for(const link of page.links||[])if(link.effect)state.flags[link.effect]=true;
    }
   }
  }
  helpers.complete(data,state,Array.from(quests.values()));
  state.sceneId=target;state.nodeId='';
  prepareSelectedQuest(source,state,target,selectedQuestId===undefined?defaultQuest(source,target):selectedQuestId);
  const preset=(source.quests||[]).find(q=>q.id===state.quests.active)?.testPreparation;
  const entry=preset?.sceneId===target&&(source.nodes||[]).find(n=>n.id===preset.entryNodeId&&n.editorSceneId===target);
  const position=entry&&preset.startPosition;
  return {ok:true,state,entryNodeId:entry?.id||'',startPosition:Array.isArray(position)&&position.length===2&&position.every(Number.isFinite)?position.slice():null};
 }
 function choose(data,done){
  const dialog=document.createElement('dialog');dialog.className='zg-custom-menu';
  const title=document.createElement('header');title.textContent=t('Вход на локацию · тест','Вхід на локацію · тест');
  const note=document.createElement('p');note.textContent=t('Выберите активное задание. Его завершение запустит обычные действия. Настройки эпизода не изменятся.','Оберіть активне завдання. Його завершення запустить звичайні дії. Налаштування епізоду не зміняться.');
  const preparation=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;preparation.append(check,document.createTextNode(t(' Выдать все предметы и завершить задания предыдущих локаций',' Видати всі предмети та завершити завдання попередніх локацій')));
  const list=document.createElement('div');list.className='zg-custom-options';
  let selected=defaultQuest(data,data.activeSceneId);
  const buttons=[];
  [{id:'',title:t('Без задания','Без завдання')},...(data.quests||[]),...(data.activeSceneId==='scene-esteros-family-hut'&&data.minigames?.strawStory?.enabled?[{id:'test-toy-final-scene',title:'Тест · Финальная сцена',titleUk:'Тест · Фінальна сцена'},{id:'test-toy-final-charge',title:'Тест · Перед рывком рыцаря',titleUk:'Тест · Перед ривком лицаря'},{id:'test-toy-final-epilogue',title:'Тест · Эпилог у постели',titleUk:'Тест · Епілог біля ліжка'}]:[])].forEach(q=>{
   const b=document.createElement('button');b.type='button';b.textContent=t(q.title||q.id,q.titleUk||q.title||q.id);const preset=q.testPreparation?.sceneId===data.activeSceneId?q.testPreparation:null;const objective=t(preset?.description||q.objective||'',preset?.descriptionUk||q.objectiveUk||q.objective||'');if(objective){const detail=document.createElement('small');detail.textContent=objective;detail.style.display='block';b.append(detail);}
   const update=()=>b.setAttribute('aria-pressed',String(selected===q.id));buttons.push(update);update();
   b.onclick=()=>{selected=q.id;buttons.forEach(fn=>fn());};list.appendChild(b);
  });
  const start=document.createElement('button');start.textContent=t('▶ Зайти на локацию','▶ Зайти на локацію');
  start.onclick=()=>{dialog.remove();done(selected,check.checked);};
  const cancel=document.createElement('button');cancel.textContent=t('Отмена','Скасувати');cancel.onclick=()=>dialog.remove();
  dialog.addEventListener('cancel',()=>dialog.remove());
  const help=document.createElement('p');help.textContent=t('Все локации выше выбранной в списке редактора, включая награды альтернативных веток. Только в тестовой копии.','Усі локації вище обраної у списку редактора, включно з нагородами альтернативних гілок. Лише в тестовій копії.');
  dialog.append(title,note,preparation,help,list,start,cancel);document.body.appendChild(dialog);dialog.showModal();
 }
 w.ZargotaStoryTestEntry={choose,prepare,prepareAll,locationIds,defaultQuest};
})(window);
