'use strict';
const assert=require('node:assert/strict');
module.exports=async function gearScenario(page,out){
  const op=(name,id)=>page.locator('[data-op="'+name+'"]'+(id?'[data-id="'+id+'"]':''));
  await page.evaluate(()=>{
    const guard={id:'gear-guard',name:'Дозорный',nameUk:'Дозорець',role:'Стража села',roleUk:'Сільська варта',hp:12,portrait:'images/npcs/guard-watcher.png',
      loot:[{armoryId:'shp_featured_02',position:'hand'},{armoryId:'shp_featured_01',position:'belt'},{name:'Кошель',nameUk:'Калитка',image:'images/ui/item-icons/campaign-oil-v1/coin-pouch.webp',position:'bag'}]};
    localStorage.setItem('zg-live-enemies-v1:test-gm',JSON.stringify({on:true,players:[],round:1,turn:'guard-a',
      rows:['guard-a','guard-b'].map((id,i)=>({id,ref:guard.id,number:i+1,snapshot:guard,init:14-i,hp:i?12:0,statuses:[]}))}));
  });
  async function reopen(){
    await page.reload();await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
    await page.evaluate(()=>{zgIrlSessionStart();showPage('gm-table');});
  }
  await reopen();
  await page.locator('[data-gm-open]').filter({hasText:/Эстерос/}).first().click();
  await op('inspect','guard-a').click();await op('tab','gear').click();
  const cards=op('pick-gear'),send=op('table-loot');
  assert.equal(await cards.count(),3);
  const spearStats=cards.first().locator('.ed-loot-stats');
  assert.ok(await spearStats.isVisible());
  assert.match(await spearStats.innerText(),/1d6 · Колющий/);
  assert.match(await spearStats.innerText(),/1–2 клетки/);
  assert.match(await cards.nth(1).innerText(),/1d4/);
  assert.equal(await cards.nth(2).locator('.ed-loot-stats').count(),0);
  await page.evaluate(()=>ZargotaI18n.setLocale('uk'));
  assert.match(await spearStats.innerText(),/1d6 · Колючий/);
  assert.match(await spearStats.innerText(),/1–2 клітини/);
  await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
  await cards.nth(0).click();await cards.nth(1).click();
  assert.match(await send.innerText(),/На стол · 2/);
  await page.screenshot({path:out+'/equipment.png',animations:'disabled'});
  // If the encounter cannot be saved, the staged cards must remain with the enemy.
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='zg-live-enemies-v1:test-gm'){
        Storage.prototype.setItem=write;throw Error('test quota');
      }
      return write.call(this,key,value);
    };
  });
  await send.click();await page.waitForFunction(()=>!document.querySelector('[data-op=table-loot]').disabled);
  assert.equal(await cards.count(),3);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('zg-gm-table-objects-v1:test-gm')).some(r=>r.pendingEnemyLoot||r.definition?.id==='shp_featured_02')),false);
  await send.click();await cards.nth(1).waitFor({state:'detached'});assert.equal(await cards.count(),1);assert.ok(await send.isDisabled());
  await op('inspect','guard-b').click();await op('tab','gear').click();assert.equal(await cards.count(),3);
  await op('gear-catalog').click();
  await page.locator('[data-gear-search]').fill('копь');
  await op('gear-slot','hand').click();await op('equip-item','shp_featured_02').click();
  assert.equal(await cards.count(),4);
  await op('gear-catalog').click();
  await page.locator('[data-gear-search]').fill('жаровня');
  await op('equip-item','shp_counter_02').click();
  assert.match(await cards.last().innerText(),/Заряды 3 \/ 3/);
  await reopen();
  await op('inspect','guard-a').click();await op('tab','gear').click();
  assert.equal(await cards.count(),1);
  await page.evaluate(()=>ZargotaI18n.setLocale('uk'));assert.match(await cards.innerText(),/У сумці/);
  await op('close').first().click();
  const key=await page.evaluate(()=>JSON.parse(localStorage.getItem('zg-gm-table-objects-v1:test-gm')).find(r=>r.definition?.id==='shp_featured_02').id);
  const card=page.locator('[data-table-object="'+key+'"] .gmt-face');
  const target=page.locator('[data-gm-key]').filter({hasText:/Естерос|Эстерос/}).first();
  await card.dragTo(target);
  await page.waitForFunction(()=>characters.some(c=>c.inventoryItems?.some(i=>i.definitionId==='shp_featured_02' && i.qty===1)));
};
