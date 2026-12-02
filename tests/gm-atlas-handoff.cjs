'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function previewFloorToken(page,stage,kind,key,inspect){
  const token=stage.locator('[data-floor-token="'+key+'"][data-kind="'+kind+'"]');
  const name=await page.evaluate(({kind,key})=>ZargotaGmStatusLibrary.label(ZargotaGmStatusLibrary.lookup(kind,key)),{kind,key});
  const belongings=()=>page.evaluate(()=>JSON.stringify(characters.map(c=>[
    c.id,c.inventoryItems,c.journalEntries,c.contacts,c.family
  ])));
  const before=await belongings();
  await token.click();
  const reader=page.locator('#gmt-reader');
  assert.equal(await reader.getAttribute('aria-label'),name);
  if(inspect)await inspect(reader);
  await reader.locator('[data-reader-close]').first().click();
  assert.equal(await belongings(),before,'Opening '+key+' must not grant it to anyone');
}

function freeFloorPoint(stage,skip){
  return stage.evaluate((el,skip)=>{
    const bounds=el.getBoundingClientRect();
    for(const [u,v] of [[.4,.57],[.65,.70],[.29,.77],[.84,.35]]){
      if(skip && Math.hypot(u-skip.u,v-skip.v)<.15)continue;
      const x=Math.round(bounds.width*u),y=Math.round(bounds.height*v);
      const hit=document.elementFromPoint(bounds.x+x,bounds.y+y);
      if(hit?.closest('.gmap-stage')===el && !hit.closest('button'))return {x,y,u,v};
    }
    throw Error('No free visible drop point on the floor');
  },skip);
}

async function assertFloorPosition(token,row){
  const actual=await token.evaluate(button=>{
    const stage=button.closest('.gmap-stage').getBoundingClientRect(),bounds=button.getBoundingClientRect();
    return [(bounds.x+bounds.width/2-stage.x)/stage.width,(bounds.y+bounds.height/2-stage.y)/stage.height];
  });
  assert.ok(Math.abs(actual[0]-row.x)<.012 && Math.abs(actual[1]-row.y)<.012,
    'Portrait at '+actual.join(', ')+' should be at '+row.x+', '+row.y);
}

async function placeFloorTokens(page,map){
  await map.locator('[data-map-section=plans]').click();
  const stage=map.locator('.gmap-stage[data-floor="hall-common"]');
  const guest='person:ebg-pluviy', letter='document:fixture-letter';
  const readSpots=()=>page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1').map.document.map
    .pins.find(pin=>pin.id==='elder').plans.find(plan=>plan.id==='hall-common').spots);
  const before=await readSpots();
  await map.locator('[data-map-storage]').click();
  await page.locator('[data-gms-kind=people]').click();
  const ground=await freeFloorPoint(stage,null);
  const actor=page.locator('[data-gms-drag="'+guest+'"]');
  await actor.dragTo(stage,{targetPosition:{x:ground.x,y:ground.y}});
  const placed=(await readSpots()).find(spot=>spot.id.startsWith('placed-') && spot.people?.some(ref=>ref.key===guest));
  assert.ok(placed,'Dropping on bare floor creates a persistent point');
  assert.ok(Math.abs(placed.x-ground.u)<.015 && Math.abs(placed.y-ground.v)<.015,'Coordinates are relative to the artwork');
  const next=await freeFloorPoint(stage,ground);
  await stage.locator('[data-floor-token="'+guest+'"]').dragTo(stage,{targetPosition:{x:next.x,y:next.y}});
  const moved=(await readSpots()).filter(spot=>spot.people?.some(row=>row.key===guest));
  assert.deepEqual(moved.map(spot=>spot.id),[placed.id],'Moving a portrait preserves a single token and its stable ID');
  assert.ok(Math.abs(moved[0].x-next.u)<.015 && Math.abs(moved[0].y-next.v)<.015);
  await page.locator('[data-gms-kind=documents]').click();
  await page.locator('[data-gms-drag="'+letter+'"]').dragTo(stage.locator('[data-floor-spot=audience-door]'));
  const after=await readSpots();
  assert.equal(after.length,before.length+1,'Dropping on an existing mark adds no new point');
  assert.ok(after.find(spot=>spot.id==='audience-door').documents.some(ref=>ref.key===letter));
  await map.locator('[data-map-storage]').click();
  await map.locator('[data-floor-id=hall-office]').click();
  assert.equal(await map.locator('[data-floor-token="'+guest+'"]').count(),0);
  await map.locator('[data-floor-id=hall-common]').click();
  await previewFloorToken(page,stage,'people',guest);
  await previewFloorToken(page,stage,'documents',letter);
  await map.locator('[data-floor-id=hall-office]').click();
  const office=map.locator('.gmap-stage[data-floor=hall-office]'),keeper='person:morelesye-keeper';
  const portrait=office.locator('[data-floor-token="'+keeper+'"]');
  const readOffice=()=>page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1').map.document.map
    .pins.find(pin=>pin.id==='elder').plans.find(plan=>plan.id==='hall-office'));
  const original=await readOffice();
  const stop=original.spots.find(s=>s.id==='keepers-desk'), originalNpc=stop.people.find(p=>p.key===keeper);
  await assertFloorPosition(portrait,originalNpc);
  const destination=await freeFloorPoint(office,{u:originalNpc.x,v:originalNpc.y});
  await portrait.dragTo(office,{targetPosition:{x:destination.x,y:destination.y}});
  const changed=await readOffice(), desk=changed.spots.find(s=>s.id===stop.id);
  const movedNpc=desk.people.find(p=>p.key===keeper);
  assert.ok(Math.abs(movedNpc.x-destination.u)<.015 && Math.abs(movedNpc.y-destination.v)<.015);
  assert.deepEqual(changed,{...original,spots:original.spots.map(s=>s!==stop?s:
    {...s,people:s.people.map(p=>p!==originalNpc?p:{...p,x:movedNpc.x,y:movedNpc.y})})},
    'Moving the Keeper changes only the portrait coordinates at the desk');
  await assertFloorPosition(portrait,movedNpc);
  await office.locator('[data-floor-spot=keepers-desk]').press('Enter');
  assert.ok(await map.locator('[data-floor-detail=keepers-desk] [data-map-resource="'+keeper+'"]').isVisible());
  await previewFloorToken(page,office,'people',keeper);
  await map.locator('[data-map-overview]').click();
  return {x:movedNpc.x,y:movedNpc.y};
}

