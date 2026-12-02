const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const rules=require('../equipment-rules.js');
const window={ZargotaEquipmentRules:rules,ZargotaStoryCoins:{metal:i=>i.category==='coin'}};
vm.runInNewContext(fs.readFileSync('story-items.js','utf8'),{window});
const api=window.ZargotaStoryItems;
const ordinary=[{itemId:'jug',name:'Глечик із водою',category:'other'},{itemId:'stick',name:'Палка для копания',category:'tool'},{itemId:'roots',category:'food'},{itemId:'eggs',category:'food'},{itemId:'map',category:'key'},{itemId:'coin',category:'coin'},{itemId:'sword',category:'weapon',slot:'mainHand'},{itemId:'ring',slot:'accessory1'}];
const clothes=[{itemId:'shirt',category:'clothing',name:'Рубаха',slot:'armor'},{itemId:'legacy-cloak',name:'Плащ'},{itemId:'boots',name:'Сапоги',slot:'legs'},{itemId:'hood',name:'Капюшон',slot:'head'}];
ordinary.forEach(i=>assert.equal(api.canEquip(i),false,i.itemId));clothes.forEach(i=>assert.equal(api.canEquip(i),true,i.itemId));
for(const item of [...ordinary,...clothes]){const result=api.award({inventoryItems:[]},item,1,true);assert.equal(result.equipped,clothes.includes(item),item.itemId);assert.equal(result.received,true);}
const before={hp:7,hpMax:10,ac:12,stats:{str:0},inventoryItems:[{...ordinary[0],equipped:true,acBonus:2,qty:1},{...clothes[0],equipped:true,qty:1},...Array.from({length:45},(_,i)=>({itemId:'food'+i,qty:2}))]};
const fixed=api.normalizeEquipment(before);assert.notEqual(fixed,before);assert.equal(fixed.inventoryItems.length,47);assert.equal(fixed.inventoryItems[0].equipped,false);assert.equal(fixed.inventoryItems[1].equipped,true);assert.equal(before.inventoryItems[0].equipped,true);assert.equal(fixed.ac,10);assert.equal(fixed.hp,7);assert.equal(api.normalizeEquipment(fixed),fixed);
// Execute the real bag renderer and click its slots; preserve inspect/use controls.
function el(tag,text){return{tag,text,children:[],style:{},classList:{add(){},remove(){},contains(){return false;}},append(...x){this.children.push(...x);},appendChild(x){this.children.push(x);return x;},replaceChildren(...x){this.children=x;},setAttribute(){},getAttribute(){return '';},querySelector(){return null;}};}
let root,saved;const source=fs.readFileSync('story-actors.js','utf8');const ctx={w:window,bagAnimation:null,bagDismiss:null,bagIsOpen:()=>false,modal:()=>root=el('section'),el,btn:(text,onclick)=>Object.assign(el('button',text),{onclick}),t:a=>a,local:(o,k)=>o[k]||'',document:{body:{appendChild(){}},querySelector:()=>null},bagSound(){},animateBag(){},close(){},inspectItem(){},notice(){},Date};
vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('  function mutate('),source.indexOf('  function inventory('))+source.slice(source.indexOf('  function showCharacter('),source.indexOf('  function close(')),ctx);
const bag={inventoryItems:[{...ordinary[0],image:'jug.png',equipped:true},{...ordinary[1],image:'stick.png'},{...clothes[0],image:'shirt.png'},{itemId:'potion',category:'consumable',charges:2,image:'potion.png'}]};
const save=c=>saved=c;ctx.showCharacter(bag,save,()=>{});assert.equal(saved.inventoryItems[0].equipped,false);
function select(index){root.children[1].children[index].onclick();return root.children[2].children.filter(n=>n.tag==='button');}
assert.deepEqual(select(0).map(b=>b.text),['Осмотреть']);assert.deepEqual(select(1).map(b=>b.text),['Осмотреть']);
assert.deepEqual(select(3).map(b=>b.text),['Осмотреть','Использовать']);
select(2).find(b=>b.text==='Экипировать').onclick();assert.equal(saved.inventoryItems[2].equipped,true);
select(2).find(b=>b.text==='Снять').onclick();assert.equal(saved.inventoryItems[2].equipped,false);
assert.equal(ctx.mutate(bag,{action:'equip',index:1}).ok,false);
// Arena rules are untouched: weapons remain equippable outside story episodes.
assert.equal(rules.applyCreatureInventory({inventoryItems:[ordinary[6]]},{action:'equip',index:0}).ok,true);
console.log('PASS clothing-only bag, automatic awards, legacy cloak, equip/unequip, inspect/use, old flags/bonuses, >40 items, arena isolation');
