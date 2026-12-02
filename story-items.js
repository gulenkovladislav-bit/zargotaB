(function(w){
 const t=(a,b)=>w.ZargotaI18n?.getLocale()==='uk'?b:a;
 const copy=x=>JSON.parse(JSON.stringify(x));
 function icon(item){
  if(item?.itemId==='evan-draft-folder'&&(!item.image||item.image==='assets/stories/Evan/inspections/draft-folder-v1.png'))return 'assets/stories/Evan/items/draft-folder-icon-v1.png';
  return item?.image||'';
 }
 function list(data){return Array.from(new Map([...(data.player?.inventoryItems||[]),...(data.storyItems||[])].map(i=>[i.itemId,i])).values());}
 // Story episodes only: shared arena equipment rules still support weapons.
 function canEquip(item){
  if(!item||w.ZargotaStoryCoins?.metal(item))return false;
  const rules=w.ZargotaEquipmentRules;
  const kind=rules?.equipmentKind(item);if(kind&&kind!=='other')return false;
  const category=String(item.category||item.cat||item.type||'').toLowerCase();
  if(['clothing','clothes','outfit','одежда','одяг'].includes(category))return true;
  return ['head','armor','cloak','hands','legs'].includes(rules?.preferredEquipmentSlot(item));
 }
 function normalizeEquipment(character){
  if(!(character?.inventoryItems||[]).some(item=>item.equipped&&!canEquip(item)))return character;
  const next=copy(character),rules=w.ZargotaEquipmentRules;
  next.inventoryItems.forEach(item=>{if(item.equipped&&!canEquip(item))item.equipped=false;});
  rules?.applyEquipmentDelta(next,character,next);
  if(rules?.inventoryWeaponProfiles)next.weaponProfiles=(next.weaponProfiles||[]).filter(profile=>!rules.isInventoryWeaponProfile(profile)).concat(rules.inventoryWeaponProfiles(next.inventoryItems));
  return next;
 }
 function unique(item){return item.stackable===false||String(item.itemId||'').startsWith('kenku-cloak-');}
 function give(character,item,qty){if(!item)return;const items=character.inventoryItems||(character.inventoryItems=[]),old=items.find(i=>i.itemId===item.itemId);qty=unique(item)?1:Math.max(1,Math.min(999,Number(qty)||1));if(old){if(unique(item))return;old.qty=(Number(old.qty)||1)+qty;}else items.push(Object.assign(copy(item),{qty,equipped:false}));}
 function edit(data,host,save){
  const box=document.createElement('section'),h=document.createElement('h3');h.textContent=t('Сюжетные предметы','Сюжетні предмети');box.appendChild(h);
  const target=document.createElement('select');
  Object.entries(data.speakers||{}).filter(([,s])=>!s.archived).forEach(([id,s])=>{const o=document.createElement('option');o.value=id;o.textContent=t(s.name,s.nameUk||s.name);target.appendChild(o);});
  target.value=data.playerSpeakerId||target.value;box.appendChild(target);
  const add=document.createElement('button');add.type='button';add.textContent=t('＋ Плащ для персонажа','＋ Плащ для персонажа');add.disabled=!target.options.length;
  add.onclick=()=>save(d=>{const before=new Set((d.player?.inventoryItems||[]).map(i=>i.itemId));w.ZargotaStoryOutfits.install(d,target.value);const id=d.speakers[target.value].equipmentPortraits.itemId,item=d.player.inventoryItems.find(i=>i.itemId===id);d.storyItems=d.storyItems||[];if(!d.storyItems.some(i=>i.itemId===id))d.storyItems.push(copy(item));if(!before.has(id))d.player.inventoryItems=d.player.inventoryItems.filter(i=>i.itemId!==id);});box.appendChild(add);
  const search=document.createElement('input');search.type='search';search.placeholder=t('Найти сюжетный предмет…','Знайти сюжетний предмет…');search.setAttribute('aria-label',search.placeholder);box.appendChild(search);
  const cards=document.createElement('div');cards.style.cssText='max-height:280px;overflow:auto;display:grid;gap:8px';box.appendChild(cards);
  function receive(id){const item=list(data).find(i=>i.itemId===id);if(item)save(d=>{d.player=d.player||{};give(d.player,item,1);});}
  function render(){cards.replaceChildren();list(data).filter(i=>t(i.name||'',i.nameUk||i.name||'').toLowerCase().includes(search.value.toLowerCase())).forEach(item=>{
   const row=document.createElement('article');row.style.cssText='padding:10px;border:1px solid #536c60;border-radius:10px';
   const button=document.createElement('button');button.type='button';const owned=(data.player?.inventoryItems||[]).some(i=>i.itemId===item.itemId);
   button.textContent=t(item.name,item.nameUk||item.name)+' · '+(unique(item)&&owned?t('Уже в инвентаре','Вже в інвентарі'):t('Добавить','Додати'));button.disabled=unique(item)&&owned;button.onclick=()=>receive(item.itemId);
   if(icon(item)){const img=document.createElement('img');img.src=icon(item);img.alt='';img.loading='lazy';img.style.cssText='width:48px;height:48px;object-fit:contain;vertical-align:middle';row.appendChild(img);}row.appendChild(button);
   const desc=document.createElement('p');desc.textContent=t(item.description||'',item.descriptionUk||item.description||'');row.appendChild(desc);
   const sound=document.createElement('input');sound.placeholder=t('Звук надевания · необязательно','Звук спорядження · необов’язково');sound.setAttribute('aria-label',sound.placeholder);sound.value=item.equipSound||'';sound.onchange=()=>save(d=>{d.storyItems=d.storyItems||[];let stored=d.storyItems.find(i=>i.itemId===item.itemId);if(!stored){stored=copy(item);d.storyItems.push(stored);}stored.equipSound=sound.value;(d.player?.inventoryItems||[]).filter(i=>i.itemId===item.itemId).forEach(i=>i.equipSound=sound.value);});row.appendChild(sound);w.ZargotaStoryAssets?.attach(sound,'audio');const use=document.createElement('input');use.placeholder=t('Звук использования · необязательно','Звук використання · необов’язково');use.setAttribute('aria-label',use.placeholder);use.value=item.useSound||'';use.onchange=()=>save(d=>{d.storyItems=d.storyItems||[];let stored=d.storyItems.find(i=>i.itemId===item.itemId);if(!stored){stored=copy(item);d.storyItems.push(stored);}stored.useSound=use.value;(d.player?.inventoryItems||[]).filter(i=>i.itemId===item.itemId).forEach(i=>i.useSound=use.value);});row.appendChild(use);w.ZargotaStoryAssets?.attach(use,'audio');const inspection=document.createElement('input');inspection.placeholder=t('Изображение осмотра на весь экран','Зображення огляду на весь екран');inspection.setAttribute('aria-label',inspection.placeholder);inspection.value=item.inspectImage||'';inspection.onchange=()=>save(d=>{d.storyItems=d.storyItems||[];let stored=d.storyItems.find(i=>i.itemId===item.itemId);if(!stored){stored=copy(item);d.storyItems.push(stored);}stored.inspectImage=inspection.value;(d.player?.inventoryItems||[]).filter(i=>i.itemId===item.itemId).forEach(i=>i.inspectImage=inspection.value);});row.appendChild(inspection);w.ZargotaStoryAssets?.attach(inspection,'image');const inspectionSettings=document.createElement('details'),inspectionSummary=document.createElement('summary');inspectionSummary.textContent=t('Осмотр · звук и мысль','Огляд · звук і думка');inspectionSettings.append(inspectionSummary);row.append(inspectionSettings);function inspectField(key,ru,uk,type){const label=document.createElement('label'),input=document.createElement(type==='textarea'?'textarea':'input');label.textContent=t(ru,uk);input.setAttribute('aria-label',label.textContent);if(type!=='textarea')input.type=type||'text';input.value=item[key]??'';input.onchange=()=>save(d=>{d.storyItems=d.storyItems||[];let stored=d.storyItems.find(i=>i.itemId===item.itemId);if(!stored){stored=copy(item);d.storyItems.push(stored);}const value=type==='number'?Math.max(0,Math.min(1,Number(input.value)||0)):input.value;stored[key]=value;(d.player?.inventoryItems||[]).filter(i=>i.itemId===item.itemId).forEach(i=>i[key]=value);});label.append(input);inspectionSettings.append(label);return input;}
   const inspectAudio=inspectField('inspectSound','Звук открытия · пусто: тихий шорох','Звук відкриття · порожньо: тихий шерех');w.ZargotaStoryAssets?.attach(inspectAudio,'audio');const inspectVolume=inspectField('inspectVolume','Громкость открытия · 0–1','Гучність відкриття · 0–1','number');inspectVolume.min=0;inspectVolume.max=1;inspectVolume.step=.01;inspectVolume.value=item.inspectVolume??.09;
   inspectField('inspectText','Мысль при осмотре · RU','Думка під час огляду · RU','textarea');inspectField('inspectTextUk','Мысль при осмотре · UK','Думка під час огляду · UK','textarea');inspectField('inspectSpeaker','Подпись мысли · RU','Підпис думки · RU');inspectField('inspectSpeakerUk','Подпись мысли · UK','Підпис думки · UK');
   w.ZargotaStoryTravelMap?.edit(item,data,row,save);cards.appendChild(row);
  });}search.oninput=render;render();
  host.appendChild(box);
 }
 function award(character,item,qty,equip,updateExisting){
  if(!item)return {character,received:false,equipped:false};
  const before=(character.inventoryItems||[]).find(i=>i.itemId===item.itemId),count=before?Number(before.qty)||1:0;
  const updated=!!(updateExisting&&before);
  if(updated){const keptQty=before.qty,keptEquipped=before.equipped;Object.assign(before,copy(item),{qty:keptQty==null?1:keptQty,equipped:!!keptEquipped,storyUnread:true});}else give(character,item,qty);
  const index=character.inventoryItems.findIndex(i=>i.itemId===item.itemId),owned=character.inventoryItems[index];
  const received=(Number(owned.qty)||1)>count;
  if(received)owned.storyUnread=true;
  if(equip&&canEquip(owned)&&!owned.equipped&&character.inventoryItems.length<=40){const result=w.ZargotaEquipmentRules?.applyCreatureInventory(character,{action:'equip',index});if(result?.ok)character=result.source;}
  return {character,received,updated,equipped:!!character.inventoryItems[index].equipped};
 }
 function exchange(data,run,link){
  const take=Number(link.exchangeTakeQty),receive=Number(link.exchangeGiveQty),once=link.exchangeOnce,limit=Number(link.exchangeLimit||1),spent=Number(run.exchangeCounts?.[once]||0);
  if(!run.character||!once||run.flags?.[once]||!Number.isSafeInteger(take)||take<1||!Number.isSafeInteger(receive)||receive<1||receive>999||link.exchangeTakeId===link.exchangeGiveId)return false;
  if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(spent)||spent<0||spent+take>limit)return false;
  const item=list(data).find(i=>i.itemId===link.exchangeGiveId);
  if(!item)return false;
  // Unique purchases explicitly opt in; ordinary currency exchange keeps its old rules.
  if(unique(item)&&(!link.exchangeUnique||receive!==1||(run.character.inventoryItems||[]).some(i=>i.itemId===item.itemId&&Number(i.qty??1)>0)))return false;
  const inventory=run.character.inventoryItems||[],count=i=>i.qty==null?1:Number(i.qty);
  const sources=inventory.filter(i=>i.itemId===link.exchangeTakeId);
  if(sources.some(i=>!Number.isSafeInteger(count(i))||count(i)<0)||sources.reduce((n,i)=>n+count(i),0)<take)return false;
  const next=copy(run.character);let remaining=take;
  next.inventoryItems=next.inventoryItems.filter(i=>{if(i.itemId!==link.exchangeTakeId)return true;const used=Math.min(remaining,count(i));i.qty=count(i)-used;remaining-=used;return i.qty>0;});
  award(next,item,receive,false);run.character=next;run.exchangeCounts=run.exchangeCounts||{};run.exchangeCounts[once]=spent+take;run.flags=run.flags||{};if(spent+take===limit)run.flags[once]=true;return true;
 }
 function canSpend(character,id,qty){return !!character&&Number.isSafeInteger(qty)&&qty>0&&(character.inventoryItems||[]).filter(i=>i.itemId===id).reduce((sum,i)=>sum+Math.max(0,Math.floor(Number(i.qty??1)||0)),0)>=qty;}
 function spend(character,id,qty){
  if(!canSpend(character,id,qty))return false;
  let remaining=qty;character.inventoryItems=(character.inventoryItems||[]).map(i=>{if(i.itemId!==id)return i;const count=Math.max(0,Math.floor(Number(i.qty??1)||0)),used=Math.min(remaining,count);remaining-=used;return {...i,qty:count-used};}).filter(i=>i.itemId!==id||i.qty>0);return true;
 }
 w.ZargotaStoryItems={list,give,edit,award,exchange,icon,canSpend,spend,canEquip,normalizeEquipment};
})(window);