async function verifyTownHall(page,map,capture){
  const hallPin=map.locator('[data-pin=elder]');
  await hallPin.press('Enter');
  const sectionButtons=map.locator('.gmap-side [data-map-section]');
  const categories=await sectionButtons.evaluateAll(buttons=>buttons.map(button=>{
    const icon=button.querySelector('strong > [data-category-icon]');
    return {kind:button.dataset.mapSection,icon:icon?.dataset.categoryIcon,color:icon&&getComputedStyle(icon).color,
      hasName:!!button.querySelector('strong').textContent.trim(),hidden:icon?.getAttribute('aria-hidden')};
  }));
  assert.deepEqual(categories.map(row=>row.kind),['plans','items','people','documents']);
  assert.ok(categories.every(row=>row.kind===row.icon && row.hasName && row.hidden==='true'));
  assert.equal(new Set(categories.map(row=>row.color)).size,4);
  await sectionButtons.last().scrollIntoViewIfNeeded();
  await capture('36-map-category-icons.png',map.locator('.gmap-side'));
  await map.locator('[data-map-section=plans]').click();
  const plans=await page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1')
    .map.document.map.pins.find(pin=>pin.id==='elder').plans);
  assert.deepEqual(plans.map(plan=>plan.id),['hall-common','hall-office','hall-archive']);
  const bounds=await map.boundingBox(), stairDirections=[], readDocuments=new Set();
  const receipt='document:morelesye-hall-book-receipt';
  const recipient=page.locator('[data-gm-key]').filter({hasText:/Естерос|Эстерос/}).first();
  for(const [i,plan] of plans.entries()){
    const floorChoice=map.locator('[data-floor-id="'+plan.id+'"]');
    await floorChoice.click();
    const stage=map.locator('.gmap-stage[data-floor="'+plan.id+'"]');
    await stage.locator(':scope > img').evaluate(async (img,src)=>{
      await img.decode();
      if(img.getAttribute('src')!==src||img.naturalWidth<=800)throw Error('Town hall cutaway failed to load: '+src);
    },plan.image);
    assert.equal(await stage.locator('[data-floor-spot]').count(),plan.spots.length);
    assert.equal(await map.locator('[data-floor-detail]').count(),0);
    const overflow=await stage.locator('[data-floor-token]').evaluateAll(tokens=>tokens.flatMap(token=>{
      const art=token.querySelector('.gms-icon'),outer=token.getBoundingClientRect(),inner=art.getBoundingClientRect();
      return inner.left<outer.left-1 || inner.top<outer.top-1 || inner.right>outer.right+1 || inner.bottom>outer.bottom+1
        ? [{key:token.dataset.floorToken,button:[outer.width,outer.height],icon:[inner.width,inner.height]}] : [];
    }));
    assert.deepEqual(overflow,[],'Each portrait, illustration and fallback fits inside its own frame');
    await capture((26+i)+'-town-'+plan.id+'.png');
    if(plan.id==='hall-common'){
      const kazemir='person:morelesye-kazemir';
      const token=stage.locator('[data-floor-token="'+kazemir+'"]');
      const tokenCount=await stage.locator('[data-floor-token]').count();
      assert.ok(tokenCount>0);
      await token.locator('img').evaluate(async img=>{await img.decode();});
      await map.locator('[data-floor-markers]').click();
      assert.equal(await stage.locator('[data-floor-token]:visible').count(),0);
      await map.locator('[data-floor-markers]').click();
      assert.equal(await stage.locator('[data-floor-token]:visible').count(),tokenCount);
      const position=plan.spots.find(s=>s.id==='kazemir-hearth').people.find(p=>p.key===kazemir);
      await assertFloorPosition(token,position);
      await map.locator('[data-zoom-in]').click();
      await assertFloorPosition(token,position);
      await previewFloorToken(page,stage,'people',kazemir,async reader=>{
        const portrait=reader.locator('.gmt-person-identity img');
        await portrait.evaluate(img=>img.decode());
        const frame=await reader.boundingBox(),art=await portrait.boundingBox();
        assert.ok(art.width>=180 && art.width>=.38*frame.width,'The opened NPC card has a large portrait');
        assert.ok(Math.abs(art.width-art.height)<2,'A square source portrait retains its shape');
        assert.ok(await reader.locator('h2').evaluate(h=>h.scrollWidth<=h.clientWidth+1),'The name fits its column');
        await capture('35-kazemir-portrait.png',reader);
      });
      await map.locator('[data-zoom-value]').click();
      await capture('30-town-hall-npc-tokens.png');
    }else{
      assert.equal(await stage.locator('[data-floor-token="person:morelesye-kazemir"]').count(),0);
      if(plan.id==='hall-office')await previewFloorToken(page,stage,'items','morelesye-echo-ring');
      if(plan.id==='hall-archive'){
        await previewFloorToken(page,stage,'people','person:morelesye-gerdlin');
        await previewFloorToken(page,stage,'documents','document:morelesye-hall-postmarks');
      }
    }
    await floorChoice.click();
    for(const spot of plan.spots){
      const label=map.locator('[data-floor-index="'+spot.id+'"]');
      await label.press('Enter');
      const detail=map.locator('[data-floor-detail="'+spot.id+'"]');
      assert.equal(await detail.locator('.gmap-description').innerText(),spot.description);
      for(const {key} of spot.items||[])assert.ok(await detail.locator('[data-map-resource="'+key+'"]').isVisible(),key);
      if(spot.id==='ring-case'){
        await detail.locator('[data-map-resource="morelesye-echo-ring"]').click();
        const reader=page.locator('#gmt-reader');
        assert.match(await reader.innerText(),/Перстень Эха/i);
        await capture('32-town-hall-ring-card.png');
        await reader.locator('[data-reader-close]').first().click();
      }
      for(const {key} of spot.documents||[]){
        const resource=detail.locator('[data-map-resource="'+key+'"]');
        const doc=await page.evaluate(key=>ZargotaGmStatusLibrary.lookup('documents',key).document,key);
        for(const locale of ['ru','uk']){
          await page.evaluate(locale=>ZargotaI18n.setLocale(locale),locale);
          await resource.click();
          const reader=page.locator('#gmt-reader');
          await reader.waitFor();
          assert.equal(await reader.locator('.zgml-note-writing p').innerText(),locale==='ru'?doc.text:doc.textUk,key+' '+locale);
          if(key===receipt && locale==='ru'){
            await reader.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true})
              .filter(animation=>Number.isFinite(animation.effect.getComputedTiming().endTime))
              .map(animation=>animation.finished)));
            await capture('29-town-hall-receipt.png');
          }
          await reader.locator('[data-reader-close]').first().click();
        }
        await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
        if(key===receipt){
          await resource.dragTo(recipient);
          await page.waitForFunction(key=>characters.find(c=>c.campaignKey==='esteros')?.journalEntries?.some(d=>d.grantTemplateId===key),key);
        }
        readDocuments.add(key);
      }
      if(spot.destinationFloorId){
        const destination=plans.find(f=>f.id===spot.destinationFloorId);
        const landing=destination.spots.find(s=>s.id===spot.destinationSpotId);
        assert.equal(landing.destinationFloorId,plan.id);
        assert.equal(landing.destinationSpotId,spot.id);
        await detail.locator('[data-floor-destination]').press('Enter');
        assert.equal(await map.locator('.gmap-stage').getAttribute('data-floor'),destination.id);
        assert.equal(await map.locator('[data-floor-detail="'+landing.id+'"] h3').innerText(),landing.name);
        assert.deepEqual(await map.boundingBox(),bounds);
        stairDirections.push(plan.id+'>'+destination.id);
        await floorChoice.click();
      }else await map.locator('[data-floor-index-back]').click();
    }
  }
  assert.deepEqual(stairDirections.sort(),['hall-common>hall-office','hall-office>hall-common',
    'hall-common>hall-archive','hall-archive>hall-common'].sort());
  for(const key of [receipt,'document:morelesye-hall-postmarks','document:morelesye-hall-outgoing','document:morelesye-written-folio-pass','document:morelesye-archive-leaf'])
    assert.ok(readDocuments.has(key),key);
  await page.keyboard.press('Escape');
  assert.equal(await hallPin.getAttribute('aria-pressed'),'true');
  assert.equal(await map.locator('.gmap-stage [data-floor-token]').count(),0);
}

