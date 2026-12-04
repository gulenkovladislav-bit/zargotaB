// Resolve a Bestiary loadout once for each individual in an encounter.
(function(w){
  const positions={
    hand:['В руках','У руках'], belt:['На поясе','На поясі'],
    worn:['Надето','Одягнено'], bag:['В сумке','У сумці']
  };
  function position(slot){
    if(['main_hand','mainHand','off_hand','offHand','shield','weapon'].includes(slot))return 'hand';
    if(['belt','waist'].includes(slot))return 'belt';
    return ['head','helmet','body','chest','armor','cloak','neck','boots','feet','legs','gloves','hands','ring','accessory'].includes(slot)?'worn':'bag';
  }
  function pack(item,slot,qty=1){
    return {id:crypto.randomUUID(),position:slot,qty:Math.min(999,Math.max(1,Math.trunc(qty)||1)),
      item:{...item,_item:true,id:String(item.id||crypto.randomUUID()),label:item.label||item.name,labelUk:item.labelUk||item.nameUk,
        damage:item.damage||item.damageFormula,defense:item.defense??item.acBonus,description:item.description||item.desc||'',effect:item.effect||item.effects}};
  }
  function fromBeast(b){
    const set=b.arenaSetId && w.loadArmorySets?.().find(s=>String(s.id)===String(b.arenaSetId));
    const slots=Object.entries(set?.slots||{}).filter(([,id])=>id);
    const slotted=new Set(slots.map(([,id])=>String(id)));
    const carried=[...slots,...(set?.itemIds||[]).filter(id=>!slotted.has(String(id))).map(id=>['',id])];
    const loot=Array.isArray(b.loot)?b.loot:[];
    // The road bandit's authored attack uses a rusty knife. It is one weapon even when thrown.
    const rustyKnife=String(b.id)==='1775681477090' && b.attacks?.some(a=>a.name==='Ржавый нож') && !carried.length && !loot.length;
    if(rustyKnife)carried.push(['main_hand','imnmn9y1aobx']);
    if(!carried.length&&!loot.length)return [];
    const ids=[...carried.map(([,id])=>id),...loot.map(l=>l.armoryId).filter(Boolean)];
    const productList=w.loadArmoryItems?.({arenaEquipSlots:Object.fromEntries(ids.map((id,i)=>[i,id]))})||[];
    const products=new Map(productList.map(item=>[String(item.id),item]));
    const result=[];
    for(const [slot,id] of carried){
      const item=products.get(String(id));
      if(item)result.push(pack(item,position(slot||item.slot)));
      else if(rustyKnife)result.push(pack({id,name:'Ржавый нож',nameUk:'Іржавий ніж',icon:'🗡️',category:'weapon',damage:b.attacks.find(a=>a.name==='Ржавый нож').damage},'hand'));
    }
    for(const entry of loot){
      const linked=products.get(String(entry.armoryId));
      const equipped=entry.armoryId && result.find(r=>r.item.id===String(entry.armoryId));
      if(equipped)continue;
      const item=linked || (entry.name && {...entry,description:entry.desc||entry.note,descriptionUk:entry.descUk||entry.noteUk});
      if(item)result.push(pack(item,positions[entry.position]?entry.position:position(item.slot),entry.qty));
    }
    return result;
  }
  w.ZargotaCreatureGear={fromBeast,pack,position,positions};
})(window);
