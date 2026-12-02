const assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
const setup=s=>{s.skipOpening=true;if(s.meadow)s.meadow.openingPending=false;delete s.arrivals;};
(async()=>{
  {
    const h=harness(true,'knight','ru',setup,false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:['horse','double-strike','inspire','sweep'],wizard:[]}});
    const mount=h.token('knight').querySelector('.zg-toy-mount');
    assert(mount);assert.equal(mount.querySelector('img'),null,'no external horse illustration');
    assert(h.token('knight').querySelector('.zg-toy-figure').querySelector('img').src.endsWith('/knight-mounted.png'));
    assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/knight-mounted.png'));
    assert.equal(mount.querySelectorAll('.zg-toy-heart').length,2);
    assert.equal(h.action('strike').querySelector('.zg-toy-cost-ap').textContent,'2/2');
    assert(h.action('inspire'));assert(h.action('sweep'));assert.equal(h.action('dash'),undefined);
    h.stop();await settle();
  }
  {
    const h=harness(true,'knight','ru',s=>{setup(s);s.combatHope=6;const k=s.entities.find(e=>e.id==='knight');s.entities.push({id:'a',kind:'archer',team:'knight',x:k.x+4,y:k.y,hp:2,maxHp:2,damage:1,status:'active',movesLeft:1,actionsLeft:1});},false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:['inspire'],wizard:[]}});
    h.action('inspire').click();await settle();assert(h.token('knight').querySelector('.zg-toy-inspire-banner'));
    assert(h.token('a').querySelector('.zg-toy-inspire-banner'));h.token('a').click();
    assert.equal(h.byClass('zg-toy-stage-unit-stats').querySelector('.zg-toy-stat-damage').querySelector('.zg-toy-stat-value').textContent,'2');
    h.stop();await settle();
  }
  {
    const h=harness(true,'wizard','ru',s=>{setup(s);s.houses.push({id:'barrier',kind:'barricade',team:'neutral',x:67,y:50,hp:2,maxHp:3,status:'active',bodyRadius:4});},false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:[],wizard:['burn']}});
    assert(h.token('barrier').classList.contains('is-barricade'));
    assert(h.token('barrier').querySelector('img').src.endsWith('/barricade.png'));
    h.action('burn').click();h.token('barrier').click();await settle();assert.equal(h.token('barrier').dataset.status,'ruined');
    assert.equal(h.token('barrier').dataset.burned,'true');assert(h.sounds.includes('house-break'));
    h.stop();await settle();
  }
  {
    const h=harness(true,'wizard','ru',s=>{setup(s);Object.assign(s.entities.find(e=>e.id==='wizard'),{x:64,y:50});Object.assign(s.entities.find(e=>e.id==='knight'),{x:48,y:50});},false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:['horse'],wizard:['doublecast']}});
    h.action('cast').click();h.token('knight').click();await settle();
    assert(h.token('knight').querySelector('.zg-toy-mount'));assert.equal(h.state.entities.find(e=>e.id==='knight').hp,5);
    h.action('cast').click();h.token('knight').click();await settle();
    assert.equal(h.token('knight').querySelector('.zg-toy-mount'),null,'dead mount disappears without killing the knight');
    assert(h.token('knight').querySelector('.zg-toy-figure').querySelector('img').src.endsWith('/toy-stage-v2/knight.png'));
    h.token('knight').click();assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/toy-stage-v2/knight.png'));
    assert.equal(h.state.entities.find(e=>e.id==='knight').hp,5);assert(h.sounds.includes('heart-split'));
    h.stop();await settle();
  }
  {
    const h=harness(false,'wizard','ru',s=>{setup(s);Object.assign(s.entities.find(e=>e.id==='wizard'),{x:64,y:50});const k=s.entities.find(e=>e.id==='knight');Object.assign(k,{x:48,y:50});k.mount.hp=1;},false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:['horse'],wizard:[]}});
    const source=()=>h.token('knight').querySelector('.zg-toy-figure').querySelector('img').src;
    const width=h.token('knight').offsetWidth;
    h.action('cast').click();h.token('knight').click();h.token('knight').click();
    for(let i=0;i<100&&!h.token('knight').querySelector('.zg-toy-mount')?.getAttribute('aria-label').includes('0/2');i++)await h.advance(20);
    assert(h.token('knight').querySelector('.zg-toy-mount')?.getAttribute('aria-label').includes('0/2'),'observe the zero-HP hit snapshot before dismount finishes');
    assert(source().endsWith('/knight-mounted.png'),'hit snapshot cannot swap the token prematurely');
    assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/knight-mounted.png'),'inspected portrait follows the same displayed snapshot');
    await h.advance(120);assert(source().endsWith('/knight-mounted.png'));
    await h.advance(750);assert(source().endsWith('/toy-stage-v2/knight.png'));
    assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/toy-stage-v2/knight.png'));
    assert.equal(h.token('knight').offsetWidth,width,'mount changes artwork, never token geometry');
    h.stop();await settle();assert.equal(h.frames.size,0);
  }
  const totals={saved:2,lost:3,stranded:0,souls:4,originalTotal:5};
  const carry={residentIds:['villager','mother','other','resident-4','resident-5'],survivorIds:['villager','mother'],residents:[{id:'villager',kind:'villager',hp:1,maxHp:1,status:'escaped'},{id:'mother',kind:'mother',hp:1,maxHp:1,status:'escaped'}],knightHp:2,knightMaxHp:5,wizardHp:5,wizardMaxHp:5,knightMount:{hp:2,maxHp:2,status:'active'},combatHope:3,escaped:2,remaining:0,lost:3,souls:4,originalTotal:5,minions:[]};
  for(const role of ['wizard','knight']){
    const calls=[],ids=['home-toy-finale-timed-saved'];
    const dialogue={project:{nodes:ids.map(id=>({id,text:"line",slides:[{text:"answer"}]}))},render(project,node,parent,options,done){calls.push(node.id);done();return ()=>{};}};
    const h=harness(true,role,'ru',null,false,'interception',false,false,dialogue,{stageId:'finale',finale:true,cinematicFinale:true,finaleTotals:totals,carry,upgrades:{knight:['horse'],wizard:[]}});
    await settle();assert.equal(h.byClass('zg-toy-mount'),null,'fifth scene knight is always on foot');
    assert(h.token('knight').querySelector('.zg-toy-figure').querySelector('img').src.endsWith('/toy-stage-v2/knight.png'));
    assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/toy-stage-v2/knight.png'));
    await h.advance(36000);assert.deepEqual(calls,[ids[0],ids[0]]);assert.equal(h.byClass('zg-toy-stage-outcome'),null,'no results screen');
    assert.equal(h.state.finaleComplete,true);assert.equal(h.state.combatHope,0,'last charge consumes final hope');
    await h.advance(36000);await settle();
    assert.deepEqual(JSON.parse(JSON.stringify(h.result.campaignTotals)),totals);assert.equal(h.result.carry,carry);
    assert.equal(h.listeners.size,0);assert.equal(h.frames.size,0);
  }
  {
    const h=harness(false,'wizard','ru',null,false,'interception',false,false,null,{stageId:'finale',finale:true,cinematicFinale:true,finaleTotals:totals,carry});
    await h.advance(1000);h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.listeners.size,0);assert.equal(h.result,null);
  }
  {
    const pending=JSON.parse(JSON.stringify(carry));pending.residents[1].status='retreated';pending.escaped=1;pending.remaining=1;
    const h=harness(true,'wizard','ru',null,false,'interception',false,false,null,{stageId:'finale',finale:true,cinematicFinale:true,finaleTotals:{...totals,saved:1,stranded:1},carry:pending});
    await h.advance(36000);assert.equal(h.state.campaignTotals.saved,2);assert.equal(h.state.campaignTotals.stranded,0);
    await h.advance(36000);await settle();
    assert.equal(h.result.campaignTotals.saved,2,'pending survivor is credited once after the exit');
  }
  {
    const h=harness(false,'wizard','ru',null,false,'interception',false,false,null,{stageId:'finale',finale:true,cinematicFinale:true,finaleTotals:totals,carry});
    assert(h.token('wizard').hidden,'wizard starts outside the scene');assert.equal(h.byClass('zg-toy-mount'),null);
    for(const cls of ['zg-toy-stage-unit-meta','zg-toy-stage-actions','zg-toy-stage-hint','zg-toy-stage-skills','zg-toy-turn-area']){const node=h.byClass(cls);assert.equal(node.style.visibility,'hidden','cinematic keeps combat controls inaccessible');assert.equal(node.getAttribute('aria-hidden'),'true');}
    assert(h.byClass('zg-toy-stage').classList.contains('is-cinematic-finale'),'full-field cinematic styling is present before movement');
    const beats=new Set();let echo=false,impactAt=null,musicAt=null;const walkers=new Set();
    for(let i=0;i<850&&!h.result;i++){await h.advance(100);beats.add(h.byClass('zg-toy-stage')?.dataset.finaleBeat);if(musicAt==null&&h.byClass('zg-toy-stage')?.dataset.finaleBeat==='dialogue')musicAt=(i+1)*100;for(const token of h.host.all().filter(e=>e.classList.contains('is-walking')))walkers.add(token.dataset.kind);echo ||= !!h.byClass('zg-toy-charge-echo');if(impactAt==null&&h.byClass('zg-toy-finale-black'))impactAt=(i+1)*100;}
    for(const beat of ['retreat','surround','wizard-arrival','dialogue','charge'])assert(beats.has(beat),'missing cinematic beat '+beat);
    for(const kind of ['knight','wizard','minion','villager'])assert(walkers.has(kind),'finale must use footsteps and walking motion for '+kind);assert(h.sounds.includes('step')&&h.byClass('zg-toy-stage-footprint')===null,'footsteps are played and cleaned up');assert(echo,'final charge leaves separate fading token echoes');assert(musicAt>6000,'quiet prelude precedes the musical clock');assert(impactAt-musicAt>=28900&&impactAt-musicAt<=29200,'impact and blackout must coincide with the 29 second music cue: '+impactAt);assert(h.result);assert.equal(h.byClass('zg-toy-charge-echo'),null);
    h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
  }
  {
    let ready=false;
    const audio={finale(){},scenePlayback:()=>ready?'playing':'blocked',unlock(){ready=true;},play(){},setFire(){}};
    const h=harness(false,'wizard','ru',null,false,'interception',false,false,null,{audio,stageId:'finale',finale:true,cinematicFinale:true,finaleTotals:totals,carry});
    await h.advance(6000);assert.equal(h.byClass('zg-toy-finale-start'),null,'quiet prelude does not wait for music');await h.advance(36000);assert(h.byClass('zg-toy-finale-start'));assert(!h.host.all().some(e=>e.classList.contains('is-walking')),'surrounding finishes before the musical scene starts');assert.equal(h.result,null);
    h.byClass('zg-toy-finale-start').querySelector('button').click();await h.advance(1000);
    assert.equal(h.byClass('zg-toy-finale-start'),null);assert.equal(h.byClass('zg-toy-stage').dataset.finaleBeat,'dialogue');h.stop();await settle();assert.equal(h.timers.size,0);
  }
  console.log('toy upgrade UI: mount, inspiration, barricade, both-role cinematic receipts and cancellation passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