async function verifyGangDossiers(page,map,capture){
  const dialog=page.locator('dialog#irl-prep-panel[open]');
  const detail=dialog.locator('#irl-prep-detail');
  const dossiers=map.locator('details.gmap-dossiers');
  const key='person:morelesye-kazemir';
  const grantCount=()=>page.evaluate(key=>characters.flatMap(c=>c.contacts||[])
    .filter(person=>person.grantTemplateId===key).length,key);
  assert.equal(await grantCount(),0);
  for(const [pinId,expected] of [
    ['elder',['morelesye-essa','morelesye-brandur','morelesye-tail']],
    ['tavern',['morelesye-tail','morelesye-tenril','morelesye-gang-watch']],
    ['lighthouse',['morelesye-garda']]
  ]){
    const pin=map.locator('[data-pin="'+pinId+'"]');
    if(await pin.getAttribute('aria-pressed')!=='true')await pin.press('Enter');
    const summary=dossiers.locator(':scope > summary');
    if(!await dossiers.evaluate(d=>d.open))await summary.press('Enter');
    for(const id of expected)assert.ok(await dossiers.locator('[data-map-dossier="'+id+'"]').isVisible(),pinId+' '+id);
    assert.ok(await dossiers.locator('[data-map-dossier="gang-roster"]').isVisible());
    if(pinId!=='tavern')continue;
    const origin=dossiers.locator('[data-map-dossier="gang-roster"]');
    await origin.press('Enter');
    const title=detail.locator('h2');
    await title.waitFor();
    assert.match(await title.innerText(),/Щепотка Ночи/i);
    const member=detail.locator('[data-prep-member="morelesye-tenril"]');
    assert.ok(await member.isVisible());
    await capture('34-gang-roster.png');
    await member.click();
    assert.match(await title.innerText(),/Тенриль Склизь/i);
    assert.match(await detail.innerText(),/Уллер/);
    await page.evaluate(()=>ZargotaI18n.setLocale('uk'));
    assert.match(await title.innerText(),/Тенріль Слизь/i);
    assert.match(await detail.innerText(),/Таємниця Майстра/i);
    assert.ok(await detail.getByRole('heading',{name:'Де зустріти'}).isVisible());
    assert.ok((await detail.getByRole('link',{name:/План будинку/}).getAttribute('href')).endsWith('moveToWidget=3458764636751900831'));
    assert.match(await detail.innerText(),/Уллер/);
    await capture('33-gang-dossier.png');
    await page.keyboard.press('Escape');
    assert.equal(await dialog.count(),0);
    assert.ok(await origin.evaluate(el=>el===document.activeElement),'Escape returns focus to the dossier opener after a language change');
    assert.equal(await pin.getAttribute('aria-pressed'),'true');
    assert.ok(await map.isVisible());
    await origin.press('Enter');
    await detail.locator('[data-prep-member="morelesye-gniloslav"]').click();
    const filter=dialog.locator('#irl-prep-place');
    await filter.selectOption('offstage');
    assert.equal(await dialog.locator('[data-prep-id]').count(),1);
    assert.ok(await detail.getByRole('heading',{name:'Участь у сюжеті'}).isVisible());
    await filter.selectOption('lighthouse');
    assert.equal(await dialog.locator('[data-prep-id="morelesye-gniloslav"]').count(),0);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
  }
  await dossiers.locator(':scope > summary').press('Enter');
  assert.equal(await map.locator('[data-map-person="person:morelesye-uller"],[data-map-dossier="morelesye-uller"],[data-map-related]').count(),0);
  await capture('37-morelesye-lighthouse.png',map.locator('.gmap-side'));
  await map.locator('[data-pin=elder]').press('Enter');
  const contact=map.locator('[data-map-person="'+key+'"]');
  await contact.click();
  const reader=page.locator('#gmt-reader');
  assert.match(await reader.innerText(),/Каземир/);
  await reader.locator('[data-reader-close]').first().click();
  assert.equal(await grantCount(),0,'Browsing locations, skipping dossiers and inspecting the public contact grants nothing');
  const recipient=page.locator('[data-gm-key]').filter({hasText:/Естерос|Эстерос/}).first();
  await contact.dragTo(recipient);
  await page.waitForFunction(key=>characters.find(c=>c.campaignKey==='esteros')?.contacts?.some(p=>p.grantTemplateId===key),key);
  assert.equal(await grantCount(),1,'The explicit grant reaches exactly one character');
}

async function verifyLighthouseApproach(page,map,places,capture){
  const route=[
    ['south-road','morelesye-southern-gate-panorama.webp'],
    ['lighthouse-gate','morelesye-palisade-gate-panorama.webp'],
    ['fog-beyond-wall','morelesye-beyond-wall-fog.webp'],
    ['fir-rise','morelesye-fir-rise.webp'],
    ['lighthouse','morelesye-lighthouse.jpg']
  ];
  for(const [id,file] of route){
    const place=places.find(pin=>pin.id===id);
    const image='images/maps/'+file;
    assert.equal(place?.image,image,id);
    const pin=map.locator('[data-pin="'+id+'"]');
    if(await pin.getAttribute('aria-pressed')!=='true'){
      if(id==='lighthouse-gate')await map.locator('.gmap-side').evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await pin.press('Enter');
      assert.equal(await map.locator('.gmap-side').evaluate(el=>el.scrollTop),0,'New locations open at their heading');
    }
    for(const [locale,suffix] of [['uk','Uk'],['ru','']]){
      await page.evaluate(locale=>ZargotaI18n.setLocale(locale),locale);
      assert.equal(await map.locator('.gmap-place-header h3').innerText(),place['name'+suffix]);
      assert.equal(await map.locator('.gmap-side .gmap-description').innerText(),place['description'+suffix]);
      assert.equal(await map.locator('[data-map-art] img').getAttribute('src'),image);
      if(id==='lighthouse-gate'){
        const patrol=await map.locator('[data-sense=social] span').innerText();
        assert.ok(patrol.includes(locale==='uk'?'щогодини':'каждый час'));
        assert.match(patrol,/23:30/);
      }
    }
    const preview=map.locator('[data-map-art]');
    await preview.click();
    const reader=map.locator('.gmap-art-dialog[open]');
    assert.equal(await reader.getAttribute('aria-label'),place.name);
    const artwork=reader.locator('img');
    assert.equal(await artwork.getAttribute('src'),image);
    const [width,height]=await artwork.evaluate(async img=>{
      await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    });
    assert.deepEqual([width,height],id==='lighthouse'?[1536,1024]:[1672,941],file);
    if(id==='lighthouse-gate')await capture('38-morelesye-palisade-art.png',reader);
    await page.keyboard.press('Escape');
    assert.equal(await reader.count(),0);
    assert.equal(await pin.getAttribute('aria-pressed'),'true');
    assert.equal(await map.locator('.gmap-stage > img').getAttribute('src'),'images/maps/morelesye-author.png');
    if(id==='lighthouse-gate')await capture('39-morelesye-palisade-on-map.png');
  }
}

