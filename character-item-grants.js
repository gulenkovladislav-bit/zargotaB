/* A grant and its receipt travel atomically inside the existing persistent sheet. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./persistent-character-core'));else root.ZargotaItemGrants=factory(root.ZargotaPersistentCore);})(typeof window==='object'?window:globalThis,function(core){
 'use strict';
 var clone=function(v){return JSON.parse(JSON.stringify(v));};
 function pending(c){
  var seen=c.gmItemAccepted||{},inventory=(c.inventoryItems||[]).concat(c.equipItems||[]);
  return (c.gmItemGrants||[]).filter(function(r){return r&&r.id&&!seen[r.id];}).map(function(r){
   if(r.currency)return r;
   var matches=inventory.filter(function(i){return i&&(i.itemId===r.itemId||(String(i.itemId||'').indexOf('gm-item-'+r.id+'-')===0&&/^\d+$/.test(String(i.itemId).slice(('gm-item-'+r.id+'-').length))));});
   var qty=matches.reduce(function(total,i){return total+Math.max(0,Number(i.qty==null?1:i.qty)||0);},0);
   if(!qty)return null;
   return Object.assign({},r,{qty:Math.min(r.qty,qty),rarity:r.rarity||matches[0].rarity||matches[0].definitionSnapshot?.rarity||'common'});
  }).filter(Boolean);
 }
 function currency(item){return ({shp_currency_copper:'copper',shp_currency_silver:'silver',shp_currency_gold:'gold',shp_currency_platinum:'platinum'})[String(item.definitionId||item.catalogItemId||item.id||'')]||'';}
 // Remove exactly the stack that was picked up, even if the sheet changed during the gesture.
 function extract(c,source,transferId){
  if(c.gmTableExports?.includes(transferId))return {changed:false,reason:'already-granted'};
  var list=c[source?.field];
  if(!transferId||!Number.isInteger(source?.index)||!['inventoryItems','equipItems'].includes(source.field)||!Array.isArray(list))return {changed:false,reason:'changed-since'};
  var item=list[source.index];
  if(!item||!source.item||!core.equal(item,source.item))return {changed:false,reason:'changed-since'};
  list.splice(source.index,1);
  // An empty migrated bag otherwise gets rebuilt from the old text on the next save.
  if(source.field==='inventoryItems'&&!list.length&&typeof c.inventory==='string')c.inventory='';
  c.gmTableExports=(c.gmTableExports||[]).concat(transferId);
  return {changed:true};
 }
 function apply(c,definition,qty,id,convert){
  qty=Number(qty);
  if(!definition||!definition.id||typeof convert!=='function')return {changed:false,reason:'unknown-item'};
  if(!Number.isInteger(qty)||qty<1||qty>999)return {changed:false,reason:'invalid-quantity'};
  if(!/^[-a-zA-Z0-9_]+$/.test(id||''))return {changed:false,reason:'invalid-grant'};
  if((c.gmItemGrants||[]).some(function(r){return r.id===id;}))return {changed:false,reason:'already-granted'};
  if(pending(c).length>=200)return {changed:false,reason:'receipt-limit'};
  var money=currency(definition),items=c.inventoryItems||[],single=definition.stackable===false,count=single?qty:1;
  if(!money&&items.length+count>1000)return {changed:false,reason:'inventory-full'};
  if(money&&!Number.isSafeInteger((Number(c.coins?.[money])||0)+qty))return {changed:false,reason:'invalid-quantity'};
  var additions=[];
  for(var i=0;i<count;i++){
   var item=convert(definition,'gm-item-'+id+'-'+i,single?1:qty);
   item.image=definition.image||definition.imageThumb||'';
   if(definition.nameUk)item.nameUk=definition.nameUk;
   if(definition.descriptionUk||definition.descUk)item.descriptionUk=definition.descriptionUk||definition.descUk;
   item.description=definition.description||definition.desc||item.description||'';
   item.equipped=false;additions.push(item);
  }
  var display=additions[0];
  var receipt={id:id,at:Date.now(),itemId:display.itemId,definitionId:String(definition.id),name:display.name,nameUk:display.nameUk,description:display.description,descriptionUk:display.descriptionUk,image:display.image||'',icon:display.icon||'',qty:qty,rarity:definition.rarity||'common'};
  // Never overwrite customized/equipped copies. Each grant is its own stack.
  if(money){c.coins=Object.assign({},c.coins);c.coins[money]=(Number(c.coins[money])||0)+qty;receipt.currency=money;}
  else c.inventoryItems=items.concat(additions);
  c.gmItemGrants=pending(c).concat(receipt);
  c.gmItemAccepted={};
  return {changed:true,reason:'added',receipt:clone(receipt)};
 }
 // Price keys are catalog denominations; older sheets used plat/silv/bron.
 const denominations=[
  ['pl','platinum','plat',1000],['zl','gold','gold',100],
  ['sr','silver','silv',10],['md','copper','bron',1]
 ];
 function purchase(c,lines,id,convert){
  if(!Array.isArray(lines)||!lines.length||!/^[-a-zA-Z0-9_]{1,90}$/.test(id))return {changed:false,reason:'invalid-purchase'};
  if(c.gmPaidOrders?.includes(id))return {changed:false,reason:'already-granted'};
  let balance=0,total=0;
  const coins=Object.assign({},c.coins);
  for(const [,key,legacy,value] of denominations){
   const n=Number(coins[key]??coins[legacy]??0);
   if(!Number.isSafeInteger(n)||n<0)return {changed:false,reason:'invalid-wallet'};
   balance+=n*value;
  }
  for(const {item,qty} of lines){
   if(!Number.isInteger(qty)||qty<1||qty>999||!item?.price)return {changed:false,reason:'invalid-purchase'};
   for(const [key,,,value] of denominations){
    const n=Number(item.price[key]??0);
    if(!Number.isSafeInteger(n)||n<0)return {changed:false,reason:'invalid-purchase'};
    total+=qty*n*value;
   }
  }
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(balance))return {changed:false,reason:'invalid-purchase'};
  if(total>balance)return {changed:false,reason:'insufficient-funds'};
  // Each grant replaces its inventory and receipt arrays. Publish the staged
  // changes only when every line fits and the whole order is affordable.
  const next=Object.assign({},c);
  if(total){
   let change=balance-total;
   for(const [,key,legacy,value] of denominations){
    if(key!==legacy)delete coins[legacy];
    coins[key]=Math.floor(change/value);change%=value;
   }
   next.coins=coins;
  }
  for(const [i,line] of lines.entries()){
   const result=apply(next,line.item,line.qty,id+'-'+i,convert);
   if(!result.changed)return {changed:false,reason:result.reason==='already-granted'?'invalid-purchase':result.reason};
  }
  next.gmPaidOrders=(c.gmPaidOrders||[]).slice(-149).concat(id);
  Object.assign(c,next);
  return {changed:true,reason:'purchased'};
 }
 function accept(c,ids){
  var known=new Set((c.gmItemGrants||[]).map(function(r){return r.id;})),next=Object.assign({},c.gmItemAccepted),changed=false;
  ids.forEach(function(id){if(known.has(id)&&!next[id]){next[id]=true;changed=true;}});
  if(changed)c.gmItemAccepted=next;
  return changed;
 }
 const coinValues=Object.freeze(Object.fromEntries(denominations.map(([key,,,value])=>[key,value])));
 return {extract:extract,apply:apply,purchase:purchase,pending:pending,accept:accept,currency:currency,coinValues:coinValues};
});
