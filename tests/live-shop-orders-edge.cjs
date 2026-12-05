'use strict';
const assert=require('node:assert/strict');
module.exports=async function(gm,player,out){
  await gm.waitForFunction(()=>ZargotaGmTable.targets().some(h=>h.shared&&h.ready&&h.sheetId==='test-esteros'));
  const hero=await gm.evaluate(()=>ZargotaGmTable.targets().find(h=>h.sheetId==='test-esteros').name);
  await gm.evaluate(()=>ZargotaMapWorkspace.open(ZargotaGmStatusLibrary.preparedMap('document:morelesye-lighthouse-v1')));
  await gm.locator('[data-pin=shop]').press('Enter');
  await gm.locator('[data-shop-stock]').click();
  const g=gm.locator('.zshop[open]'),p=player.locator('.zshop[open]');
  for(const name of ['Полынь','Пепельная мята']){
    await g.locator('[type=search]').fill(name);await g.getByRole('button',{name,exact:true}).click();
  }
  await g.getByRole('button',{name:'Добавить · 2'}).click();
  await gm.locator('[data-shop-invite]').click();await g.getByRole('button',{name:hero,exact:true}).click();
  await player.waitForFunction(()=>characters.find(h=>h.campaignKey==='esteros')?.shopVisit?.stock.some(i=>i.key==='morelesye-wormwood'));
  async function inventory(){await player.evaluate(()=>{window._charSheetTab='inventory';showPage('characters');openCharSheet(characters.find(h=>h.campaignKey==='esteros').id);});}
  await inventory();
  const openShop=()=>player.locator('.zgmi-footer [data-zgmi=shop]').click();
  await openShop();
  const shelfPrice=p.locator('.zshop-row').filter({hasText:'Полынь'}).locator('.zshop-coin[data-coin=sr]');
  assert.equal(await shelfPrice.locator('img').getAttribute('src'),'images/ui/coins/silver-sm.webp');
  for(const name of ['Полынь','Полынь','Пепельная мята'])await p.getByRole('button',{name:'Добавить · '+name,exact:true}).click();
  await p.screenshot({path:out+'/player-cart.png'});
  await p.getByRole('button',{name:'Отправить корзину мастеру'}).click();
  const read=()=>player.evaluate(()=>{const c=characters.find(h=>h.campaignKey==='esteros');return {wallet:c.coins.copper,bag:c.inventoryItems.length,request:c.shopRequest?.id,result:c.shopVisit?.result};});
  await gm.locator('.zshop-badge').waitFor();
  const before=await read();assert.equal(before.bag,0);assert.equal(before.wallet,100);
  await gm.reload();await gm.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await gm.evaluate(()=>{zgIrlSessionStart();showPage('gm-table')});
  await gm.locator('.zshop-badge').click();
  await g.getByRole('button',{name:'Убрать · Пепельная мята'}).click();
  const setCoin=(key,value)=>g.locator('input[data-coin="'+key+'"]').fill(value);
  assert.equal(await g.locator('input[data-coin=sr]').inputValue(),'2');
  const confirm=g.getByRole('button',{name:'Подтвердить и передать'});
  await setCoin('sr','');assert.ok(await confirm.isDisabled());
  await setCoin('md','0');assert.ok(await confirm.isEnabled());
  await setCoin('pl','2');await g.getByRole('button',{name:'Подтвердить и передать'}).click();
  await g.getByText(/не хватает монет/).waitFor();assert.deepEqual(await read(),before);
  await setCoin('pl','1');await setCoin('zl','2');await setCoin('sr','3');await setCoin('md','4');
  const total=g.locator('.zshop-total .zshop-coin');
  assert.deepEqual(await total.evaluateAll(nodes=>nodes.map(n=>[n.dataset.coin,n.querySelector('span').textContent])),[['pl','2'],['zl','4'],['sr','6'],['md','8']]);
  await g.locator('img').evaluateAll(nodes=>Promise.all(nodes.map(n=>n.decode())));
  await g.screenshot({path:out+'/master-review.png'});
  await g.getByRole('button',{name:'Подтвердить и передать'}).click();
  await player.waitForFunction(()=>characters.find(h=>h.campaignKey==='esteros')?.shopVisit?.result?.approved);
  const after=await read();assert.equal(after.wallet,2);
  assert.deepEqual(after.result.lines[0].price,{pl:1,zl:2,sr:3,md:4});
  assert.deepEqual(await player.evaluate(()=>{const c=characters.find(h=>h.campaignKey==='esteros');return [c.coins.platinum,c.coins.gold,c.coins.silver,c.inventoryItems.map(i=>[i.definitionId,i.qty])]}),[0,6,3,[['morelesye-wormwood',2]]]);
  const replay=await gm.evaluate(async()=>{
    const h=ZargotaPersistentCharacters.tableHeroes().find(h=>h.sheetId==='test-esteros');
    const {visit}=ZargotaPersistentCharacters.shopState(h.id);
    return ZargotaPersistentCharacters.shopWrite(h.id,{type:'approve',visitId:visit.id,requestId:visit.result.id,lines:visit.result.lines});
  });
  assert.deepEqual(replay,{ok:true,changed:false});
  const notice=player.locator('#character-item-arrival [data-arrival-close]');
  if(await notice.count())await notice.click();else{await notice.waitFor();await notice.click();}
  await p.locator('.zshop-receipt img').first().waitFor();
  await p.screenshot({path:out+'/player-receipt.png'});
  await player.setViewportSize({width:320,height:650});
  assert.ok(await p.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'receipt and prices fit a narrow phone');
  await p.getByRole('button',{name:'Добавить · Полынь'}).click();await p.getByRole('button',{name:'Отправить корзину мастеру'}).click();
  await gm.locator('.zshop-badge').click();await g.getByRole('button',{name:'Отклонить'}).click();
  await p.getByText('Мастер отклонил корзину').waitFor();
  const declined=await read();assert.equal(declined.wallet,after.wallet);assert.equal(declined.bag,after.bag);
  console.log('PASS: market stock, player basket, GM refresh, insufficient funds, price override, removed line, single grant, rejection');
};