// Runs on the isolated GM client from gm-map-workspace-edge.cjs.
module.exports = async function verifyAtlasHandoff(page, screenshotDirectory) {
  const viewer=page.locator('.gm-atlas-surface');
  const startUrl=page.url();
  const openMore=()=>marker(morelesye).press('Enter');
  const map = page.locator('.gmap-window');
  const morelesye = 'wo_mnnjp8ua_ooigte';
  const ebg = 'wo_mnp96z25_n7fgv2';

  const row = id => viewer.locator('.place-row[data-id="' + id + '"]');
  const viewBox = () => viewer.locator('#map').getAttribute('viewBox');

  async function capture(filename,target=page) {
    if (!screenshotDirectory) return;
    await fs.mkdir(screenshotDirectory, {recursive: true});
    await target.screenshot({path: path.join(screenshotDirectory, filename), animations: 'disabled'});
  }

  // Reopen an existing master's stock with a previously edited row.
  const migrated=await page.evaluate(()=>{
    const api=ZargotaGmStatusLibrary, state=api.preparationState();
    const key='document:morelesye-lighthouse-v1';
    const map=state.templates.find(entry=>entry.key===key).document.map;
    const house=map.pins.find(pin=>pin.id==='cursed-house');
    const original=house.items;
    house.items=[{key:'morelesye-privy-key',options:{qty:3}}];
    api.saveMap(key,map);
    localStorage.removeItem(state.owner+':morelesye-place-items-v1');
    const readHouse=()=>api.preparedMap(key).document.map.pins.find(pin=>pin.id==='cursed-house');
    const once=readHouse(),twice=readHouse();
    // Restore the fresh-profile ordering for the visual portion of the test.
    house.items=original;
    api.saveMap(key,map);
    return once.items.length===6 && once.items[0].options.qty===3 &&
      JSON.stringify(once.items)===JSON.stringify(twice.items);
  });
  assert.ok(migrated,'Existing quantity is preserved, missing finds are added exactly once');

  await page.locator('.gms-launcher').click();
  await page.locator('[data-gms-kind=maps]').click();
  await page.locator('[data-gms-atlas]').click();
  await viewer.locator('#fit').waitFor();
  assert.equal(await map.locator('iframe').count(),0);
  assert.equal(await viewer.locator('#art').getAttribute('href'), 'gm-atlas/island-dorogograd.webp');
  await page.waitForFunction(()=>document.querySelector('.gm-atlas-surface')?.shadowRoot.querySelector('#map').viewBox.baseVal.x<0);
  const startingBounds=await map.boundingBox();
  const heightInMapUnits=async()=>Number((await viewBox()).split(' ')[3]);
  assert.ok(await heightInMapUnits()>=2340, 'The whole island fits on entry');
  assert.ok(await viewer.locator('#side').isHidden());
  const marker = id => viewer.locator('.pin[data-id="' + id + '"][role=button]');
  await marker(ebg).waitFor();
  assert.equal(await viewer.locator('.party-route').count(),0);
  assert.equal(await marker(morelesye).getAttribute('data-anchor'), '338,821');
  await viewer.locator('#art').evaluate(async art => {
    const image = new Image();
    image.src = art.getAttribute('href');
    await image.decode();
    if (image.naturalWidth !== 2720 || image.naturalHeight !== 3040) throw Error('Unexpected atlas painting');
  });
  await capture('08-global-settlement-markers.png');
  const filter=viewer.getByRole('combobox',{name:'Задания между поселениями'});
  const thomas='tomas-daughter-of-the-sea',deliveries='pluviy-fish-deliveries';
  const inquiry='morelesye-lighthouse-inquiry';
  assert.equal(await filter.locator('option[value="'+thomas+'"],option[value="grub-midnight"],option[value="'+inquiry+'"]').count(),0);
  await openMore();
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>
    key.endsWith(':morelesye-lighthouse-approach-v1')&&localStorage.getItem(key)==='1'));
  const reviewed=await page.evaluate(()=>{
    const {map,state}=ZargotaMapPreparation.read('document:morelesye-lighthouse-v1');
    return {
      places:map.document.map.pins.map(({id,name,nameUk,description,descriptionUk,image})=>
        ({id,name,nameUk,description,descriptionUk,image})),
      pass:state.templates.find(entry=>entry.key==='document:morelesye-written-folio-pass').document.text
    };
  });
  assert.equal(reviewed.places.length,23);
  assert.match(reviewed.pass,/до одного месяца/);
  for(const {id,name} of reviewed.places){
    const pin=map.locator('[data-pin="'+id+'"]');
    if(await pin.getAttribute('aria-pressed')!=='true')await pin.press('Enter');
    assert.equal(await map.locator('.gmap-place-header h3').innerText(),name);
    assert.equal(await map.locator('[data-map-related], .gmap-related').count(),0,id);
  }
  await verifyLighthouseApproach(page,map,reviewed.places,capture);
  await verifyGangDossiers(page,map,capture);
  const housePin=map.locator('[data-pin=tomas-house]');
  await housePin.press('Enter');
  await map.locator('[data-map-section=plans]').click();
  const floor=map.locator('.gmap-stage[data-floor="guest-floor"]');
  await floor.waitFor();
  assert.equal(await map.locator('[data-floor-id]').count(),1);
  const housePlan=await page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1')
    .map.document.map.pins.find(pin=>pin.id==='tomas-house').plans[0]);
  const dimensions=await floor.locator(':scope > img').evaluate(async img=>{
    await img.decode();
    return {width:img.naturalWidth,src:img.getAttribute('src')};
  });
  assert.ok(dimensions.width>800 && dimensions.src.endsWith(housePlan.image),'The master sees the full cutaway');
  assert.equal(await floor.locator('[data-floor-spot]').count(),housePlan.spots.length);
  await capture('25-thomas-rooms-plan.png');
  for(const spot of housePlan.spots){
    const marker=floor.locator('[data-floor-spot="'+spot.id+'"]');
    assert.equal(await marker.getAttribute('aria-label'),spot.name);
    assert.equal(await marker.getAttribute('data-floor-action'),spot.action);
    await map.locator('[data-floor-index="'+spot.id+'"]').press('Enter');
    const detail=map.locator('[data-floor-detail="'+spot.id+'"]');
    assert.equal(await detail.locator('.gmap-description').innerText(),spot.description);
    for(const ref of [...(spot.items||[]),...(spot.documents||[])]){
      assert.ok(await detail.locator('[data-map-resource="'+ref.key+'"]').isVisible(),ref.key);
    }
    for(const {key} of spot.documents||[]){
      await detail.locator('[data-map-resource="'+key+'"]').click();
      const reader=page.locator('#gmt-reader');
      await reader.waitFor();
      const record=await page.evaluate(key=>ZargotaGmStatusLibrary.lookup('documents',key).document,key);
      assert.ok((await reader.innerText()).includes(record.text.slice(0,25)),key);
      await reader.locator('[data-reader-close]').first().click();
    }
    await map.locator('[data-floor-index-back]').click();
  }
  await page.keyboard.press('Escape');
  assert.equal(await housePin.getAttribute('aria-pressed'),'true');
  await verifyTownHall(page,map,capture);
  const keeperPosition=await placeFloorTokens(page,map);
  const questControl=map.locator('[data-map-quests]');
  await questControl.click();
  await map.locator('[data-map-quest="'+thomas+'"]').click();
  await map.locator('[data-pin=notice-board][data-map-quest-linked]').waitFor();
  assert.ok(await map.locator('[data-pin=tomas-house][data-map-quest-linked]').isVisible());
  async function verifyLocalChapter(mapKey,id){
    const stages=await page.evaluate(({mapKey,id})=>ZargotaMapPreparation.read(mapKey)
      .map.document.map.quests.find(q=>q.id===id).steps,{mapKey,id});
    if(id===inquiry)assert.deepEqual(stages.slice(-4).map(s=>[s.id,s.pinId]),[
      ['lighthouse-road','lighthouse-gate'],['enter-fog','fog-beyond-wall'],
      ['fir-rise','fir-rise'],['reach-lighthouse','lighthouse']
    ]);
    for(const [i,step] of stages.entries()){
      await questControl.click();
      await map.locator('[data-map-quest-step="'+i+'"]').click();
      const roomTarget=id===thomas && {
        'daughters-room':'mirror-doll', 'cellar-book':'cellar-stairs', 'night-guest':'evening-table'
      }[step.id];
      if(roomTarget)assert.deepEqual([step.floorId,step.spotId],[housePlan.id,roomTarget]);
      if(step.id==='keepers-account')assert.deepEqual([step.floorId,step.spotId],['hall-office','keepers-desk']);
      if(id===inquiry && ['first-audience','return-audience'].includes(step.id))assert.deepEqual(
        [step.pinId,step.floorId,step.spotId],['elder','hall-office','keepers-desk']);
      if(step.spotId){
        const target=map.locator('.gmap-stage[data-floor="'+step.floorId+'"]');
        const marker=target.locator('[data-floor-spot="'+step.spotId+'"][data-map-quest-linked]');
        assert.equal(await marker.getAttribute('aria-pressed'),'true');
        assert.ok(await map.locator('[data-floor-detail="'+step.spotId+'"]').isVisible());
      }else{
        assert.equal(await map.locator('[data-pin="'+step.pinId+'"]').getAttribute('aria-pressed'),'true');
      }
      assert.equal(await map.locator('[data-map-quest-note="'+step.id+'"] p').innerText(),step.description);
      if(step.id==='daughters-room'){
        await capture('24-thomas-house.png');
        await page.evaluate(()=>ZargotaI18n.setLocale('uk'));
        assert.equal(await map.locator('[data-map-quest-note="'+step.id+'"] p').innerText(),step.descriptionUk);
        assert.equal(await floor.locator('[data-floor-spot="'+roomTarget+'"]').getAttribute('aria-label'),
          housePlan.spots.find(spot=>spot.id===roomTarget).nameUk);
        await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
      }
    }
    return stages.length;
  }
  await questControl.click();
  await map.locator('[data-map-quest="'+inquiry+'"]').click();
  assert.equal(await verifyLocalChapter('document:morelesye-lighthouse-v1',inquiry),10);
  await questControl.click();
  await map.locator('[data-map-quest="'+thomas+'"]').click();
  assert.equal(await verifyLocalChapter('document:morelesye-lighthouse-v1',thomas),6);
  await map.locator('[data-map-back-atlas]').click();
  assert.equal(await filter.inputValue(),'');
  assert.equal(await filter.locator('option[value="'+inquiry+'"]').count(),0,'A prepared local lighthouse quest stays off the island');
  assert.equal(await viewer.locator('.pin.quest-linked').count(),0);
  assert.equal(await map.locator('[data-map-quest-note]:visible,[data-map-quest-local]:visible').count(),0);
  await map.locator('[data-map-back-atlas]').click();
  assert.ok(await map.locator('[data-map-quest-note="shore-choice"]').isVisible(),'Local quest and stage survive an atlas visit');
  await map.locator('[data-map-back-atlas]').click();
  await filter.selectOption(deliveries);
  assert.equal(await viewer.locator('.pin.quest-linked').count(),2);
  assert.ok(await marker(morelesye).getAttribute('aria-description'));
  await capture('23-global-fish.png');
  await openMore();
  assert.equal(await verifyLocalChapter('document:morelesye-lighthouse-v1',deliveries),3);
  await map.locator('[data-map-back-atlas]').click();
  assert.equal(await filter.inputValue(),deliveries);
  assert.equal(await viewer.locator('.pin.quest-linked').count(),2,'Both villages take part in the same deliveries quest');
  assert.equal(await filter.locator('option[value="'+deliveries+'"]').count(),1);
  await marker(ebg).press('Enter');
  await map.locator('[data-pin=tavern][data-map-quest-linked]').waitFor();
  assert.match(await questControl.innerText(),/Плувий/);
  assert.equal(await verifyLocalChapter('document:ebg-map-v1',deliveries),2);
  await map.locator('[data-map-back-atlas]').click();
  await filter.selectOption('');
  assert.equal(await viewer.locator('.pin.quest-linked').count(),0);
  await map.locator('[data-map-back-atlas]').click();
  assert.equal(await map.locator('[data-pin][data-map-quest-linked]').count(),0,'Returning from a cleared global quest clears local highlighting');
  await map.locator('[data-map-back-atlas]').click();
  await viewer.locator('#ruler-button').click();
  await marker(ebg).press('Enter');
  const rect=await viewer.locator('#map').boundingBox();
  const bend={x:Math.round(rect.width*.77),y:Math.round(rect.height*.78)};
  await viewer.locator('#map').click({position:bend});
  await viewer.locator('#undo-point').click();
  assert.equal(await viewer.locator('#measure-path .handle').count(),1);
  await viewer.locator('#map').click({position:bend});
  const handle=await viewer.locator('[data-handle="1"]').boundingBox();
  const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
  const initial=await viewer.locator('.party-route').getAttribute('d');
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+20,y-35,{steps:5});await page.mouse.up();
  assert.notEqual(await viewer.locator('.party-route').getAttribute('d'),initial);
  await marker(morelesye).locator('.stop-paper').click();
  const measure=viewer.locator('#ruler-result');
  assert.match(await measure.innerText(), /км/);
  const foot=await measure.innerText();
  await viewer.locator('#transport summary').click();
  await viewer.locator('#ruler-options button').nth(1).click();
  assert.notEqual(await measure.innerText(), foot);
  await viewer.locator('#transport summary').click();
  await viewer.locator('#ruler-options button img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  await capture('09-atlas-ruler.png');
  await viewer.locator('#finish-path').click();
  const route=await viewer.locator('.party-route').getAttribute('d');
  for (const [id, spot, art] of [[morelesye,'lighthouse','morelesye-author.png'],[ebg,'temple','ebatyetogdensk-painted-v1.webp']]) {
    await viewer.locator('.pin[data-id="'+id+'"] .stop-paper').click();
    await map.locator('[data-pin='+spot+']').waitFor();
    assert.deepEqual(await map.boundingBox(),startingBounds);
    if(id===morelesye){
      await page.waitForFunction(()=>!document.querySelector('.gmap-window.is-opening'));
      const common=await page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1').map.document.map
        .pins.find(pin=>pin.id==='elder').plans.find(plan=>plan.id==='hall-common'));
      assert.equal(common.spots.filter(s=>s.id.startsWith('placed-') && s.people?.some(r=>r.key==='person:ebg-pluviy')).length,1);
      assert.ok(common.spots.find(s=>s.id==='audience-door').documents.some(r=>r.key==='document:fixture-letter'));
      const savedKeeper=await page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1').map.document.map
        .pins.find(p=>p.id==='elder').plans.find(f=>f.id==='hall-office').spots.find(s=>s.id==='keepers-desk')
        .people.find(p=>p.key==='person:morelesye-keeper'));
      assert.deepEqual({x:savedKeeper.x,y:savedKeeper.y},keeperPosition,'The authored portrait stays in its new position after a village revisit');
      await capture('10-atlas-morelesye-inline.png');
    }
    assert.ok((await map.locator('.gmap-stage > img').getAttribute('src')).endsWith(art));
    await map.locator('[data-map-back-atlas]').click();
    await marker(id).waitFor();
    assert.ok(await heightInMapUnits()>=2340);
    const side=map.locator('.gmap-side');
    const left=await side.boundingBox(),right=await viewer.boundingBox();
    assert.ok(left.width>0 && right.x>=left.x+left.width-1);
    if(id===ebg){
      assert.match(await side.innerText(),/Плув/);
      await capture('12-atlas-with-tavern.png');
    }
    assert.equal(await viewer.locator('.party-route').getAttribute('d'),route);
  }
  await viewer.locator('#fit').click();
  assert.ok(Number((await viewBox()).split(' ')[3]) >= 2339);
  await viewer.locator('#mobile-list').click();
  assert.ok(await row(ebg).isVisible());
  await viewer.locator('#mobile-list').click();
  await viewer.locator('#painted').click();
  assert.equal(await viewer.locator('#art').getAttribute('href'),'gm-atlas/source.jpg');
  assert.equal(await viewer.locator('.pin').count(),2);
  assert.equal(await viewer.locator('#original').count(),0);
  await viewer.locator('#minus').click();
  const svg=await viewer.locator('#map').boundingBox();
  const beforePan=await viewBox();
  await page.mouse.move(svg.x+svg.width*.72,svg.y+svg.height*.8);
  await page.mouse.down();await page.mouse.move(svg.x+svg.width*.58,svg.y+svg.height*.8,{steps:6});await page.mouse.up();
  assert.notEqual(await viewBox(),beforePan);
  for(let i=0;i<8;i++)await viewer.locator('#plus').click();
  assert.ok(Number((await viewBox()).split(' ')[3])<180);
  await viewer.locator('#fit').click();
  const header=await map.locator('h2').boundingBox();
  const panel=map,originalRect=await panel.boundingBox();
  await page.mouse.move(header.x+10,header.y+10);await page.mouse.down();
  await page.mouse.move(header.x+28,header.y+20,{steps:5});await page.mouse.up();
  const moved=await panel.boundingBox();assert.ok(moved.x>originalRect.x+12&&moved.y>originalRect.y+6);
  const previousView = await viewBox();
  await capture('01-global-morelesye.png');
  await openMore();
  await map.locator('[data-pin=lighthouse]').waitFor();
  assert.match(await map.locator('.gmap-stage > img').getAttribute('src'), /morelesye-author\.png/);
  assert.ok(await map.locator('[data-pin=cursed-house]').isVisible());
  await map.locator('[data-map-back-atlas]').waitFor();
  await page.evaluate(() => ZargotaI18n.setLocale('uk'));
  assert.equal(await map.locator('.gmap-side [data-map-person]').count(), 2);
  assert.equal(await map.locator('.gmap-side [data-group=items] [data-map-resource]:enabled').count(), 2);
  assert.equal(await map.locator('.gmap-gm-hint').count(),0);
  assert.equal(await map.locator('.gmap-section').first().getAttribute('data-group'),'items');
  const settings = map.locator('[data-map-settings] summary');
  await settings.click();
  await map.locator('[data-map-pref=labels]').check();
  await settings.click();
  await page.waitForFunction(() => !document.querySelector('.gmap-window.is-opening'));
  assert.ok(await map.locator('[data-zoom-out]').isEnabled());
  const visibleLabels = await map.locator('.gmap-stage').evaluate(stage => {
    const art = stage.getBoundingClientRect();
    return Array.from(stage.querySelectorAll('.gmap-pin small'))
      .filter(label => getComputedStyle(label).visibility === 'visible')
      .map(label => {
        const box = label.getBoundingClientRect(), pin = label.parentElement.getBoundingClientRect();
        return box.left >= art.left && box.right <= art.right && box.top >= art.top && box.bottom <= art.bottom
          && Math.max(box.left - pin.right, pin.left - box.right, box.top - pin.bottom, pin.top - box.bottom) <= 10;
      });
  });
  assert.ok(visibleLabels.length > 3 && visibleLabels.every(Boolean), 'Readable labels stay near their pins on the map');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.gmap-window img')).every(img => img.complete && img.naturalWidth));
  await map.locator('[data-map-person]').first().scrollIntoViewIfNeeded();
  assert.ok(await map.locator('.gmap-place-content').evaluate(el=>el.scrollHeight<=el.clientHeight+2));
  await capture('03-morelesye-tavern-uk.png');
  const profiles = map.locator('.gmap-side [data-map-person] img');
  assert.equal(await profiles.count(), 2, 'Both tavern contacts have portraits');
  const tavernCues=map.locator('.gmap-cue-strip');
  await tavernCues.scrollIntoViewIfNeeded();
  assert.match(await tavernCues.innerText(),/Корам ставить поруч ще один кухоль/);
  assert.ok(await tavernCues.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await capture('11-tavern-cues-uk.png');
  await map.locator('[data-pin=feana-shore]').click();
  const cues = map.locator('.gmap-side > .gmap-cue-strip:last-child');
  assert.equal(await cues.locator('li:visible').count(), 3);
  assert.match(await cues.locator('[data-sense=scent]').innerText(), /рушнику/);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.gmap-window img')).every(img => img.complete && img.naturalWidth));
  await cues.scrollIntoViewIfNeeded();
  const cueBounds = await cues.evaluate(list => {
    const footer = list.getBoundingClientRect();
    const side = list.parentElement.getBoundingClientRect();
    return {top:footer.top-side.top,bottom:side.bottom-footer.bottom,
      overflow:Math.max(0,...Array.from(list.querySelectorAll('span'),span=>span.scrollHeight-span.clientHeight))};
  });
  assert.ok(cueBounds.top>=-1 && cueBounds.bottom>=-1 && cueBounds.overflow<=1,
    'The expanded phrases fit in the footer without clipping: '+JSON.stringify(cueBounds));
  await capture('07-feana-cues-footer.png');
  const preview = map.locator('[data-map-art]');
  const art = map.locator('.gmap-art-dialog[open]');
  await preview.press('Enter');
  await art.waitFor();
  assert.equal(await art.locator('img').getAttribute('src'), await preview.locator('img').getAttribute('src'));
  await capture('06-feana-illustration.png');
  await page.keyboard.press('Escape');
  assert.equal(await art.count(), 0);
  assert.equal(await preview.evaluate(button => button === document.activeElement), true);
  assert.equal(await map.locator('[data-pin=feana-shore]').getAttribute('aria-pressed'), 'true');
  await preview.click();
  await art.getByRole('button', {name:'Закрити зображення'}).click();
  assert.equal(await art.count(), 0);
  await map.locator('[data-pin=docks]').click();
  await map.locator('[data-zoom-in]').click();
  assert.equal(await map.locator('.gmap-related,[data-map-related]').count(),0);
  await map.locator('[data-pin=fish-market]').press('Enter');
  assert.equal(await map.locator('[data-pin=fish-market]').getAttribute('aria-pressed'), 'true');
  assert.equal(await map.locator('[data-zoom-value]').textContent(), '125%');
  assert.equal(await map.locator('.gmap-related,[data-map-related]').count(),0);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.gmap-window img')).every(img => img.complete && img.naturalWidth));
  await capture('05-morelesye-market.png');
  await map.locator('[data-pin=elder]').press('Enter');
  assert.equal(await map.locator('[data-pin=elder]').getAttribute('aria-pressed'), 'true');
  await map.locator('[data-zoom-value]').click();
  await map.locator('[data-pin=notice-board]').click();
  await map.locator('.gmap-side h3').filter({hasText:'Дошка оголошень'}).waitFor();
  const boardCheck=await page.evaluate(async()=>{
    const api=ZargotaMapPreparation, patch=ZargotaMorelesyeBoardPatch;
    const snapshot=api.read(patch.mapKey), pins=snapshot.map.document.map.pins;
    const board=pins.find(p=>p.id==='notice-board'), square=pins.find(p=>p.id==='obelisk');
    const keys=board.documents.map(row=>row.key||row);
    return {count:new Set(keys).size, links:square.documents.map(row=>row.key||row),
      elsewhere:pins.filter(p=>p!==board).flatMap(p=>(p.documents||[]).filter(r=>keys.includes(r.key||r)).map(r=>[p.id,r.key||r])),
      readable:keys.every(key=>{const d=ZargotaGmStatusLibrary.lookup('documents',key)?.document;return d?.text&&d?.textUk;}),
      repeat:ZargotaMorelesyeReconciliation.build(snapshot)};
  });
  assert.equal(boardCheck.count,10);
  assert.ok(boardCheck.readable);
  assert.ok(!boardCheck.links.includes('document:morelesye-house-notice'));
  assert.deepEqual(boardCheck.elsewhere,[]);
  assert.equal(boardCheck.repeat,null);
  await capture('17-morelesye-notice-board-uk.png');
  const questMenu=map.locator('[data-map-quests]');
  await questMenu.waitFor();
  const quest=await page.evaluate(async()=>{
    const api=ZargotaMapPreparation,definition=ZargotaMorelesyeQuests;
    const snapshot=api.read(definition.mapKey);
    if(await api.installQuests(definition,snapshot))throw Error('Existing quest was reinstalled');
    return snapshot.map.document.map.quests.find(q=>q.id==='grub-midnight');
  });
  assert.equal(quest.creatureId,'1778219958329');
  assert.ok(['notice-board','cursed-house','graveyard'].every(id=>quest.steps.some(s=>s.pinId===id)));
  const linkedPins=map.locator('[data-pin][data-map-quest-linked]');
  assert.equal(await linkedPins.count(),0);
  await questMenu.click();
  await map.locator('[data-map-quest="grub-midnight"]').click();
  assert.equal(await linkedPins.count(),new Set(quest.steps.map(s=>s.pinId)).size);
  await capture('20-morelesye-quest-map.png');
  for(const [index,step] of quest.steps.entries()){
    await questMenu.click();
    await map.locator('[data-map-quest-step="'+index+'"]').click();
    const note=map.locator('[data-map-quest-note="'+step.id+'"]');
    assert.equal(await note.locator('p').innerText(),step.descriptionUk);
    if(step.id==='archive')assert.deepEqual([step.floorId,step.spotId],['hall-archive','journal-case']);
    if(step.spotId){
      const marker=map.locator('[data-floor-spot="'+step.spotId+'"][data-map-quest-linked]');
      assert.equal(await marker.getAttribute('aria-pressed'),'true');
      assert.equal(await map.locator('.gmap-stage').getAttribute('data-floor'),step.floorId);
    }else assert.equal(await map.locator('[data-pin="'+step.pinId+'"]').getAttribute('aria-pressed'),'true');
    if(step.id==='first-sighting'){
      await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
      assert.equal(await note.locator('p').innerText(),step.description);
      await capture('21-mrakochas-house.png');
      await page.evaluate(()=>ZargotaI18n.setLocale('uk'));
    }
  }
  await questMenu.click();
  await map.locator('[data-map-quest-clear]').click();
  assert.equal(await linkedPins.count(),0);
  assert.equal(await map.locator('[data-map-quest-note]').count(),0);
  const prepared = await page.evaluate(() => {
    const api = ZargotaGmStatusLibrary;
    const {pins} = api.preparedMap('document:morelesye-lighthouse-v1').document.map;
    return pins.map(pin => ({
      id:pin.id, image:pin.image,
      items:pin.items?.every(row=>api.lookup('items',row.key||row)?._item),
      bilingual:['sound','scent','sight'].every(k => pin.cues[k] && pin.cues[k+'Uk']),
      portraits:(pin.people || []).every(row => api.lookup('people', row.key || row)?.iconPath)
    }));
  });
  assert.equal(prepared.length, 23);
  for (const pin of prepared) assert.ok(pin.image && pin.bilingual && pin.portraits && pin.items, pin.id);
  assert.equal(await map.locator('[data-map-section=plans]').count(),0);
  await map.locator('[data-pin=cursed-house]').click();
  const bossButton=map.locator('.gmap-side [data-map-quest-creature="grub-midnight"]');
  await bossButton.click();
  const boss=page.locator('.ed-reference');
  await boss.waitFor();
  assert.match(await boss.innerText(),/Морокочас/);
  assert.match(await boss.innerText(),/55/);
  assert.equal(await boss.locator('.ed-movement-note').innerText(),'Лазіння 9');
  await boss.locator('img[src*="mrakochas"]').first().evaluate(img=>img.decode());
  assert.ok(await map.isVisible(),'Inspecting a creature keeps the map open');
  await capture('22-mrakochas-boss.png');
  await boss.locator('[data-op=prepare-creature]').click();
  const setup=page.locator('.ed-setup');
  assert.match(await setup.innerText(),/Морокочас/);
  assert.equal(await setup.locator('[data-player]:checked').count(),0);
  assert.equal(await page.locator('.enemy-desk [data-enemy]').count(),0);
  await setup.locator('[data-op=close]').click();
  assert.equal(await map.locator('[data-pin=cursed-house]').getAttribute('aria-pressed'),'true');
  const chart=map.locator('.gmap-stage'),chartImage=chart.locator('img').first();
  const returnImage=await chartImage.getAttribute('src');
  await map.locator('[data-zoom-in]').click();
  const returnZoom=await map.locator('[data-zoom-value]').innerText();
  await map.locator('[data-map-section=plans]').click();
  const housePlans=await page.evaluate(() => ZargotaMapPreparation.read('document:morelesye-lighthouse-v1')
    .map.document.map.pins.find(pin=>pin.id==='cursed-house').plans);
  assert.deepEqual(new Set(housePlans.flatMap(f=>f.spots.map(s=>s.action))),
    new Set(['search','inspect','unlock','read','listen','passage','hazard']));
  const recipient=page.locator('[data-gm-key]').filter({hasText:/Естерос|Эстерос/}).first();
  for(const id of ['ground','upper']){
    const floor=housePlans.find(plan=>plan.id===id);
    assert.ok(floor.spots?.length>=4,'Searchable rooms on '+id);
    await map.locator('[data-floor-id="'+id+'"]').click();
    await page.waitForFunction(id=>{const img=document.querySelector('.gmap-stage>img');return img.complete&&img.naturalWidth>800&&img.src.includes('grub-'+id+'-floor.webp');},id);
    assert.equal(await chart.locator('[data-pin]').count(),0);
    assert.equal(await chart.locator('[data-floor-spot]').count(),floor.spots.length);
    assert.equal(await map.locator('[data-floor-index]').count(),floor.spots.length);
    assert.equal(await chart.locator('[data-floor-token="morelesye-echo-ring"]').count(),0);
    if(id==='ground'){
      await previewFloorToken(page,chart,'items','morelesye-chiming-clock');
      await previewFloorToken(page,chart,'items','morelesye-first-chest-key');
      await previewFloorToken(page,chart,'documents','document:morelesye-workbench-slip');
    }else{
      await previewFloorToken(page,chart,'items','morelesye-privy-key');
      const coffer=chart.locator('[data-token-spot="painting-safe"] [data-floor-token][data-kind=items]');
      assert.equal(await coffer.locator('small').innerText(),'5');
      await coffer.click();
      assert.equal(await page.locator('#gmt-reader').count(),0);
      const loot=map.locator('[data-floor-detail="painting-safe"] .gmap-resources-items');
      assert.equal(await loot.locator('[data-map-resource]').count(),5);
      await capture('31-grub-loot-tokens.png');
      await loot.locator('[data-map-resource="morelesye-gold-teeth"]').click();
      const reader=page.locator('#gmt-reader');
      assert.equal(await reader.getAttribute('aria-label'),await page.evaluate(()=>
        ZargotaGmStatusLibrary.label(ZargotaGmStatusLibrary.lookup('items','morelesye-gold-teeth'))));
      await reader.locator('[data-reader-close]').first().click();
    }
    await map.locator('[data-floor-id="'+id+'"]').click();
    await map.locator('[data-floor-markers]').click();
    assert.equal(await chart.locator('[data-floor-spot]').count(),0);
    assert.equal(await chart.locator('[data-floor-token]:visible').count(),0);
    await map.locator('[data-floor-markers]').click();
    assert.ok(await map.locator('[data-map-edit]').isHidden());
    await map.locator('[data-floor-grid]').click();
    assert.deepEqual(await chart.evaluate(el=>getComputedStyle(el,'::after').backgroundSize.split(', ')),['2.5% 2.5%','2.5% 2.5%']);
    await map.locator('[data-floor-grid]').click();
    await capture('18-grub-'+id+'-floor.png');
    for(const spot of floor.spots){
      const marker=chart.locator('[data-floor-spot="'+spot.id+'"]');
      assert.equal(await marker.getAttribute('aria-label'),spot.nameUk);
      assert.equal(await marker.getAttribute('data-floor-action'),spot.action);
      assert.ok(await marker.getAttribute('aria-description'));
      await marker.click();
      const detail=map.locator('[data-floor-detail="'+spot.id+'"]');
      assert.equal(await detail.locator('h3').innerText(),spot.nameUk);
      assert.equal(await detail.locator('.gmap-description').innerText(),spot.descriptionUk);
      for(const ref of [...(spot.items||[]),...(spot.documents||[])]){
        const resource=detail.locator('[data-map-resource="'+ref.key+'"]');
        assert.ok(await resource.isVisible(),ref.key);
        if(ref.options?.qty>1)assert.ok((await resource.innerText()).includes('× '+ref.options.qty));
        await resource.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      }
      for(const {key} of spot.documents||[]){
        await detail.locator('[data-map-resource="'+key+'"]').click();
        const reader=page.locator('#gmt-reader');
        await reader.waitFor();
        const document=await page.evaluate(key=>ZargotaGmStatusLibrary.lookup('documents',key).document,key);
        assert.ok((await reader.textContent()).includes(document.textUk.slice(0,16)),key);
        await reader.locator('[data-reader-close]').first().click();
      }
      if(spot.items?.some(row=>row.key==='morelesye-grub-watch')){
        await detail.locator('[data-map-resource="morelesye-grub-watch"]').click();
        const reader=page.locator('#gmt-reader');
        await reader.waitFor();
        assert.match(await reader.innerText(),/ініціали/);
        await reader.locator('[data-reader-close]').first().click();
        await page.evaluate(()=>ZargotaI18n.setLocale('ru'));
        assert.equal(await detail.locator('h3').innerText(),spot.name);
        assert.equal(await detail.locator('.gmap-description').innerText(),spot.description);
        await capture('19-grub-wall-safe.png');
        await page.evaluate(()=>ZargotaI18n.setLocale('uk'));
        await detail.locator('[data-map-resource="morelesye-grub-watch"]').dragTo(recipient);
        await page.waitForFunction(()=>characters.find(c=>c.campaignKey==='esteros')?.inventoryItems?.some(i=>i.definitionId==='morelesye-grub-watch' && i.qty===1 && i.descriptionUk));
      }
      await map.locator('[data-floor-index-back]').click();
    }
    await map.locator('[data-floor-index="'+floor.spots[0].id+'"]').press('Enter');
    assert.ok(await map.locator('[data-floor-detail="'+floor.spots[0].id+'"]').isVisible());
    await map.locator('[data-floor-index-back]').click();
  }
  await map.locator('[data-floor-grid]').click();
  assert.match(await chart.getAttribute('class'),/with-floor-grid/);
  await map.locator('[data-zoom-in]').click();
  assert.equal(await map.locator('[data-zoom-value]').innerText(),'125%');
  await page.keyboard.press('Escape');
  assert.equal(await chartImage.getAttribute('src'),returnImage);
  assert.equal(await map.locator('[data-zoom-value]').innerText(),returnZoom);
  assert.equal(await map.locator('[data-pin=cursed-house]').getAttribute('aria-pressed'),'true');
  await map.locator('[data-zoom-value]').click();
  assert.equal(await map.locator('[data-map-catalog]').count(),0);
  assert.equal(await map.locator('.gmap-gm-hint').count(),0);
  const entrance=await page.evaluate(()=>ZargotaMapPreparation.read('document:morelesye-lighthouse-v1')
    .map.document.map.pins.find(pin=>pin.id==='cursed-house'));
  assert.equal(entrance.items.length,0,'House loot is at the actual indoor spots');
  assert.equal(entrance.documents.length,0,'Hidden evidence cannot be handed out at the front door');
  for(const key of ['document:morelesye-workbench-slip','document:morelesye-herb-regimen','document:morelesye-pendulum-scrap']){
    assert.ok(entrance.plans.some(f=>f.spots.some(s=>s.documents?.some(d=>d.key===key))),key);
  }
  await page.evaluate(() => ZargotaI18n.setLocale('ru'));
  await map.locator('.gmap-side').evaluate(side=>side.scrollTop=0);
  await capture('16-morelesye-house-items-ru.png');
  await map.locator('[data-pin=lighthouse]').click();
  await map.locator('.gmap-side h3').filter({hasText: 'Маяк'}).waitFor();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.gmap-window img')).every(img => img.complete && img.naturalWidth));
  await page.waitForFunction(() => !document.querySelector('.gmap-window.is-opening'));
  await capture('02-local-morelesye.png');

  await page.evaluate(() => ZargotaI18n.setLocale('uk'));
  await map.locator('[data-map-back-atlas]').click();
  assert.equal(await viewer.getAttribute('lang'),'uk');
  assert.equal(page.url(),startUrl);
  await marker(morelesye).waitFor();
  assert.match(await marker(morelesye).getAttribute('aria-label'),/Морелісся/);
  assert.equal(await viewBox(), previousView, 'Zoom and camera survive the local-map visit');

  await viewer.locator('#mobile-list').click();
  await row(ebg).click();
  await map.locator('[data-pin=tavern]').waitFor();
  assert.match(await map.locator('.gmap-stage > img').getAttribute('src'), /ebatyetogdensk-painted-v1\.webp/);
  assert.match(await map.locator('.gmap-side').innerText(), /Плувій/);
  // Visit the village through its atlas marker and resolve its existing catalog references.
  const village=await page.evaluate(()=>ZargotaGmStatusLibrary.preparedMap('document:ebg-map-v1').document.map);
  assert.equal(village.pins.length,8);
  for(const pin of village.pins){
    const button=map.locator('[data-pin="'+pin.id+'"]');
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    const description=map.locator('.gmap-description');
    assert.equal(await description.innerText(),pin.descriptionUk);
    assert.ok(await description.evaluate(el=>el.clientHeight>=el.scrollHeight-1),pin.id);
    assert.ok(pin.description&&pin.descriptionUk);
    for(const sense of ['sound','scent','sight']){
      assert.ok(pin.cues[sense]&&pin.cues[sense+'Uk']);
      assert.equal(await map.locator('[data-sense="'+sense+'"] span').innerText(),pin.cues[sense+'Uk']);
    }
    const thumb=map.locator('[data-map-art] img');
    await thumb.evaluate(img=>img.decode());
    if(pin.id!=='tavern'){
      const expected='images/maps/ebg-'+pin.id+'-scene.webp';
      assert.equal(pin.image,expected);
      assert.equal(await thumb.getAttribute('src'),expected+'?v=2');
      await thumb.click();
      const enlarged=map.locator('.gmap-art-dialog[open] img');
      await enlarged.evaluate(img=>img.decode());
      assert.equal(await enlarged.getAttribute('src'),expected+'?v=2');
      await page.keyboard.press('Escape');
    }
    const missing=await page.evaluate(pin=>['people','items','documents'].flatMap(group=>(pin[group]||[])
      .map(row=>row.key||row).filter(key=>!ZargotaGmStatusLibrary.lookup(group,key))),pin);
    assert.deepEqual(missing,[],pin.id);
    if(pin.id==='grain')await capture('13-ebg-granary.png');
  }
  await map.locator('[data-pin=tavern]').click();
  await capture('14-ebg-tavern.png');
  await map.locator('[data-map-back-atlas]').click();
  assert.equal(await row(ebg).getAttribute('aria-current'), 'true');
  await marker(ebg).press('Enter');
  await page.keyboard.press('Escape');
  await marker(ebg).waitFor();
  await map.locator('[data-map-close]').click();
  await viewer.waitFor({state:'detached'});
  await page.locator('.gms-launcher').click();
  await page.locator('[data-gms-kind=maps]').click();
  await page.evaluate(() => ZargotaI18n.setLocale('ru'));

  await page.locator('[data-gms-drag="document:ebg-map-v1"]').click();
  await page.locator('[data-map-open]').click();
  await map.waitFor();
  await map.locator('[data-map-section=people]').click();
  const side=await map.locator('.gmap-place-caption').elementHandle();
  await page.locator('.gms-atlas-shortcut').click();
  await marker(ebg).waitFor();
  assert.equal(await side.evaluate(el=>el.isConnected&&el.checkVisibility()),true);
  assert.match(await map.locator('.gmap-side').innerText(),/Плув/);
  await marker(ebg).press('Enter');
  assert.equal(await side.evaluate(el=>el.isConnected&&el.checkVisibility()),true);
  assert.ok(await map.locator('[data-pin=tavern]').isVisible());
  await map.locator('[data-map-close]').click();
  assert.equal(await viewer.count(), 0);

  // Exiting the table must tear down a previously authorized view.
  await page.locator('.gms-atlas-shortcut').click();
  await viewer.locator('#fit').waitFor();
  await page.evaluate(() => showPage('home'));
  await viewer.waitFor({state: 'detached'});
  await page.evaluate(() => ZargotaGmIslandAtlas.open());
  assert.equal(await viewer.count(), 0);
  await page.evaluate(() => showPage('gm-table'));
  console.log('Verified global atlas, both prepared maps, locale, camera, ordinary entry and table exit.');
};
