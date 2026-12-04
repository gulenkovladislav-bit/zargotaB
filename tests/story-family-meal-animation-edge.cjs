const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), output = path.join(root, 'output/esteros-ladle-liquid');
fs.mkdirSync(output, {recursive:true});
const fixture = path.join(output, 'meal-ui-fixture.html');
fs.writeFileSync(fixture, '<!doctype html><meta charset="utf-8"><base href="file://' + root + '/"><link rel="stylesheet" href="story-cursor.css"><link rel="stylesheet" href="story-family-meal.css"><body style="margin:0;background:#131511"><button id="prior">Table</button><main id="parent" class="zg-story-player zg-has-cursor"></main><script src="story-family-meal-state.js"></script><script src="story-family-meal.js"></script>');
const episode = JSON.parse(fs.readFileSync(path.join(root,'output/esteros-evening-finale/readback.exchange.json'))).episode;
const ids = ['esteros-food-roots','esteros-food-eggs','esteros-food-mussel','esteros-food-worms','esteros-martyuk-berries'];
const ingredients = ids.map(id => ({...episode.storyItems.find(item=>item.itemId===id),qty:1}));
const initialStock = Object.fromEntries(ids.map((id,index)=>[id,[1,2,1,1,3][index]]));
const allocation = {mother:3,father:2,self:1};
const toppings = {mother:{'esteros-food-roots':1},father:{'esteros-food-eggs':2},self:{'esteros-food-mussel':1,'esteros-food-worms':1,'esteros-martyuk-berries':3}};
(async()=>{
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const report={mode:'Isolated Edge fixture, actual pointer and keyboard inputs',checks:[]};let page;
  try{
    page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];
    page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(15000);
    await page.route(/https?:\/\/(?:127\.0\.0\.1|localhost):17349\//,route=>route.abort());
    await page.addInitScript(()=>{
      window.audioProbe={contexts:0,starts:0,closes:0};const Original=window.AudioContext||window.webkitAudioContext;if(!Original)return;
      const Tracked=new Proxy(Original,{construct(Target,args){
        const context=new Target(...args);audioProbe.contexts++;
        for(const method of ['createBufferSource','createOscillator']){const create=context[method].bind(context);context[method]=(...parameters)=>{const node=create(...parameters),start=node.start.bind(node);node.start=(...parameters)=>{audioProbe.starts++;return start(...parameters);};return node;};}
        const close=context.close.bind(context);context.close=(...parameters)=>{audioProbe.closes++;return close(...parameters);};return context;
      }});window.AudioContext=Tracked;if(window.webkitAudioContext)window.webkitAudioContext=Tracked;
    });
    await page.goto('file://'+fixture);
    await page.evaluate(items=>{window.items=items;window.results=[];document.querySelector('#prior').focus();window.openMeal=(lang='ru',sound=false,extra={})=>{window.stopMeal=ZargotaFamilyMeal.open({parent:document.querySelector('#parent'),lang,sound,ingredients:items,...extra},result=>results.push(result));};openMeal();},ingredients);
    const dialog=page.locator('.zg-family-meal'),bowl=person=>page.locator('[data-meal-add="'+person+'"]');
    const ingredient=id=>page.locator('[data-meal-ingredient="'+id+'"]');
    const count=async person=>Number(await bowl(person).getAttribute('data-share-count'));
    const stock=()=>page.locator('[data-meal-ingredient]').evaluateAll(elements=>Object.fromEntries(elements.map(element=>[element.dataset.mealIngredient,Number(element.dataset.stock)])));
    const audio=()=>page.evaluate(()=>({...audioProbe}));
    async function idle(){await page.waitForFunction(()=>document.querySelector('.zg-family-meal')?.getAttribute('aria-busy')==='false');}
    async function add(person){await bowl(person).click();await idle();}
    async function ladle(){await page.locator('.zg-family-meal-scoop').click();await idle();assert.equal(await page.locator('.zg-family-meal-scoop').getAttribute('aria-pressed'),'true');}
    async function place(id,person,qty=1){await ingredient(id).click();for(let i=0;i<qty;i++)await add(person);}
    async function noFractions(){assert(!/\d+\s*\/\s*6/.test(await dialog.innerText()),'Visible fractions replaced by hunger labels');assert.equal(await dialog.locator('.zg-family-meal-fraction').count(),0);}
    const opacity=()=>page.locator('.zg-family-meal-pot-liquid').evaluate(element=>Number(getComputedStyle(element).opacity));
    const level=person=>bowl(person).evaluate(element=>Number(element.style.getPropertyValue('--meal-fill')));
    const ladleLiquid=()=>page.locator('.zg-family-meal-moving-ladle .zg-family-meal-ladle-liquid');
    const liquidAppearance=()=>ladleLiquid().evaluate(element=>{
      const style=getComputedStyle(element),matrix=new DOMMatrixReadOnly(style.transform);
      return {opacity:Number(style.opacity),areaScale:Math.abs(matrix.a*matrix.d),visible:!!element.getClientRects().length};
    });
    async function probeLadle(){await page.evaluate(()=>{
      window.ladleSamples=[];const probeId=window.ladleProbeId=(window.ladleProbeId||0)+1;window.ladleProbeActive=probeId;
      function frame(){
        if(window.ladleProbeActive!==probeId)return;
        const ladle=document.querySelector('.zg-family-meal-moving-ladle'),liquid=ladle?.querySelector('.zg-family-meal-ladle-liquid');
        if(liquid){const style=getComputedStyle(liquid),matrix=new DOMMatrixReadOnly(style.transform);ladleSamples.push({phase:ladle.dataset.phase,opacity:Number(style.opacity),areaScale:Math.abs(matrix.a*matrix.d),visible:!ladle.hidden});}
        requestAnimationFrame(frame);
      }requestAnimationFrame(frame);
    });}
    async function stopProbe(){return page.evaluate(()=>{window.ladleProbeActive=0;return ladleSamples;});}
    function range(samples){const visible=samples.filter(sample=>sample.visible).map(sample=>sample.opacity*sample.areaScale);return {min:Math.min(...visible),max:Math.max(...visible),samples:visible.length};}

    assert.deepEqual(await stock(),initialStock,'Finite egg pair and berry branch');
    assert.equal(await page.locator('.zg-family-meal-bowl .zg-family-meal-morsel').count(),0,'No automatic pieces in every bowl');await noFractions();
    assert.notEqual(await bowl('mother').evaluate(element=>getComputedStyle(element).cursor),'none');
    const initialOpacity=await opacity(),initialLevel=await level('mother');await probeLadle();await ladle();
    const pickupSamples=await stopProbe(),pickupRange=range(pickupSamples.filter(sample=>sample.phase==='scooping'));
    const heldAppearance=await liquidAppearance();assert(heldAppearance.visible&&heldAppearance.opacity*heldAppearance.areaScale>.6,'Selected ladle carries a visible full surface');
    assert(pickupRange.samples>2&&pickupRange.min<.35&&pickupRange.max>.65,'Pickup visibly fills the ladle, not just moves an empty sprite');
    assert.equal(await count('mother'),0,'Pickup does not assign food');
    const stage=await page.locator('.zg-family-meal-serving').boundingBox();
    await page.mouse.move(stage.x+stage.width*.42,stage.y+stage.height*.26);
    const firstLadle=await page.locator('.zg-family-meal-moving-ladle').boundingBox();
    await page.mouse.move(stage.x+stage.width*.62,stage.y+stage.height*.38,{steps:8});
    const nextLadle=await page.locator('.zg-family-meal-moving-ladle').boundingBox();
    assert(firstLadle&&nextLadle&&Math.abs(nextLadle.x-firstLadle.x)>30,'Ladle follows after click release, no held button');
    await page.screenshot({path:path.join(output,'ladle-filled.png')});
    assert.notEqual(await bowl('mother').evaluate(element=>getComputedStyle(element).cursor),'none','Native cursor stays visible with selected ladle');
    assert.notEqual(await page.locator('.zg-family-meal-back').evaluate(element=>getComputedStyle(element).cursor),'none','Footer retains cursor');
    await bowl('mother').hover();await page.waitForTimeout(150);
    assert.equal(await count('mother'),0,'Hover cannot spend broth');assert.deepEqual(await stock(),initialStock);assert.deepEqual(await audio(),{contexts:0,starts:0,closes:0});
    // Observe the short stream before triggering input; round-trip latency can
    // otherwise miss it after the pour has already finished.
    await probeLadle();
    const pouringShot=page.waitForFunction(()=>{const stream=document.querySelector('.zg-family-meal-stream');return stream&&!stream.hidden;}).then(async()=>{await page.waitForTimeout(180);return page.screenshot({path:path.join(output,'soup-pour.png')});});
    await bowl('mother').click();assert.equal(await dialog.getAttribute('aria-busy'),'true');assert(await page.locator('.zg-family-meal-confirm').isDisabled());
    await bowl('mother').evaluate(element=>element.dispatchEvent(new MouseEvent('click',{bubbles:true})));
    await pouringShot;await idle();
    const pourSamples=await stopProbe(),drainRange=range(pourSamples.filter(sample=>sample.phase==='pouring'));
    report.ladleLiquid={pickupRange,drainRange,phases:[...new Set(pourSamples.map(sample=>sample.phase))]};
    assert(drainRange.samples>2&&drainRange.max>.6&&drainRange.min<.3,'Ladle liquid visibly drains while stream flows: '+JSON.stringify(drainRange));
    const refillRange=range(pourSamples.filter(sample=>sample.phase==='scooping'));
    assert(refillRange.samples>2&&refillRange.min<.35&&refillRange.max>.65,'Held ladle visibly refills after serving');
    const refilledAppearance=await liquidAppearance();assert(refilledAppearance.opacity*refilledAppearance.areaScale>.6,'Next portion is visibly present in the held ladle');
    assert.equal(await count('mother'),1,'Duplicate input locked');assert.equal(await page.locator('.zg-family-meal-scoop').getAttribute('aria-pressed'),'true','Ladle selection persists');
    assert(await level('mother')>initialLevel,'Bowl surface rises');assert(await opacity()<initialOpacity,'Pot surface fades');
    assert(await bowl('mother').locator('.zg-family-meal-soup').isVisible());assert(await bowl('father').locator('.zg-family-meal-soup').isHidden());
    await add('father');assert.equal(await count('father'),1);assert.equal((await audio()).starts,0,'Muted input starts no sound');
    report.ladleLiquid={pickupRange,drainRange,refillRange,heldAppearance,refilledAppearance};
    report.checks.push('Visible pickup/fill, draining during stream, empty return/refill, click-follow, duplicate lock, levels, muted sound');

    await ingredient('esteros-food-eggs').click();await bowl('mother').hover();await page.waitForTimeout(150);assert.equal((await stock())['esteros-food-eggs'],2,'Hover cannot place selected piece');
    await bowl('mother').click();await bowl('mother').evaluate(element=>element.dispatchEvent(new MouseEvent('click',{bubbles:true})));await idle();
    assert.equal((await stock())['esteros-food-eggs'],1,'Duplicate plop locked');assert.equal(await bowl('mother').locator('[data-ingredient-id="esteros-food-eggs"]').count(),1);
    await page.locator('[data-meal-remove=mother]').click();assert.equal(await count('mother'),0);assert.equal((await stock())['esteros-food-eggs'],2,'Last broth returns all pieces');assert.equal(await bowl('mother').locator('.zg-family-meal-morsel').count(),0);
    await place('esteros-martyuk-berries','father',2);assert.equal((await stock())['esteros-martyuk-berries'],1);
    await page.locator('[data-meal-remove-topping=father]').click();assert.equal((await stock())['esteros-martyuk-berries'],2,'Last topping returns to stock');
    await page.locator('.zg-family-meal-reset').click();assert.deepEqual(await stock(),initialStock);for(const person of ['mother','father','self'])assert.equal(await count(person),0);
    assert.equal(await page.locator('.zg-family-meal-bowl .zg-family-meal-morsel').count(),0);report.checks.push('Finite pieces, piece hover lock, return topping/broth, reset stock');
    const handle=await page.locator('.zg-family-meal-scoop').boundingBox();
    await page.mouse.move(handle.x+handle.width*.5,handle.y+handle.height*.5);await page.mouse.down();await page.mouse.move(stage.x+stage.width*.63,stage.y+stage.height*.14,{steps:8});await page.mouse.up();await idle();
    const draggedAppearance=await liquidAppearance();assert(draggedAppearance.visible&&draggedAppearance.opacity*draggedAppearance.areaScale>.6,'Legacy drag released over table still carries actual broth');assert.equal(await count('mother'),0,'Drag over table cannot assign food');
    await page.locator('.zg-family-meal-scoop').click();await idle();assert.equal(await page.locator('.zg-family-meal-scoop').getAttribute('aria-pressed'),'false','Put back unused dragged ladle');await add('mother');assert.equal(await count('mother'),1,'Direct bowl input first scoops, then delivers exactly once');await page.locator('.zg-family-meal-reset').click();report.checks.push('Drag over table fills ladle; direct bowl action scoops before serving');
    await ladle();await bowl('mother').click();await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.deepEqual(await page.evaluate(()=>results),[{status:'cancelled'}]);
    await page.waitForTimeout(1200);assert.equal(await dialog.count(),0);assert(await page.locator('#prior').evaluate(element=>element===document.activeElement));report.checks.push('Cancel during animation, no commitment or late UI, restored focus');
    await page.evaluate(()=>openMeal());await page.locator('.zg-family-meal-scoop').click();assert.equal(await dialog.getAttribute('aria-busy'),'true','Pickup locks simultaneous actions');await page.keyboard.press('Escape');
    assert.equal(await dialog.count(),0);await page.waitForTimeout(1200);assert.equal(await dialog.count(),0);assert.equal(await page.evaluate(()=>results.at(-1).status),'cancelled');assert(await page.locator('#prior').evaluate(element=>element===document.activeElement));report.checks.push('Cancel during pickup has no late UI or food receipt');

    await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>openMeal());await ladle();
    for(const [person,amount]of Object.entries(allocation))for(let i=0;i<amount;i++)await add(person);
    assert.equal(await page.locator('.zg-family-meal-scoop').getAttribute('aria-pressed'),'false','Final pour releases the empty ladle');
    assert(await page.locator('.zg-family-meal-moving-ladle').isHidden(),'No orphan floating ladle after the final pour');
    assert.notEqual(await bowl('mother').evaluate(element=>getComputedStyle(element).cursor),'none','Final pour retains native cursor');
    assert.equal(await dialog.getAttribute('aria-busy'),'false');assert(await page.locator('.zg-family-meal-confirm').isEnabled());assert.equal(await opacity(),0,'No liquid when pot emptied');
    for(const [person,pieces]of Object.entries(toppings))for(const [id,qty]of Object.entries(pieces)){assert(await ingredient(id).isEnabled(),'Extras usable after all broth');await place(id,person,qty);}
    assert.deepEqual(await stock(),Object.fromEntries(ids.map(id=>[id,0])));
    for(const [person,value]of Object.entries({mother:3,father:3,self:2})){assert.equal(Number(await bowl(person).getAttribute('data-hunger-level')),value);assert((await page.locator('[data-person="'+person+'"] .zg-family-meal-hunger').innerText()).trim());}
    await noFractions();await page.screenshot({path:path.join(output,'soup-desktop.png')});
    assert(await page.locator('.zg-family-meal-pottery').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)),'Pottery textures loaded');
    const textures=await page.locator('.zg-family-meal-broth-texture').evaluateAll(async elements=>{
      const urls=[...new Set(elements.flatMap(element=>[...getComputedStyle(element).backgroundImage.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(match=>match[1])))];
      return Promise.all(urls.map(src=>new Promise(resolve=>{const image=new Image();image.onload=()=>resolve({src,loaded:image.naturalWidth>0});image.onerror=()=>resolve({src,loaded:false});image.src=src;})));
    });assert(textures.length&&textures.every(texture=>texture.loaded),'Generated broth texture loads');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const rhythms=await page.locator('.zg-family-meal-bowl .zg-family-meal-morsel').evaluateAll(elements=>Object.fromEntries(elements.map(element=>{const style=getComputedStyle(element);return[element.dataset.ingredientId,[style.animationName,style.animationDuration,style.animationTimingFunction].join('|')];})));
    assert.equal(Object.keys(rhythms).length,5);assert.equal(new Set(Object.values(rhythms)).size,5,'Ingredient types float at distinct rhythms');
    await page.locator('.zg-family-meal-confirm').click();const confirmed=await page.evaluate(()=>results.at(-1));assert.deepEqual(confirmed,{status:'confirmed',allocation,shares:6,toppings});
    report.confirmed=confirmed;report.textures=textures;report.rhythms=rhythms;report.checks.push('Reduced motion, extras after broth, hunger, textures, rhythms, confirmed payload');

    for(const lang of ['ru','uk']){
      await page.setViewportSize({width:320,height:700});await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(lang=>openMeal(lang),lang);
      await ladle();await add('mother');await add('father');await place('esteros-food-eggs','mother');await page.screenshot({path:path.join(output,'soup-mobile-'+lang+'.png')});
      assert(await dialog.evaluate(element=>element.scrollWidth<=element.clientWidth),'No horizontal dialog overflow 320/'+lang);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No document overflow 320/'+lang);await noFractions();
      await page.locator('.zg-family-meal-reset').click();assert.deepEqual(await stock(),initialStock);await ladle();await bowl('mother').focus();await page.keyboard.press('Enter');await idle();assert.equal(await count('mother'),1,'Keyboard bowl '+lang);
      const before=await page.evaluate(()=>results.length);await page.evaluate(()=>{stopMeal();stopMeal();});assert.equal(await page.evaluate(()=>results.length),before,'Silent idempotent cleanup');
    }report.checks.push('320px RU/UK, keyboard, reset, idempotent cleanup');
    await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>openMeal('ru',true));
    const before=await audio();await bowl('mother').hover();await page.waitForTimeout(150);assert.deepEqual(await audio(),before,'Open/render/hover silent');
    await ladle();await add('mother');const sounded=await audio();assert(sounded.starts>before.starts,'Enabled pour sound');await bowl('father').hover();await page.waitForTimeout(150);assert.equal((await audio()).starts,sounded.starts,'No hover sound replay');
    await place('esteros-food-eggs','mother');assert((await audio()).starts>sounded.starts,'Actual piece sound');await page.evaluate(()=>stopMeal());const closed=await audio();assert.equal(closed.closes,closed.contexts,'All contexts closed');report.audio=closed;report.checks.push('Input-only enabled sound and complete audio cleanup');
    await page.evaluate(()=>openMeal('uk',false,{ingredients:[]}));assert(await page.locator('.zg-family-meal-serving').isHidden());assert(await page.locator('.zg-family-meal-confirm').isHidden());assert(await page.locator('.zg-family-meal-back').evaluate(element=>element===document.activeElement));await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);report.runtimeErrors=errors;
    fs.writeFileSync(path.join(output,'meal-animation-edge-results.json'),JSON.stringify(report,null,2));
    console.log('PASS soup UI: click-follow cursor, finite toppings, locks/returns/reset, hunger, textures/levels, audio cleanup, normal/reduced motion and320px RU/UK.');
  }catch(error){report.failure=error.stack;if(page){try{await page.screenshot({path:path.join(output,'meal-animation-edge-failure.png')});}catch{}}fs.writeFileSync(path.join(output,'meal-animation-edge-failure.json'),JSON.stringify(report,null,2));throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
