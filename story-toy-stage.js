(function (w) {
  'use strict';
  let aimSerial = 0;
  let ruptureSmokeTextures = null, authoredSmokeAtlas = null, tintedSmokeAtlas = null, authoredSoulAtlas = null;
  const ART = 'assets/stories/esteros/toy-stage-v1/';
  const CATAPULT_ART = 'assets/stories/esteros/toy-effects-v1/catapult-fireball.png';
  const FIGURES = {
    knight: [704, 329, 102, 102], wizard: [1175, 244, 107, 107],
    villager: [274, 299, 70, 70], mother: [352, 380, 73, 73],
    other: [287, 480, 80, 80], minion: [804, 235, 70, 70], minion2: [802, 462, 74, 74]
  };
  const words = { knight: ['Рыцарь', 'Лицар'], wizard: ['Волшебник', 'Чарівник'], villager: ['Житель', 'Житель'], mother: ['Жительница с ребёнком', 'Жителька з дитиною'], other: ['Житель', 'Житель'], minion: ['Дух мертвеца', 'Дух мерця'], minion2: ['Дух мертвеца', 'Дух мерця'] };
  words.house = ['Соломенный домик', 'Солом’яний будиночок'];
  words.archer = ['Лучник', 'Лучник']; words.spearman = ['Копейщик', 'Списник'];
  words.barricade = ['Баррикада', 'Барикада'];
  const UPGRADE_ART = 'assets/stories/esteros/toy-upgrades-v1/';
  const DEFENDER_ART = 'assets/stories/esteros/toy-defenders-v1/';
  const HOUSE_ART = 'assets/stories/esteros/toy-houses-v1/house.png';
  const HOUSE_RUIN_ART = 'assets/stories/esteros/toy-houses-v1/house-ruined.png';
  const HOUSE_ENTER_ART = 'assets/stories/esteros/toy-houses-v1/enter.png';
  const STAT_ART = 'assets/stories/esteros/toy-stage-v5/';
  const HEALTH_ART = 'assets/stories/esteros/toy-health-v2/', HEART_SIZE = 18;
  // Coordinates in the approved 512px frames; pieces.json is the source manifest.
  const HEALTH_PARTS = {
    red: { split: [[14,106,225,359],[230,98,237,365]], scatter: [[273,97,197,183],[24,108,188,173],[235,190,42,44],[77,253,139,89],[284,256,135,109],[98,331,135,127],[302,358,97,74],[234,390,40,36]] },
    violet: { split: [[13,70,226,365],[231,62,240,371]], scatter: [[273,62,198,188],[24,73,189,176],[235,160,43,44],[77,223,140,89],[284,226,135,109],[97,300,136,129],[303,328,97,74],[235,363,42,34]] }
  };
  let healthPreloaded = false;
  function preloadHealth() {
    if (healthPreloaded || !w.Image) return;
    healthPreloaded = true;
    for (const color of Object.keys(HEALTH_PARTS)) {
      const files = [color + '-whole.png', ...['split','scatter'].flatMap(frame => HEALTH_PARTS[color][frame].map((_, i) => color + '-' + (frame === 'split' ? 'half' : 'shard') + '-' + i + '.png'))];
      files.forEach(file => { const img = new w.Image(); img.src = HEALTH_ART + file; });
    }
  }
  const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls || ''; if (text != null) e.textContent = text; return e; };
  const reduced = () => !!w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function figure(kind, mounted = false, wounded = false) {
    const e = make('span', 'zg-toy-figure'), img = make('img');
    img.alt = ''; img.draggable = false;
    const currentFigure = { minion: 'spirit', minion2: 'spirit', villager: 'villager', other: 'villager', mother: 'mother' }[kind];
    if (['house','barricade'].includes(kind) || kind === 'knight' || kind === 'wizard' || currentFigure || ['archer','spearman'].includes(kind)) {
      img.src = kind==='wizard'&&wounded ? 'assets/stories/esteros/toy-stage-v2/wizard-wounded-v1.png' : kind==='knight'&&mounted ? UPGRADE_ART+'knight-mounted.png' : kind === 'barricade' ? UPGRADE_ART + 'barricade.png' : ['archer','spearman'].includes(kind) ? DEFENDER_ART + kind + '.png' : kind === 'house' ? HOUSE_ART : currentFigure ? 'assets/stories/esteros/toy-stage-v4/' + currentFigure + '.png' : 'assets/stories/esteros/toy-stage-v2/' + kind + '.png';
      Object.assign(img.style, { width: '100%', height: '100%', left: '0', top: '0', objectFit: 'cover' });
    } else {
      const box = FIGURES[kind] || FIGURES.villager;
      img.src = ART + 'approved-figures.png';
      img.style.width = (1586 / box[2] * 100) + '%'; img.style.height = (992 / box[3] * 100) + '%';
      img.style.left = (-box[0] / box[2] * 100) + '%'; img.style.top = (-box[1] / box[3] * 100) + '%';
    }
    e.append(img); return e;
  }
  function playTally(config) {
    const host = config.parent || document.body, result = config.result || {};
    // The earned balance decides the role; the sweep is only an ending to the animation.
    const role = Number(result.hope) === 6 ? 'knight' : 'wizard';
    let stopped = false, ready = false, release = null, fallback = 0, centering = null, dissolved = false;
    const hadClass = host.classList.contains('has-toy-tally'); host.classList.add('has-toy-tally');
    const answers = (config.answers || []).filter(a => a.button).map(a => ({
      role: a.role, button: a.button, disabled: a.button.disabled, hidden: a.button.hidden,
      tab: a.button.getAttribute('tabindex'), aria: a.button.getAttribute('aria-hidden'),
      erase: a.button.style.getPropertyValue('--toy-choice-erasure'), erasePriority: a.button.style.getPropertyPriority('--toy-choice-erasure')
    }));
    answers.forEach(a => { a.button.disabled = true; a.button.classList.add('zg-toy-role-choice', 'is-toy-role-unveiling'); });
    const loser = answers.find(a => a.role !== role), winner = answers.find(a => a.role === role);
    function leaveWizard(animate) {
      if (dissolved || role !== 'wizard' || !loser || !winner) return;
      dissolved = true;winner.button.classList.add('is-toy-role-selected');
      const before = winner.button.getBoundingClientRect();
      loser.button.hidden = true;loser.button.classList.add('is-toy-role-dissolved');
      loser.button.setAttribute('aria-hidden','true');loser.button.tabIndex=-1;
      const after = winner.button.getBoundingClientRect();
      if (animate && !reduced() && winner.button.animate) centering=winner.button.animate([
        {transform:'translate('+(before.left-after.left)+'px,'+(before.top-after.top)+'px)'},
        {transform:'translate(0,0)'}
      ],{duration:1100,easing:'cubic-bezier(.22,.61,.36,1)'});
    }
    function dissolve(progress) {
      if (stopped || role !== 'wizard' || !loser) return;
      loser.button.classList.add('is-toy-role-dissolving');
      loser.button.style.setProperty('--toy-choice-erasure',String(progress));
      if(progress>=1)leaveWizard(true);
    }
    function finish() {
      if (stopped || ready) return; ready = true;
      leaveWizard(false);
      answers.forEach(a => {
        const allowed = a.role === role;
        a.button.classList.remove('is-toy-role-unveiling');
        a.button.classList.toggle('is-toy-role-unavailable', !allowed);
        a.button.classList.toggle('is-toy-role-selected', allowed); a.button.disabled = !allowed;
        if (!allowed) { a.button.setAttribute('aria-hidden', 'true'); a.button.tabIndex = -1; }
      });
      config.onReady?.(role);
    }
    if (w.ZargotaEsterosResolve?.playFinal) {
      release = w.ZargotaEsterosResolve.playFinal(host, result, { lang: config.lang, reducedMotion: reduced(), settled:config.settled, disappearing:role==='wizard'?loser?.button:null }, config.sound, {
        onDissolve:dissolve,
        onReady: finish
      });
    } else fallback = setTimeout(finish, 0);
    return function stop() {
      if (stopped) return; stopped = true; clearTimeout(fallback); release?.();centering?.cancel();
      if (!hadClass) host.classList.remove('has-toy-tally');
      answers.forEach(a => {
        a.button.disabled = a.disabled; a.button.hidden = a.hidden;
        a.button.classList.remove('zg-toy-role-choice', 'is-toy-role-unavailable', 'is-toy-role-selected', 'is-toy-role-fading', 'is-toy-role-unveiling', 'is-toy-role-dissolving', 'is-toy-role-dissolved');
        if (a.erase) a.button.style.setProperty('--toy-choice-erasure', a.erase, a.erasePriority); else a.button.style.removeProperty('--toy-choice-erasure');
        if (a.tab === null) a.button.removeAttribute('tabindex'); else a.button.setAttribute('tabindex', a.tab);
        if (a.aria === null) a.button.removeAttribute('aria-hidden'); else a.button.setAttribute('aria-hidden', a.aria);
      });
    };
  }
  const finaleEffectDefaults=Object.freeze({dashMs:420,echoes:6,strands:7,whiteDensity:1,impactParticles:36,orbitMs:2500,orbitRadius:1,orbitTurns:9,soulsPerTarget:3,soulSize:1,convergeMs:720,shatterMs:850,purpleParticles:18,pulseRadius:0});
  const approvedFinaleEffects=Object.freeze({dashMs:620,echoes:0,strands:7,whiteDensity:.65,impactParticles:28,orbitMs:2100,orbitRadius:1,orbitTurns:7,soulsPerTarget:2,soulSize:1.65,convergeMs:620,shatterMs:780,purpleParticles:22,pulseRadius:0});
  const finaleEffectLimits={dashMs:[120,1800],echoes:[0,12],strands:[0,14],whiteDensity:[0,4],impactParticles:[0,100],orbitMs:[300,6000],orbitRadius:[.2,2],orbitTurns:[1,20],soulsPerTarget:[1,8],soulSize:[.3,2.5],convergeMs:[150,2500],shatterMs:[200,2500],purpleParticles:[0,60],pulseRadius:[0,100]};
  function finaleEffectSettings(input={}){return Object.fromEntries(Object.entries(finaleEffectDefaults).map(([key,value])=>{const n=Number(input[key]),[min,max]=finaleEffectLimits[key];return [key,Number.isFinite(n)?Math.max(min,Math.min(max,n)):value];}));}
  function openBoard(config) {
    preloadHealth();
    const conceptEffects=config.finaleEffectsPreview?config.finaleEffectsConcept==='a3-b1':!!config.cinematicFinale;
    if(conceptEffects&&!authoredSmokeAtlas&&w.Image){authoredSmokeAtlas=new w.Image();authoredSmokeAtlas.src='assets/stories/esteros/toy-effects-v2/smoke-atlas.png';}
    if(conceptEffects&&!authoredSoulAtlas&&w.Image){authoredSoulAtlas=new w.Image();authoredSoulAtlas.src='assets/stories/esteros/toy-effects-v2/soul-veil-atlas.png';}
    const finaleFx=finaleEffectSettings(config.finaleEffects||(conceptEffects?approvedFinaleEffects:undefined)),previewClock=config.finaleEffectsPreview?(config.previewClock||{paused:false}):null;
    const host = config.parent || document.body, uk = config.lang === 'uk', t = (ru, ua) => uk ? ua : ru;
    const core = w.ZargotaToyBattleCore, role = config.role === 'knight' ? 'knight' : 'wizard', ruleset=config.ruleset || 'interception', trial=ruleset==='interception';
    const stage=config.stage||{}, stageId=config.stageId||stage.id||'meadow';
    const stageText=(value,fallback)=>Array.isArray(value)?value[uk?1:0]:fallback;
    const moveModes=['move','dash','enter'], targetModes=['strike','shoot','cast','guard','enter','burn','snare','bombard','last-charge','soul-rupture'];
    const extraSkills=new Set(['burn','snare','dash','rally','inspire','sweep','bombard','renewal','last-charge']);
    const previousFocus = document.activeElement, tokenNodes = new Map(), propNodes = new Map(), particles = [], motions = new Set(), contactHits = new Set(), missedHits = new Set();
    let fieldAspect = core.rules.aspect;
    const pendingHealth=new Map(), healthAnimations=new Map(), houseBurns=new Map();
    function newState() {
      if(config.resumeState){const resumed=JSON.parse(JSON.stringify(config.resumeState));resumed.combatHope=Math.max(0,Math.min(core.hopeMax(resumed),Math.round(Number(resumed.combatHope)||0)));return resumed;}
      let seed = config.seed;
      if (!Number.isFinite(seed)) {
        if (w.crypto?.getRandomValues) { const value = new Uint32Array(1); w.crypto.getRandomValues(value); seed = value[0]; }
        else seed = (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
      }
      const initial = core.create(role, seed, config.practice === true,fieldAspect,ruleset,{guaranteedArmy:config.guaranteedArmy===true,layout:config.finale?undefined:config.layout,finaleLayout:config.finale?config.layout:undefined,stageId:config.finale?'outskirts':config.stageId,finale:config.finale===true,finaleTotals:config.finaleTotals,deferFinale:config.deferFinale===true,upgrades:config.upgrades,carry:config.carry,arrivalPlan:config.arrivalPlan,flankArrivals:config.flankArrivals===true,houses:config.houses===true,meadow:stageId==='meadow' && config.meadow!==false && config.houses!==true}); initial.fieldAspect = fieldAspect; return initial;
    }
    let finaleCast = null;
    let state = newState(), selected = role, mode = '', stopped = false, busy = false, pendingClose = false, frame = 0, lastFrame = 0, muted = config.sound === false;
    if(state.upgrades?.knight?.includes('bombard')&&w.Image){const preload=new w.Image();preload.src=CATAPULT_ART;}
    let summonHintShown = false, finaleHintShown = false, openingDialogueShown = false, dialogueStop = null, finaleFilm = null;
    let keyAim = null, selectedPortrait = '', displayedState = state, busySide = 'player', activeSkill = null, lastAimAngle = 0;
    const panel = make('section', 'zg-toy-stage is-entering'); panel.classList.toggle('is-concept-effects',conceptEffects);panel.dataset.role = role;panel.classList.toggle('is-cinematic-finale',!!config.cinematicFinale); panel.tabIndex = -1;
    panel.classList.toggle('is-meadow',!!state.meadow);panel.dataset.stage=stageId;
    panel.setAttribute('aria-label', t('Игра у маминой постели. ', 'Гра біля маминої постелі. ')+stageText(stage.name,t('Поляна','Галявина'))); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    const board = make('div', 'zg-toy-stage-field'); board.tabIndex = 0; board.setAttribute('role', 'group'); board.setAttribute('aria-label', t('Свободное поле. Выберите действие и цель.', 'Вільне поле. Оберіть дію та ціль.'));
    if(stage.background)Object.assign(board.style,w.ZargotaToyLayouts?.background(stage,config.layout?.camera,fieldAspect)||{backgroundImage:'url("'+stage.background+'")'});
    const ambientFire=['village','outskirts','finale'].includes(stageId)||config.cinematicFinale===true;
    if(ambientFire){
      const finaleEmbers=['outskirts','finale'].includes(stageId)||config.cinematicFinale===true;
      const glow=make('div','zg-toy-bottom-fire'+(finaleEmbers?' is-finale-embers':''));glow.setAttribute('aria-hidden','true');
      const count=finaleEmbers?64:8;
      for(let i=0;i<count;i++){
        const spark=make('i','zg-toy-bottom-spark');
        if(finaleEmbers){
          // Keep every screen band populated, but give every flight a new path.
          const duration=8+Math.random()*6;
          const renew=()=>{
            const x=((i%16)+.12+Math.random()*.76)/16*100;
            spark.style.left=x+'%';
            spark.style.setProperty('--ember-height',(24+Math.pow(Math.random(),1.7)*68)+'vh');
            spark.style.setProperty('--ember-size',(1.8+Math.random()*3.4)+'px');
            spark.style.setProperty('--spark-drift',((Math.random()-.5)*70+(x>85?-18:x<15?18:0))+'px');
            spark.style.setProperty('--ember-sway',((Math.random()-.5)*45)+'px');
            spark.style.setProperty('--ember-brightness',(.55+Math.random()*.4).toFixed(2));
          };
          renew();spark.style.setProperty('--spark-duration',duration+'s');
          spark.style.setProperty('--spark-delay',(-Math.random()*duration)+'s');
          spark.addEventListener('animationiteration',renew);
        }else{
          spark.style.left=(7+i*12)+'%';spark.style.setProperty('--spark-delay',(-i*.83)+'s');
          spark.style.setProperty('--spark-duration',(5.1+i%3*.7)+'s');
          spark.style.setProperty('--spark-drift',((i%2?-1:1)*(12+i*3))+'px');
        }
        glow.append(spark);
      }
      (finaleEmbers?panel:board).append(glow);
    }
    const edgeFires=[];
    if(stageId==='outskirts'||config.cinematicFinale){
      const edge=make('div','zg-toy-burning-edge');edge.setAttribute('aria-hidden','true');
      // Local fires follow the two painted buildings and the right-hand fence in image space.
      // Fixed pools leave broad dark gaps and never put a repeated flame strip across the exit.
      [[89,19,11],[95,27,5],[88,81,13],[97,70,6],[99,47,5],[96,5,5]].forEach(([x,y,size],i)=>{
        const patch=make('span','zg-toy-edge-fire');patch.dataset.fireSite=String(i);
        patch.style.setProperty('--fire-delay',(-i*.71)+'s');
        [[25,86,37],[53,72,48],[78,96,31]].forEach(([fx,fy,width],j)=>{
          const flame=make('span','zg-toy-edge-flame');place(flame,{x:fx+(i%3-1)*4,y:fy+(i%2)*9});
          flame.style.width=(width+(i+j)%3*5)+'%';flame.style.setProperty('--fire-delay',(-i*.47-j*.63)+'s');
          flame.style.setProperty('--fire-period',(1.35+(i+j)%5*.29)+'s');flame.style.setProperty('--fire-flip',(i+j)%2?'-1':'1');patch.append(flame);
        });
        for(let j=0;j<3;j++){const smoke=make('i','zg-toy-edge-smoke');smoke.style.setProperty('--smoke-delay',(-j*1.37-i*.31)+'s');smoke.style.setProperty('--smoke-drift',(12+j*17)+'%');patch.append(smoke);}
        for(let j=0;j<4;j++){const spark=make('i','zg-toy-fire-spark');place(spark,{x:24+j*17,y:67+j%2*15});spark.style.setProperty('--spark-delay',(-j*.61-i*.37)+'s');spark.style.setProperty('--spark-drift',(9+j*5)+'px');patch.append(spark);}
        edgeFires.push({node:patch,x,y,size});edge.append(patch);
      });board.append(edge);
    }
    function positionEdgeFires(){
      if(!edgeFires.length)return;
      const view=w.ZargotaToyLayouts?.cameraRect({...stage,id:stageId},config.layout?.camera,fieldAspect)||{x:0,y:0,width:100,height:100};
      edgeFires.forEach(({node,x,y,size})=>{place(node,{x:(x-view.x)/view.width*100,y:(y-view.y)/view.height*100});node.style.width=(size/view.width*100)+'%';});
    }
    const range = make('span', 'zg-toy-stage-range'), destination = make('span', 'zg-toy-stage-destination'), tokens = make('div', 'zg-toy-stage-tokens');
    range.hidden = destination.hidden = true;
    const svgNode = (tag, cls) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); if (cls) el.setAttribute('class', cls); return el; };
    const aim = svgNode('svg', 'zg-toy-stage-aim'), aimGeometry = w.ZargotaToyAimGeometry;
    aim.setAttribute('aria-hidden', 'true'); aim.setAttribute('focusable', 'false'); aim.style.display = 'none';
    const defs = svgNode('defs'), gradientId = 'toy-aim-' + (++aimSerial);
    const gold = svgNode('linearGradient'); gold.setAttribute('id', gradientId); gold.setAttribute('x1', '0'); gold.setAttribute('y1', '1'); gold.setAttribute('x2', '1'); gold.setAttribute('y2', '0');
    [['0', '#9c743c'], ['.5', '#c9a363'], ['1', '#e3c68b']].forEach(([offset, color]) => {
      const stop = svgNode('stop'); stop.setAttribute('offset', offset); stop.setAttribute('stop-color', color); gold.append(stop);
    }); defs.append(gold); aim.append(defs);
    function aimShape(cls, path) {
      const outer = svgNode('g', cls), ink = svgNode('g', 'zg-toy-aim-ink');
      ['halo', 'glow', 'shape'].forEach(layer => {
        const node = svgNode('path', 'zg-toy-aim-' + layer); node.setAttribute('d', path);
        if (layer === 'shape') node.style.fill = 'url(#' + gradientId + ')';
        ink.append(node);
      }); outer.append(ink); return outer;
    }
    // Stable bounded pools: a pointer event moves existing nodes and never restarts their animations.
    const aimFeet = Array.from({length: 24}, (_, i) => {
      const node = aimShape('zg-toy-aim-footprints', aimGeometry.paths.footprints);
      node.querySelector('.zg-toy-aim-ink').style.animationDelay = (-i * .24) + 's';
      const tread=svgNode('path','zg-toy-aim-tread');tread.setAttribute('d','M -4 -9 L 3 -12 M 2 -7 L 9 -10 M -16 0 L -12 -1 M -3 10 L 4 7 M 2 13 L 8 10 M -15 14 L -11 13');node.querySelector('.zg-toy-aim-ink').append(tread);aim.append(node);return node;
    });
    const aimSwing = aimShape('zg-toy-aim-swing', aimGeometry.paths.swing);
    aim.append(aimSwing);
    const riskMarker=make('span','zg-toy-intercept-point','!'),riskNote=make('div','zg-toy-route-warning');riskMarker.hidden=riskNote.hidden=true;riskNote.setAttribute('role','status');board.append(riskMarker,riskNote);
    let riskSpirits=[], movePreview=null;
    function clearRisk(){riskMarker.hidden=riskNote.hidden=true;for(const id of riskSpirits)tokenNodes.get(id)?.classList.remove('is-intercept-threat');riskSpirits=[];}
    const aimDust = Array.from({length: 48}, (_, i) => {
      const outer = svgNode('g'), node = svgNode('circle', 'zg-toy-aim-dust');
      node.style.animationDelay = (-i * .237) + 's'; node.style.animationDuration = (1.3 + i % 7 * .16) + 's';
      outer.append(node); aim.append(outer); return {outer, node};
    });
    function positionAim(node, point) {
      node.style.display = point ? '' : 'none';
      if (point) { node.style.opacity = String(point.opacity ?? 1); node.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ') rotate(' + point.angle + ') scale(' + (point.scaleX ?? point.scale) + ' ' + (point.scaleY ?? point.scale) + ')'); }
    }
    function paintAim(layout) {
      aim.dataset.endX = String(layout.end.x); aim.dataset.endY = String(layout.end.y);
      aimFeet.forEach((node, i) => { const foot = layout.footprints[i]; positionAim(node, foot); node.dataset.invalid = String(!!foot?.invalid); node.dataset.terminal = String(!!foot?.terminal); });
      positionAim(aimSwing, layout.swing);
      const dustByIndex = new Map(layout.dust.map(mote => [mote.index, mote]));
      aimDust.forEach(({outer, node}, i) => {
        const mote = dustByIndex.get(i); outer.style.display = mote ? '' : 'none';
        if (mote) {
          outer.setAttribute('transform', 'translate(' + mote.x + ' ' + mote.y + ') rotate(' + layout.angle + ')');
          node.setAttribute('r', mote.r); outer.style.opacity = mote.opacity;
          node.dataset.invalid = String(!!mote.invalid);
          node.style.setProperty('--mote-travel', (mote.travel || 0) + 'px');
        }
      });
      aim.style.display = layout.visible ? '' : 'none';
    }
    let aimPoint = null, aimTarget = null, aimFrame = 0, outlinedTarget = null;
    function outlineTarget(id, valid) {
      if (outlinedTarget && outlinedTarget !== id) tokenNodes.get(outlinedTarget)?.classList.remove('is-aim-valid', 'is-aim-invalid');
      outlinedTarget = id || null;
      const node = outlinedTarget && tokenNodes.get(outlinedTarget);
      if (node) { node.classList.toggle('is-aim-valid', valid); node.classList.toggle('is-aim-invalid', !valid); }
    }
    const exit = make('div', 'zg-toy-stage-exit', stageText(stage.exit,t('К деревне', 'До села'))); exit.setAttribute('aria-hidden', 'true');
    const canvas = make('canvas', 'zg-toy-stage-fx'); canvas.setAttribute('aria-hidden', 'true'); const ctx = canvas.getContext('2d');
    const header = make('div', 'zg-toy-stage-header'), sceneName = make('div', 'zg-toy-stage-scene-name');
    sceneName.append(make('span', '', stageText(stage.name,t('I · Поляна', 'I · Галявина'))));
    const objective = make('div', 'zg-toy-stage-objective'), status = make('span', 'zg-toy-stage-progress');
    const knightGoals = {
      meadow: t('Прикрой отставших и выведи жителей', 'Прикрий відсталих і виведи жителів'),
      approach: t('Укрой жителей и освободи путь к выходу', 'Сховай жителів і звільни шлях до виходу'),
      village: t('Удержи дорогу для отступающих жителей', 'Утримай дорогу для жителів, що відступають'),
      outskirts: t('Выведи жителей за деревню', 'Виведи жителів за село')
    };
    objective.append(make('strong', 'zg-toy-stage-goal', stageText(stage.objective,config.cinematicFinale?t('Последняя надежда','Остання надія'):role === 'knight' ? knightGoals[state.stageId] || t('Спаси жителей от волшебника', 'Врятуй жителів від чарівника') : t('Убей жителей, пока они не ушли', 'Убий жителів, поки вони не пішли'))), status);
    const hope = make('div', 'zg-toy-stage-hope'); hope.setAttribute('role', 'meter'); hope.setAttribute('aria-label', t('Надежда рыцаря в этой игре', 'Надія лицаря в цій грі')); hope.setAttribute('aria-valuemin', '0'); hope.setAttribute('aria-valuemax', '6');
    const hopeHeading = make('span', 'zg-toy-stage-hope-heading'), hopeCount = make('b', 'zg-toy-stage-hope-count'), hopeRegen = make('small', 'zg-toy-stage-hope-regen');
    hopeHeading.append(make('span', '', t('Надежда рыцаря', 'Надія лицаря')), hopeCount); hope.append(hopeHeading); const embers = make('div', 'zg-toy-stage-embers'); for (let i = 0; i < 6; i++) { const slot=make('i');slot.append(statIcon('hope'));embers.append(slot); } hope.append(embers, hopeRegen);
    sceneName.append(hope);header.append(sceneName, objective);
    const footer = make('footer', 'zg-toy-stage-controls'), portrait = make('div', 'zg-toy-stage-selected'), info = make('div', 'zg-toy-stage-role');
    const label = make('strong'), unitCaption = make('span', 'zg-toy-stage-unit-caption'), pips = make('div', 'zg-toy-stage-actions'), hint = make('span', 'zg-toy-stage-hint'); hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite');
    const unitStats = make('div', 'zg-toy-stage-unit-stats'), unitMeta = make('div', 'zg-toy-stage-unit-meta'); unitMeta.append(unitCaption, unitStats);
    pips.append(make('i'), make('i'), make('span')); info.append(label, unitMeta, pips, hint);
    const skills = make('div', 'zg-toy-stage-skills'); skills.setAttribute('role', 'group'); skills.setAttribute('aria-label', t('Действия фигурки', 'Дії фігурки'));
    const turn = make('button', 'zg-toy-stage-end-turn', t('Завершить ход', 'Завершити хід')); turn.type = 'button';
    const turnArea=make('div','zg-toy-turn-area'), readyNote=make('button','zg-toy-ready-note'), readyPanel=make('div','zg-toy-ready-panel');
    readyNote.type='button';readyNote.hidden=readyPanel.hidden=true;readyNote.setAttribute('aria-expanded','false');
    readyPanel.setAttribute('role','group');readyPanel.setAttribute('aria-label',t('Фигурки с оставшимися действиями','Фігурки з невитраченими діями'));
    turnArea.append(readyNote,turn,readyPanel);
    const tools = make('div', 'zg-toy-stage-tools'), help = make('details', 'zg-toy-stage-help'), summary = make('summary', '', '?'); summary.setAttribute('aria-label', t('Правила боя', 'Правила бою'));
    help.append(summary, make('p', '', (role === 'knight' ? t('Прикрой жителей на пути к деревне. ', 'Прикрий жителів на шляху до села. ') : t('Убей жителей, пока они не ушли. Рыцарь будет их прикрывать. ', 'Убий жителів, поки вони не пішли. Лицар їх прикриватиме. ')) + t('За ход — два действия на всю свою сторону. Шаг, удар, защита и укрытие стоят одно; призыв — два. Удар рыцаря также тратит 2 надежды, щит — 1. Каждый оставшийся на поле житель восстанавливает 1 надежду в конце раунда, максимум 6. Ушедшие и погибшие её не восстанавливают. Потеря жителя отнимает 2 надежды. Жители уходят после ответного хода. За рыцаря можно выбрать жителя и укрыть его: следующая атака по нему получает помеху — два броска, берётся меньший; попадание от 4. Укрытие действует до следующего хода рыцаря. Щит принимает один удар по жителю рядом. Рыцарь не атакует волшебника. Когда жители покинут поле, надежда иссякнет и рыцарь отступит вслед за ними.', 'За хід — дві дії на весь свій бік. Крок, удар, захист і укриття коштують одну; поклик — дві. Удар лицаря також витрачає 2 надії, щит — 1. Кожен житель, що лишився на полі, відновлює 1 надію наприкінці раунду, максимум 6. Ті, хто пішов або загинув, її не відновлюють. Втрата жителя забирає 2 надії. Жителі йдуть після ходу супротивника. За лицаря можна обрати жителя й укрити його: наступна атака по ньому має перешкоду — два кидки, береться менший; влучання від 4. Укриття діє до наступного ходу лицаря. Щит приймає один удар по жителю поруч. Лицар не атакує чарівника. Коли жителі залишать поле, надія вичерпається й лицар відступить слідом за ними.')));
    const audioCredits=make('a','',t('Авторы звуков','Автори звуків'));audioCredits.href='assets/stories/audio/esteros/toy-approved-v1/credits.html';audioCredits.target='_blank';audioCredits.rel='noopener';help.append(audioCredits);
    const soundButton = make('button', 'zg-toy-stage-tool'), close = make('button', 'zg-toy-stage-tool', '×'); soundButton.type = close.type = 'button';
    close.setAttribute('aria-label', t('Вернуться к фигуркам', 'Повернутися до фігурок')); close.title = close.getAttribute('aria-label');
    tools.append(help, soundButton, close); footer.append(portrait, info, skills, turnArea); board.append(exit, range, destination, aim, tokens, canvas, header, tools); panel.append(board, footer); host.append(panel);
    if(config.cinematicFinale){
      // Combat controls stay inaccessible; the cinematic uses the full field and overlay dialogue.
      for(const node of [unitMeta,pips,hint,skills,turnArea,help]){node.style.visibility='hidden';node.inert=true;node.setAttribute('aria-hidden','true');}
    }
    const surface=(state.meadow||config.stageId)?make('div','zg-toy-stage-surface'):null;
    if(surface){const screenEmbers=panel.querySelector('.is-finale-embers');board.remove();panel.replaceChildren(surface,footer);surface.append(board,header,tools);if(screenEmbers)panel.append(screenEmbers);}
    const abilityPopover=w.ZargotaToyAbilityPopover?.attach(panel);
    let residentReactions=w.ZargotaToyResidentReactions?.create({stageId,lang:uk?'uk':'ru',distance:core.distance}),residentCry=null,residentCryTimer=0;
    function clearResidentCry(){clearTimeout(residentCryTimer);residentCryTimer=0;residentCry?.remove();residentCry=null;}
    function positionResidentCry(point,id){
      if(residentCry?.dataset.speaker===id)place(residentCry,{x:Math.max(10,Math.min(90,point.x)),y:Math.max(18,point.y)});
    }
    function showResidentReactions(lines,snapshot){
      const line=lines?.[0],speaker=line&&snapshot.entities.find(e=>e.id===line.speakerId&&active(e));
      if(!speaker||speaker.hp<=0||speaker.houseId||speaker.sheltered||['knight','wizard'].includes(speaker.kind)||stopped||dialogueStop)return;
      // Let a short line finish. A nearby death can interrupt an ordinary cry,
      // but don't queue stale reactions or cut grief short with another voice.
      if(residentCry&&(line.kind!=='grief'||residentCry.dataset.kind==='grief'))return;
      clearResidentCry();
      const bubble=make('span','zg-toy-panic-line is-battle-cry',line.text);bubble.dataset.kind=line.kind;bubble.dataset.speaker=line.speakerId;bubble.setAttribute('role','status');
      bubble.style.setProperty('--zg-cry-gap',Math.max(50,(tokenNodes.get(speaker.id)?.offsetWidth||80)/2+34)+'px');
      board.append(bubble);residentCry=bubble;positionResidentCry(speaker,speaker.id);
      // Reading time must remain intact when motion is disabled.
      residentCryTimer=setTimeout(clearResidentCry,2800);
    }
    const deploymentArea=make('div','zg-toy-deployment-area');deploymentArea.setAttribute('aria-hidden','true');deploymentArea.hidden=true;board.append(deploymentArea);
    const openingNote=make('div','zg-toy-opening-note');openingNote.setAttribute('role','status');(surface||board).append(openingNote);
    if (state.practice) {
      help.querySelector('p').textContent = t('Свободный тест: выбирай любую фигурку. Действия, надежда и призыв без лимитов; цели не погибают. Дальность, препятствия и допустимые цели сохраняются. «Снять защиту» очищает щиты и укрытия.', 'Вільний тест: обирай будь-яку фігурку. Дії, надія та поклик без лімітів; цілі не гинуть. Дальність, перешкоди й допустимі цілі зберігаються. «Зняти захист» прибирає щити й укриття.');
    }
    if(trial)help.querySelector('p').textContent=t('У каждой фигурки свои действия. Рыцарь и волшебник: шаг и одна способность; прикрытие рыцаря не тратит основное действие. Дух: шаг, обычный удар и отдельный пассивный перехват за раунд. Житель: шаг или укрытие; укрыться можно один раз за бой. Перехват срабатывает при движении рядом, в том числе при попытке отойти. Рыцарь под щитом принимает один такой удар. Обычный призыв действует со следующего хода; улучшенное автоматическое поднятие — сразу. Завершение хода передаёт ход всей стороны.', 'Кожна фігурка має власні дії. Лицар і чарівник: крок та одна здібність; прикриття лицаря не витрачає основну дію. Дух: крок, звичайний удар та окреме пасивне перехоплення за раунд. Житель: крок або укриття; укритися можна один раз за бій. Перехоплення спрацьовує під час руху поруч, зокрема за спроби відійти. Лицар зі щитом приймає один такий удар. Звичайний поклик діє з наступного ходу; поліпшене автоматичне підняття — відразу. Завершення ходу передає хід усього боку.')+(state.practice?t(' В свободном тесте цели не погибают; кнопка сброса восстанавливает перехваты.', ' У вільному тесті цілі не гинуть; кнопка скидання відновлює перехоплення.'):'');
    if(trial)help.querySelector('p').textContent+=t(' Прикрытый житель рядом с рыцарем не мешкает и идёт полным обычным шагом.', ' Прикритий житель поруч із лицарем не бариться й іде повним звичайним кроком.');
    if(trial)help.querySelector('p').textContent+=t(' Надежда рыцаря: обычный удар бесплатен; прикрытие −1. Последняя единица защищает от смертельного удара и позволяет рыцарю отступить. В конце раунда каждый живой житель на поле даёт +1, максимум 6. Погибший отнимает 2; ушедший больше не даёт прироста. Это ресурс боя, отдельный от итога дня.',' Надія лицаря: звичайний удар безкоштовний; прикриття −1. Остання одиниця захищає від смертельного удару й дозволяє лицарю відступити. Наприкінці раунду кожен живий житель на полі дає +1, максимум 6. Загиблий забирає 2; той, хто пішов, більше не дає приросту. Це ресурс бою, окремий від підсумку дня.');
    const audio = config.audio || w.ZargotaToyAudio?.open({ parent: panel, sound: config.sound, stageId, effectsVolume:conceptEffects ? .5 : 1 });
    audio?.setStage?.(stageId);
    if(state.houses.some(h=>h.kind==='house'))help.querySelector('p').textContent += t(' Соломенный домик вмещает одного жителя. Выбери жителя, «В дом» и домик в пределах шага. Пока дом цел, житель защищён; выход тоже тратит действие. Нежить может ударить домик, а волшебник — атаковать его нитью. Разрушение выпускает жителя без дополнительного урона.', ' Солом’яний будиночок вміщує одного жителя. Обери жителя, «У дім» і будиночок у межах кроку. Поки дім цілий, житель захищений; вихід теж витрачає дію. Нежить може вдарити будиночок, а чарівник — атакувати його ниткою. Руйнування випускає жителя без додаткової шкоди.');
    const skillDefinitions = {
      move: [t('Шаг', 'Крок'), t('1 действие · укажи свободное место. Следы показывают выбранный путь. Стрелки и Enter — с клавиатуры.', '1 дія · вкажи вільне місце. Сліди показують обраний шлях. Стрілки й Enter — з клавіатури.')],
      strike: [t('Удар', 'Удар'), t('1 действие · удар по врагу рядом', '1 дія · удар по ворогу поруч')],
      shoot: [t('Навесной выстрел', 'Навісний постріл'), t('1 действие · стрела по дуге наносит 1 урон. Шаг тратится отдельно.', '1 дія · стріла по дузі завдає 1 шкоди. Крок витрачається окремо.')],
      guard: [t('Прикрыть', 'Прикрити'), t('Не тратит основное действие · 1 надежда · раз за ход. Выбери одного жителя рядом: рыцарь примет один удар за него. Пока прикрытие действует и рыцарь рядом, мешкающий житель идёт полным обычным шагом.', 'Не витрачає основну дію · 1 надія · раз за хід. Обери одного жителя поруч: лицар прийме один удар за нього. Поки прикриття діє й лицар поруч, житель, що бариться, іде повним звичайним кроком.')],
      cast: [t('Тёмная нить', 'Темна нитка'), t('1 действие · цель в пределах нити', '1 дія · ціль у межах нитки')],
      summon: [t('Призвать духа', 'Прикликати духа'), t('2 действия · новый дух рядом с волшебником', '2 дії · новий дух поруч із чарівником')],
      hide: [t('Укрыться', 'Укритися'), t('1 действие · следующая атака с помехой: два броска, берётся меньший; попадание от 4. До следующего хода рыцаря.', '1 дія · наступна атака з перешкодою: два кидки, береться менший; влучання від 4. До наступного ходу лицаря.')]
    };
    Object.assign(skillDefinitions,{
      burn:[t('Адское пламя','Пекельне полум’я'),t('3 снаряда за бой · 1 действие за выстрел. Наносит 2 урона и поджигает: ещё −1 HP в конце каждого раунда. Рыцарь не загорается. Повторный поджог не складывается. Дальность — как у нити.','3 снаряди за бій · 1 дія за постріл. Завдає 2 шкоди й підпалює: ще −1 HP наприкінці кожного раунду. Лицар не займається. Повторний підпал не складається. Дальність — як у нитки.')],
      bombard:[t('Катапультный удар','Удар катапульти'),t('1 действие · 4 надежды · 3 залпа за бой. Можно выбрать точку на всей карте. Камень наносит 3 урона врагам в выбранном круге.','1 дія · 4 надії · 3 залпи за бій. Можна обрати точку на всій мапі. Камінь завдає 3 шкоди ворогам у вибраному колі.')],
      renewal:[t('Ещё не конец','Ще не кінець'),t('1 действие · раз за бой. Всем союзникам +1 HP и максимума здоровья. Необращённые павшие жители возвращаются с 2 HP.','1 дія · раз за бій. Усім союзникам +1 HP і максимуму здоров’я. Необернені полеглі жителі повертаються з 2 HP.')],
      inspire:[t('Воодушевить','Надихнути'),t('1 способность + 3 надежды. Два применения за бой. До следующего хода рыцаря защитники рядом наносят на 1 урон больше. Эффект не складывается; последняя надежда остаётся.','1 здібність + 3 надії. Два застосування за бій. До наступного ходу лицаря захисники поруч завдають на 1 шкоди більше. Ефект не складається; остання надія лишається.')],
      sweep:[t('Круговой удар','Коловий удар'),t('1 способность + 2 надежды. Удар по всем духам рядом. Последняя надежда сохраняется.','1 здібність + 2 надії. Удар по всіх духах поруч. Остання надія зберігається.')],
      snare:[t('Тёмные путы','Темні пута'),t('Одна способность · раз за этап. Следующий шаг выбранного жителя короче вдвое.','Одна здібність · раз за етап. Наступний крок обраного жителя коротший удвічі.')],
      dash:[t('Стремительный рывок','Стрімкий ривок'),t('Одна способность + 1 надежда. Рывок на 175% обычного шага; обходит препятствия.','Одна здібність + 1 надія. Ривок на 175% звичайного кроку; оминає перешкоди.')],
      rally:[t('Собраться с силами','Зібратися з силами'),t('Одна способность · раз за этап. Восстановить 2 надежды.','Одна здібність · раз за етап. Відновити 2 надії.')],
      'last-charge':[t('Последний выпад','Останній випад'),t('После ухода жителей. Шаг назад — и рывок на волшебника.','Після відходу жителів. Крок назад — і ривок на чарівника.')]
    });
    const errorMessages = {
      range: t('До этой точки не дотянуться за одно действие.', 'До цієї точки не дістатися за одну дію.'),
      occupied: t('Здесь уже стоит фигурка.', 'Тут уже стоїть фігурка.'),
      ap: t('Действия закончились. Заверши ход.', 'Дії скінчилися. Заверши хід.'),
      target: t('Для этого действия нужна другая цель.', 'Для цієї дії потрібна інша ціль.'),
      summon: t('На поле уже достаточно теней.', 'На полі вже достатньо тіней.')
    };
    skillDefinitions['soul-rupture']=[t('Разрыв души','Розрив душі'),t('Выбери способность, затем нажми на рыцаря.','Обери здібність, потім натисни на лицаря.')];
    skillDefinitions.enter = [t('В дом', 'У дім'), t('Вместо шага · выбрать свободный домик рядом. Он принимает урон, пока житель внутри.', 'Замість кроку · обрати вільний будиночок поруч. Він приймає шкоду, поки житель усередині.')];
    skillDefinitions.leave = [t('Выйти', 'Вийти'), t('Вместо шага · выйти из домика. Снаружи духи снова могут перехватить жителя. Если рядом рыцарь или защитник, после выхода доступен ещё короткий бесплатный шаг.', 'Замість кроку · вийти з будиночка. Зовні духи знову можуть перехопити жителя. Якщо поруч лицар чи захисник, після виходу доступний ще короткий безкоштовний крок.')];
    if(trial){
      skillDefinitions.summon[1]=t('Одна способность · новый дух сможет двигаться и перехватывать со следующего хода волшебника.','Одна здібність · новий дух зможе рухатися й перехоплювати з наступного ходу чарівника.');
      skillDefinitions.move[1]=t('Личный шаг фигурки. У жителя тратит выбор между шагом и укрытием. Опасный маршрут предупреждает о перехвате.','Власний крок фігурки. У жителя витрачає вибір між кроком і укриттям. Небезпечний маршрут попереджає про перехоплення.');
      skillDefinitions.hide[1]=t('Раз за бой, вместо шага. Житель пригибается: следующая атака попадёт, только если оба броска дадут 4 или больше. Затем укрытие исчезает; без атаки действует до следующего хода рыцаря.','Раз за бій, замість кроку. Житель пригинається: наступна атака влучить, лише якщо обидва кидки дадуть 4 або більше. Потім укриття зникає; без атаки діє до наступного ходу лицаря.');
      errorMessages.ap=t('Эта фигурка уже потратила действие. Выбери другую или заверши ход стороны.','Ця фігурка вже витратила дію. Обери іншу або заверши хід боку.');
    }
    if((state.necromancy&&!state.practice))skillDefinitions.summon[1]=t('Поднять духа из тела погибшего человека — неважно, кто его убил. Одно тело — один дух. Павшую нежить поднять нельзя. Начнёт действовать со следующего хода. Выжившие поднятые духи переходят на следующую локацию.','Підняти духа з тіла загиблої людини — байдуже, хто її вбив. Одне тіло — один дух. Полеглу нежить підняти не можна. Почне діяти з наступного ходу. Уцілілі підняті духи переходять на наступну локацію.');
    function named(entity) { return (words[entity?.kind] || words.minion)[uk ? 1 : 0]; }
    function active(entity) { return entity?.status === 'active'; }
    function controlled(entity) { return !!entity && core.controlled(state, entity); }
    function actor() { return state.entities.find(e => e.id === selected && active(e)); }
    function viewed() { return core.findTarget(busy ? displayedState : state,selected); }
    function targets(snapshot = state) { return [...snapshot.entities, ...(snapshot.houses || [])]; }
    function nearbyHouse(entity,house,snapshot=state) {
      if(!active(entity)||entity.team!=='civilian'||entity.houseId||house.kind!=='house'||!active(house)||core.occupant(snapshot,house))return false;
      const radius=e=>e.bodyRadius??core.rules.separation/2;
      return core.distance(entity,house,snapshot.fieldAspect)<=radius(entity)+radius(house)+3;
    }
    function hopeAffordable(snapshot, type, entity) {
      if(core.hopeAffordable)return core.hopeAffordable(snapshot,type,entity);
      const cost=core.hopeCost(type,entity);return snapshot.practice || !cost || snapshot.combatHope >= cost+(type==='last-charge'?0:1);
    }
    function canAct(type) { if(finaleCast)return !stopped&&!previewClock?.paused&&type==='soul-rupture';const entity = actor(); return !stopped && !busy && state.phase !== 'ended' && controlled(entity) && abilities(entity).includes(type) && core.actionAvailable(state,entity,type) && hopeAffordable(state,type,entity) && (type!=='inspire'||core.check(state,{type,actorId:entity.id}).ok) && (state.practice || type !== 'hide' || !entity.sheltered); }
    function statIcon(kind) {
      const img = make('img', kind==='hope' ? '' : 'zg-toy-stat-icon'); img.src = kind==='hope' ? 'assets/stories/ui/esteros-resolve/hope.png' : STAT_ART + 'stat-' + kind + '.png'; img.alt = ''; img.draggable = false;
      if(kind!=='hope')return img;
      const crop=make('span','zg-toy-stat-icon zg-toy-story-hope');crop.setAttribute('aria-hidden','true');crop.append(img);return crop;
    }
    function statValue(kind, value, caption) {
      const stat = make('span', 'zg-toy-stat zg-toy-stat-' + kind); stat.title = caption; stat.setAttribute('aria-label', caption + ': ' + value);
      stat.append(statIcon(kind), make('span', 'zg-toy-stat-value', String(value))); return stat;
    }
    function renderUnitStats(entity) {
      unitStats.replaceChildren(); if (!entity) return;unitStats.dataset.team=entity.team;
      unitStats.append(statValue('health', entity.hp + '/' + entity.maxHp, t('Здоровье', 'Здоров’я')));
      if(!['house','barricade'].includes(entity.kind))unitStats.append(statValue('damage', core.damageOf?.(state,entity)??entity.damage, t('Урон', 'Шкода')));
    }
    function hopeUnavailable(type, entity = actor()) { return t('Недостаточно надежды: нужно ', 'Недостатньо надії: потрібно ') + (core.hopeCost(type, entity)+(type==='last-charge'?0:1)) + t(' (с учётом последней сохранённой), сейчас ', ' (з урахуванням останньої збереженої), зараз ') + state.combatHope + '.'; }
    function abilitySpent(type,entity){return type==='hide'?!!entity?.hideUsed:type==='guard'?!!entity?.guardUsedThisTurn:core.skillUsed?.(state,entity,type)||false;}
    function spentSkillText(type){return type==='guard'?t('Прикрытие уже использовано в этом ходу.','Прикриття вже використано в цьому ході.'):t('Уже использовано на этом этапе.','Уже використано на цьому етапі.');}
    function abilityCosts(type, entity) {
      if(type==='soul-rupture')return make('small','zg-toy-stage-skill-cost',t('Выбери цель','Обери ціль'));
      if(type==='last-charge')return make('small','zg-toy-stage-skill-cost',t('Последняя надежда','Остання надія'));
      if(state.deployment && type==='summon')return make('small','zg-toy-stage-skill-cost',t('Без затрат','Без витрат'));
      if (state.practice) return make('small', 'zg-toy-stage-skill-cost', '∞');
      const costs = make('small', 'zg-toy-stage-skill-cost'), ap = type==='guard'||trial&&type==='move'&&entity.houseExitStep&&entity.actionsLeft<=0?0:!trial&&type === 'summon' ? 2 : 1, hopeCost = core.hopeCost(type, entity);
      const action = make('span', 'zg-toy-cost-ap', type==='cast'&&state.upgrades?.wizard?.includes('doublecast')?Math.max(0,2-(entity.castsThisTurn||0))+'/2':type==='strike'&&entity.kind==='knight'&&state.upgrades?.knight?.includes('double-strike')?Math.max(0,2-(entity.strikesThisTurn||0))+'/2':'◆ ' + ap); action.title = ap + ' ' + (ap === 1 ? t('действие', 'дія') : t('действия', 'дії')); action.setAttribute('aria-label', action.title); costs.append(action);
      if (hopeCost) { const reserve = statValue('hope', hopeCost, t('Надежда', 'Надія')); reserve.classList.toggle('is-short', !hopeAffordable(state,type,entity)); costs.append(reserve); }
      if(['burn','snare','rally','inspire','bombard','renewal'].includes(type)||trial&&type==='hide')costs.append(make('span','zg-toy-cost-uses',['burn','inspire','bombard'].includes(type)?core.skillCharges(state,entity,type)+'/'+(type==='burn'?core.rules.hellfireCharges:type==='bombard'?core.rules.bombardCharges:core.rules.inspireCharges):abilitySpent(type,entity)?'0/1':'1/1'));
      return costs;
    }
    function syncFire(node, enabled, kind='ordinary') {
      let fire=node.querySelector('.zg-toy-sustained-fire');
      if(!enabled){fire?.remove();return;}
      if(fire){fire.dataset.fireKind=kind;return;}
      fire=make('span','zg-toy-sustained-fire');fire.dataset.fireKind=kind;fire.setAttribute('aria-hidden','true');
      [[23,79,32],[53,74,42],[78,83,28]].forEach(([x,y,width],i)=>{
        const flame=make('i','zg-toy-house-flame');place(flame,{x,y});flame.style.width=width+'%';
        flame.style.setProperty('--fire-period',(1.3+i*.23)+'s');flame.style.setProperty('--fire-delay',(-i*.41)+'s');fire.append(flame);
      });
      const structure=node.classList.contains('zg-toy-house');
      for(let i=0;i<(structure?3:1);i++){
        const puff=make('i','zg-toy-house-smoke-puff');puff.style.left=(structure?8+i*12:18+i*22)+'%';puff.style.width=(structure?72:35)+'%';
        puff.style.setProperty('--smoke-delay',(-i*(structure?1.8:.9))+'s');puff.style.setProperty('--smoke-drift',(12+i*9)+'%');fire.append(puff);
      }
      for(let i=0;i<2;i++){
        const spark=make('i','zg-toy-fire-spark');place(spark,{x:35+i*28,y:78-i*9});spark.style.setProperty('--spark-delay',(-i*.8)+'s');spark.style.setProperty('--spark-drift',(i?13:-9)+'px');fire.append(spark);
      }
      node.append(fire);
    }
    function place(el, point) { el.style.left = point.x + '%'; el.style.top = point.y + '%'; }
    function wait(ms) { return tween(ms, () => {}); }
    function cue(name, detail) { if(stopped)return;const playbackDetail=conceptEffects&&config.audio&&!config.finaleEffectsPreview?{...detail,gain:.5}:detail;const cancel=audio?.play(name,playbackDetail);return typeof cancel==='function'?cancel:undefined; }
    function tween(duration, paint) {
      if (stopped) return Promise.resolve();
      if (reduced()||testFinalePrelude) { paint(1); return Promise.resolve(); }
      return new Promise(resolve => {
        let id = 0, elapsed = 0, last = null, finished = false;
        function finish() { if (finished) return; finished = true; cancelAnimationFrame(id); motions.delete(finish); resolve(); }
        function tick(now) {
          if (stopped) { finish(); return; }
          if(previewClock?.paused){last=now;id=requestAnimationFrame(tick);return;}
          if (!document.hidden && last != null) elapsed += Math.min(50, Math.max(0, now - last));
          last = now;
          const progress = Math.min(1, elapsed / duration); paint(progress);
          if (progress >= 1) finish(); else id = requestAnimationFrame(tick);
        }
        motions.add(finish); paint(0); id = requestAnimationFrame(tick);
      });
    }
    function footprint(point, angle, side) {
      if (stopped || reduced()) return;
      const print = make('span', 'zg-toy-stage-footprint'); print.setAttribute('aria-hidden', 'true');
      const r = board.getBoundingClientRect(), offset = side ? 3 : -3;
      place(print, { x: point.x - Math.sin(angle) * offset / r.width * 100, y: point.y + Math.cos(angle) * offset / r.height * 100 });
      print.style.transform = 'translate(-50%,-50%) rotate(' + (angle + Math.PI / 2) + 'rad)'; board.append(print);
      wait(2400).then(() => print.remove());
    }
    async function walk(id, from, to, snapshot, route = null, fast = false, pace = 1, retreating = false) {
      const token = tokenNodes.get(id); if (!token || !from || !to) return;
      if (reduced()) { cue('step'); place(token, to); if (snapshot) renderTokens(snapshot); return; }
      const r = board.getBoundingClientRect(), points = route || [from,to];
      const segments=points.slice(1).map((b,i)=>({a:points[i],b,d:core.distance(points[i],b,fieldAspect)})).filter(s=>s.d>1e-8);
      const distance = segments.reduce((n,s)=>n+s.d,0);
      // A complete retreat can span the whole field. Keep ordinary footfalls
      // instead of compressing that entire route into one short dash.
      const steps = Math.max(2, retreating ? Math.ceil(distance / 4) : Math.min(8, Math.ceil(distance / 4)));
      const duration = steps * (fast?95:250) * pace;
      if(!segments.length){place(token,to);if(snapshot)renderTokens(snapshot);return;}
      const spiritStop=token.dataset.kind==='minion'?cue('spirit-move',{durationMs:duration}):null;
      let planted = 0; token.classList.add('is-walking'); token.dataset.moving = 'true';
      await tween(duration, progress => {
        const travel = progress * progress * (3 - 2 * progress), phase = travel * steps;
        let left=travel*distance, segment=segments.at(-1);
        for(const s of segments){segment=s;if(left<=s.d)break;left-=s.d;}
        const fraction=Math.min(1,left/segment.d), point={x:segment.a.x+(segment.b.x-segment.a.x)*fraction,y:segment.a.y+(segment.b.y-segment.a.y)*fraction};
        const angle=Math.atan2((segment.b.y-segment.a.y)*r.height,(segment.b.x-segment.a.x)*r.width);
        place(token, point);positionResidentCry(point,id);
        token.style.transform = 'translate(-50%,-50%) translateY(' + (-(Math.sin(phase * Math.PI) ** 2) * 2.8) + 'px) rotate(' + (Math.sin(phase * Math.PI) * 2.4) + 'deg)';
        const landing = Math.min(steps, Math.floor(phase));
        if (landing > planted) { planted = landing; if(token.dataset.kind!=='minion')cue('step', { foot: landing % 2, kind: token.dataset.kind, mounted:token.classList.contains('is-mounted'), durationMs:200 }); footprint(point, angle, landing % 2); }
      });
      spiritStop?.();token.classList.remove('is-walking'); delete token.dataset.moving; token.style.transform = ''; if (stopped) return;
      place(token, to); if (snapshot) renderTokens(snapshot);
    }
    function targetRecoil(id, ux, uy, strength = 7, team = '') {
      const token = tokenNodes.get(id); if (!token || stopped) return Promise.resolve();
      beginHealthLoss(id); token.dataset.impactTeam = team; contactHits.add(id); token.classList.add('is-recoiling', 'is-strike-contact'); cue('hurt');
      return tween(260, p => {
        const kick = Math.sin(Math.min(1, p / .3) * Math.PI / 2) * (1 - p) ** 2;
        token.style.transform = 'translate(-50%,-50%) translate(' + (ux * kick * strength) + 'px,' + (uy * kick * strength) + 'px) rotate(' + (Math.sign(ux || 1) * kick * 4) + 'deg)';
      }).then(() => { token.style.transform = ''; delete token.dataset.impactTeam; token.classList.remove('is-recoiling', 'is-strike-contact'); });
    }
    async function shootMotion(event, from, to) {
      const token=tokenNodes.get(event.actorId),target=tokenNodes.get(event.targetId);
      if(!token||!from||!to||stopped)return;
      const r=board.getBoundingClientRect(),dx=(to.x-from.x)*r.width/100,dy=(to.y-from.y)*r.height/100,length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;
      const reach=token.offsetWidth*.38,edge=(target?.offsetWidth||0)*.3;
      const start={x:from.x*r.width/100+ux*reach,y:from.y*r.height/100+uy*reach},end={x:to.x*r.width/100-ux*edge,y:to.y*r.height/100-uy*edge};
      const arrow=make('span','zg-toy-arrow'),shadow=make('span','zg-toy-arrow-shadow');
      arrow.setAttribute('aria-hidden','true');shadow.setAttribute('aria-hidden','true');
      token.classList.add('is-shooting');cue('bow-draw');
      try{
        await tween(240,p=>{token.style.transform='translate(-50%,-50%) translate('+(-ux*4*p)+'px,'+(-uy*4*p)+'px) rotate('+(-Math.sign(ux||1)*3*p)+'deg)';});
        if(stopped)return;
        cue('arrow-release');
        if(!reduced()){
          board.append(shadow,arrow);
          const vx=end.x-start.x,vy=end.y-start.y,lift=Math.min(130,Math.max(45,length*.2));
          await Promise.all([
            tween(Math.min(760,430+length*.28),p=>{
              const x=start.x+vx*p,groundY=start.y+vy*p,y=groundY-4*lift*p*(1-p),angle=Math.atan2(vy-4*lift*(1-2*p),vx);
              arrow.dataset.progress=String(p);arrow.dataset.groundY=String(groundY);arrow.dataset.flightY=String(y);
              arrow.style.transform='translate('+x+'px,'+y+'px) rotate('+angle+'rad) scale('+(1+Math.sin(p*Math.PI)*.15)+')';
              shadow.style.transform='translate('+x+'px,'+groundY+'px) scale('+(1-Math.sin(p*Math.PI)*.3)+')';shadow.style.opacity=String(.2-Math.sin(p*Math.PI)*.12);
            }),
            tween(190,p=>{token.style.transform='translate(-50%,-50%) translate('+(-ux*4*(1-p))+'px,'+(-uy*4*(1-p))+'px)';})
          ]);
        }
        arrow.remove();shadow.remove();if(stopped)return;
        const contact={x:end.x/r.width*100,y:end.y/r.height*100};cue('arrow-hit');inputFeedback(contact,true,true,'knight');burst(contact,'contact',12,'knight');
        await (event.lastHopeGuard?lastHopeShield(event.targetId,to):targetRecoil(event.targetId,ux,uy,5,'knight'));
      }finally{arrow.remove();shadow.remove();token.style.transform='';token.classList.remove('is-shooting');}
    }
    async function castMotion(event, from, to) {
      const team = displayedState.entities.find(e => e.id === event.actorId)?.team || '';
      const token = tokenNodes.get(event.actorId), target = tokenNodes.get(event.targetId); if (!token || !from || !to) return;
      const r = board.getBoundingClientRect(), dx = (to.x - from.x) * r.width / 100, dy = (to.y - from.y) * r.height / 100;
      const distance = Math.hypot(dx, dy) || 1, ux = dx / distance, uy = dy / distance;
      const near = token.offsetWidth / 2 + 2, far = target ? target.offsetWidth / 2 : 0;
      const launch = { x: from.x + ux * near / r.width * 100, y: from.y + uy * near / r.height * 100 };
      const contact = { x: to.x - ux * far / r.width * 100, y: to.y - uy * far / r.height * 100 };
      token.classList.add('is-casting');
      await tween(170, p => { const q = p * p * (3 - 2 * p); token.style.transform = 'translate(-50%,-50%) translate(' + (-ux * 3 * q) + 'px,' + (-uy * 3 * q) + 'px) rotate(' + (-Math.sign(ux || 1) * 3 * q) + 'deg)'; });
      if (!stopped) {
        const endFlight=cue(event.burn?'fire-launch':'cast',{durationMs:520}); burst(launch, 'magic', 8, team);
        await Promise.all([
          projectile(launch, event.missed ? { x: contact.x - 2, y: contact.y + 3 } : contact, team, !!event.burn),
          tween(260, p => { token.style.transform = 'translate(-50%,-50%) translate(' + (-ux * 3 * (1 - p)) + 'px,' + (-uy * 3 * (1 - p)) + 'px) rotate(' + (-Math.sign(ux || 1) * 3 * (1 - p)) + 'deg)'; })
        ]);
        endFlight?.();
      }
      token.style.transform = ''; token.classList.remove('is-casting');
      if (stopped) return;
      if (event.missed) showMiss(event.targetId, to, event.disadvantage);
      else { if(event.burn)cue('fire-impact');inputFeedback(contact, true, true, team); burst(contact, 'magic', event.burn?34:20, team); await (event.lastHopeGuard?lastHopeShield(event.targetId,to):targetRecoil(event.targetId, ux, uy, 5, team)); }
    }
    async function strikeMotion(id, from, to, targetId, missed = false, disadvantage = null, team = '', lastHopeGuard = false) {
      const token = tokenNodes.get(id); if (!token || !from || !to) return;
      const r = board.getBoundingClientRect(), dx = (to.x - from.x) * r.width / 100, dy = (to.y - from.y) * r.height / 100, distance = Math.hypot(dx, dy) || 1, ux = dx / distance, uy = dy / distance;
      const targetToken = tokenNodes.get(targetId), contactGap = distance - (token.offsetWidth + (targetToken?.offsetWidth || token.offsetWidth)) / 2;
      const spear=token.dataset.kind==='spearman';
      const reach = Math.max(3, Math.min(100, contactGap + 3)), back = spear?5:8; token.classList.add('is-striking'); cue('windup');
      await tween(180, p => { const q = p * p * (3 - 2 * p); token.style.transform = 'translate(-50%,-50%) translate(' + (-ux * back * q) + 'px,' + (-uy * back * q) + 'px) rotate(' + (-Math.sign(ux || 1) * 7 * q) + 'deg)'; });
      if (!stopped) await tween(110, p => { const q = 1 - (1 - p) ** 3, d = -back + (reach + back) * q; token.style.transform = 'translate(-50%,-50%) translate(' + (ux * d) + 'px,' + (uy * d) + 'px) rotate(' + (Math.sign(ux || 1) * (-7 + q * 11)) + 'deg)'; });
      if (!stopped && missed) showMiss(targetId, to, disadvantage);
      let recoil = Promise.resolve();
      if (!stopped && !missed) {
        const edge = (targetToken?.offsetWidth || token.offsetWidth) * .42;
        const contact = { x: to.x - ux * edge / r.width * 100, y: to.y - uy * edge / r.height * 100 };
        cue('strike'); effect(contact, spear?'is-thrust':'is-slash', undefined, Math.atan2(uy, ux) * 180 / Math.PI, team); burst(contact, 'contact', 28, team); inputFeedback(contact, true, false, team);
        if (targetToken) recoil = lastHopeGuard?lastHopeShield(targetId,to):targetRecoil(targetId, ux, uy, 7, team);
      }
      if (!stopped) await Promise.all([recoil, tween(230, p => { const d = reach * (1 - p) ** 2; token.style.transform = 'translate(-50%,-50%) translate(' + (ux * d) + 'px,' + (uy * d) + 'px) rotate(' + (Math.sign(ux || 1) * 4 * (1 - p)) + 'deg)'; })]);
      token.classList.remove('is-striking'); token.style.transform = '';
    }
    function showMiss(id, point, disadvantage) {
      if (stopped) return;
      missedHits.add(id); const token = tokenNodes.get(id), word = make('span', 'zg-toy-stage-miss', t('Мимо', 'Повз'));
      if (disadvantage) word.title = t('Помеха: ', 'Перешкода: ') + disadvantage.rolls.join(' · ') + ' → ' + disadvantage.result;
      place(word, point); board.append(word); token?.classList.add('is-dodging');
      wait(450).then(() => token?.classList.remove('is-dodging')); wait(900).then(() => word.remove());
    }
    function resize() {
      const r = board.getBoundingClientRect(), scale = Math.min(2, w.devicePixelRatio || 1);
      if (r.width > 0 && r.height > 0) fieldAspect = r.width / r.height;
      state.fieldAspect = displayedState.fieldAspect = fieldAspect;
      if(w.ZargotaToyLayouts){w.ZargotaToyLayouts.previewAspect=fieldAspect;if(stage.background)Object.assign(board.style,w.ZargotaToyLayouts.background(stage,config.layout?.camera,fieldAspect));}
      positionEdgeFires();
      exit.style.left=core.exitAt(state)+'%';exit.style.top=core.fieldBounds(state).top+'%';exit.style.bottom=(100-core.fieldBounds(state).bottom)+'%';
      canvas.width = r.width * scale; canvas.height = r.height * scale; canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
      ctx?.setTransform(scale, 0, 0, scale, 0, 0); renderTokens(busy ? displayedState : state); updateRange();
    }
    function frameParticles(now) {
      frame = 0; if (stopped || !ctx) return;
      if (document.hidden) { lastFrame = 0; return; }
      if(previewClock?.paused){lastFrame=now;frame=requestAnimationFrame(frameParticles);return;}
      const dt = Math.min(.045, (now - (lastFrame || now)) / 1000); lastFrame = now;
      const r = board.getBoundingClientRect(); ctx.clearRect(0, 0, r.width, r.height);
      for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.life -= dt; if (p.life <= 0) { particles.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt; ctx.globalAlpha = Math.min(1, p.life / p.max * 1.7); ctx.fillStyle = p.color; ctx.shadowBlur = p.glow; ctx.shadowColor = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0; if (particles.length) frame = requestAnimationFrame(frameParticles);
    }
    const fxColors = team => team === 'wizard' ? ['#b58bce', '#dec1ed'] : ['#d3ae72', '#e7cd9b'];
    function burst(point, kind, amount = 22, team = '') {
      if (stopped || reduced() || !ctx || !point) return; const r = board.getBoundingClientRect(), palette = fxColors(team), color = kind === 'dark' ? (team === 'wizard' ? '#9770b5' : '#bc655b') : kind === 'hope' ? '#eacf8d' : kind === 'fire' ? (team==='wizard'?'#b889df':'#e99447') : '#b89c67';
      for (let i = 0; i < amount && particles.length < 220; i++) { const angle = Math.random() * Math.PI * 2, speed = (kind === 'contact' ? 45 : 12) + Math.random() * (kind === 'contact' ? 125 : 70), life = .25 + Math.random() * .55; particles.push({ x: point.x * r.width / 100, y: point.y * r.height / 100, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 12, gravity: kind === 'dust' || kind === 'contact' ? 45 : -12, size: .7 + Math.random() * (kind === 'contact' ? 2.3 : 1.7), color: kind === 'contact' || kind === 'magic' ? palette[i % 3 ? 0 : 1] : color, glow: kind === 'dust' ? 0 : 5, life, max: life }); }
      if (!frame) { lastFrame = 0; frame = requestAnimationFrame(frameParticles); }
    }
    function inputFeedback(point, ok = true, quiet = false, team = actor()?.team || '') {
      if (!point || stopped) return;
      const mark = make('span', 'zg-toy-click-impact' + (ok ? '' : ' is-rejected')); mark.setAttribute('aria-hidden', 'true'); mark.dataset.fxTeam = team;
      for (let i = 0; i < 4; i++) { const chip = make('i'); chip.style.rotate = (45 + i * 90) + 'deg'; mark.append(chip); }
      place(mark, point); board.append(mark);
      if (ok && !quiet) burst(point, 'magic', 9, team);
      wait(400).then(() => mark.remove());
    }
    function effect(point, cls, size, angle, team = '') {
      if (!point || stopped) return;
      const e = make('span', 'zg-toy-effect ' + cls), anchor = Number.isFinite(angle) ? make('span', 'zg-toy-effect-anchor') : e;
      e.dataset.fxTeam = team; place(anchor, point);
      if (anchor !== e) { anchor.style.transform = 'rotate(' + angle + 'deg)'; e.style.left = e.style.top = '0'; anchor.append(e); }
      if (size) { const radius = size * core.metricScale(fieldAspect); e.style.width = radius / fieldAspect * 2 + '%'; e.style.height = radius * 2 + '%'; }
      board.append(anchor); wait(900).then(() => anchor.remove());
    }
    async function projectile(from, to, team = '', hellfire = false) {
      if (!from || !to || stopped || reduced() || !ctx) return;
      const rect = board.getBoundingClientRect(), dx = (to.x - from.x) * rect.width / 100, dy = (to.y - from.y) * rect.height / 100;
      const length = Math.hypot(dx, dy) || 1, ux = dx / length, uy = dy / length;
      const palette = fxColors(team);
      let emitted = -1;
      await tween(Math.min(520, 230 + length * .35), progress => {
        const step = Math.floor(progress * 24); if (step === emitted) return; emitted = step;
        const travel = progress * (.65 + progress * .35);
        for (let i = 0; i < 5 && particles.length < 220; i++) {
          const spread = (Math.random() - .5) * 12, speed = 15 + Math.random() * 40, life = .18 + Math.random() * .24;
          particles.push({x: from.x * rect.width / 100 + dx * travel - uy * spread, y: from.y * rect.height / 100 + dy * travel + ux * spread,
            vx: ux * speed - uy * spread * 2, vy: uy * speed + ux * spread * 2, gravity: -5, size: (hellfire?2: .7) + Math.random() * (hellfire?3:1.8),
            color: palette[i % 3 ? 0 : 1], glow: hellfire?7:3, life, max: life});
        }
        if (!frame) { lastFrame = 0; frame = requestAnimationFrame(frameParticles); }
      });
    }
    function abilities(entity) {
      if(finaleCast)return ['move','cast','summon','soul-rupture'];
      if (!entity || ['house','barricade'].includes(entity.kind)) return [];
      if(entity.houseId)return ['move','leave'];
      if(entity.team==='civilian')return [...(trial||state.houses.length?['move']:[]),'hide',...(state.houses.some(h=>nearbyHouse(entity,h))?['enter']:[])];
      const base=entity.kind==='knight'?['move','strike','guard']:entity.kind==='wizard'?['move','cast','summon']:entity.kind==='archer'?['move','shoot']:['move','strike'];
      return [...base,...(core.availableSkills?.(state,entity)||[])];
    }
    function choiceRange() { if(finaleCast&&mode==='soul-rupture')return 1000;if(moveModes.includes(mode))return core.moveRange(state,actor(),mode);if(mode==='last-charge')return 1000;if(core.abilityRange)return core.abilityRange(state,mode,actor());return moveModes.includes(mode) ? core.moveRange(state,actor(),mode) : mode === 'strike' ? core.rules.strikeRange : ['cast','burn','snare'].includes(mode) ? core.rules.castRange : mode==='last-charge'?1000 : mode === 'summon' ? core.rules.summonRange : 0; }
    function updateRange() {
      range.hidden = true;
      updateAim();
    }
    function updateAim() {
      clearRisk();
      for(const node of tokenNodes.values())node.classList.remove('is-area-target');
      const hide = () => { movePreview=null; destination.hidden = true; aim.style.display = 'none'; cancelAnimationFrame(aimFrame); aimFrame = 0; outlineTarget(null); };
      const entity = actor();
      if ((busy&&!finaleCast) || stopped || previewClock?.paused || !entity || state.phase === 'ended' || ![...moveModes,...targetModes,'summon'].includes(mode) || !aimPoint) { hide(); return; }
      const rect = board.getBoundingClientRect();
      if (!rect.width || !rect.height) { hide(); return; }
      destination.hidden = true;
      const target = targetAtPoint(aimPoint, aimTarget, rect);
      const moveRequest = aimPoint;
      const reachable = mode === 'enter' ? target && core.planEnter(state,selected,target.id) : ['move','dash'].includes(mode) ? core.planMove(state, selected, moveRequest, movePreview,mode) : null;
      movePreview=reachable;
      const area=core.areaRadius(state,entity,mode);
      const point = area ? aimPoint : moveModes.includes(mode) ? reachable || target || moveRequest : target || aimPoint;
      const length = core.distance(entity, point, fieldAspect), radius = state.deployment && mode==='summon' ? length : mode==='strike'&&target ? core.abilityRange(state,mode,entity,target) : choiceRange();
      if (length < 1e-6 && !['strike','enter'].includes(mode)) { hide(); return; }
      const ratio = length ? Math.min(1, radius / length) : 1;
      const end = point;
      const action = ['move','dash'].includes(mode) ? { type: mode, actorId: selected, ...(reachable || moveRequest) } : mode === 'summon' ? { type: state.deployment?'deploy':mode, actorId: selected, x: point.x, y: point.y, targetId:target?.id } : { type: mode, actorId: selected, targetId: target?.id, ...(area?{x:point.x,y:point.y}:{}) };
      const result = finaleCast&&mode==='soul-rupture'?{ok:validTarget(target),error:validTarget(target)?'':'invalid-target'}:core.check(state, action);
      outlineTarget(targetModes.includes(mode)||mode==='summon'&&(state.necromancy&&!state.practice) ? target?.id : null, result.ok);
      aim.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
      aim.dataset.mode = mode==='soul-rupture'?'cast':mode; aim.dataset.valid = String(result.ok); aim.dataset.error = result.error || '';
      aim.dataset.aimState = target || mode === 'summon' ? result.ok ? 'valid' : 'invalid' : 'free';
      aim.dataset.capped = String(['move','dash'].includes(mode) ? !reachable || Math.hypot(reachable.x - moveRequest.x, reachable.y - moveRequest.y) > 1e-7 : ratio < 1);
      const start = { x: entity.x / 100 * rect.width, y: entity.y / 100 * rect.height }, finish = { x: end.x / 100 * rect.width, y: end.y / 100 * rect.height };
      if (Math.hypot(finish.x - start.x, finish.y - start.y) > .001) lastAimAngle = Math.atan2(finish.y - start.y, finish.x - start.x);
      else if (mode === 'strike') { finish.x = start.x + Math.cos(lastAimAngle); finish.y = start.y + Math.sin(lastAimAngle); }
      const legal = reachable || entity;
      aim.dataset.reachableX = String(legal.x / 100 * rect.width); aim.dataset.reachableY = String(legal.y / 100 * rect.height);
      const sourceDiameter = tokenNodes.get(entity.id)?.offsetWidth || 60;
      const route = moveModes.includes(mode) ? (reachable?.path || [entity,moveRequest]).map(p=>({x:p.x/100*rect.width,y:p.y/100*rect.height})) : null;
      const layout = aimGeometry.layout({ path:route, mode: moveModes.includes(mode)?'move':['summon','burn','snare','shoot','guard','bombard','soul-rupture'].includes(mode)?'cast':mode==='last-charge'?'strike':mode, start, end: finish, sourceRadius: sourceDiameter / 2,
        targetRadius: target && !['move','dash'].includes(mode) ? (tokenNodes.get(target.id)?.offsetWidth || 60) / 2 : 0,
        reachableDistance: (moveModes.includes(mode) ? reachable?.length || 0 : radius) * rect.height / 100 * core.metricScale(fieldAspect),
        unitSize: sourceDiameter });
      if (moveModes.includes(mode) && !result.ok) layout.footprints.forEach(foot => { foot.invalid = true; });
      if(trial&&moveModes.includes(mode)&&result.ok&&reachable){
        const risk=core.interceptionPreview(state,selected,reachable.path);
        if(risk){riskSpirits=(risk.contacts||[risk]).map(hit=>hit.interceptorId);for(const id of riskSpirits)tokenNodes.get(id)?.classList.add('is-intercept-threat');place(riskMarker,risk.at);riskMarker.hidden=riskNote.hidden=false;
          riskNote.textContent=risk.contacts?.length>1?t('На пути несколько духов. Щит принимает только один удар.','На шляху кілька духів. Щит приймає лише один удар.'):risk.protectedBy?(risk.lethal?t('Перехват: рыцарь примет смертельный удар.','Перехоплення: лицар прийме смертельний удар.'):t('Перехват: удар примет рыцарь.','Перехоплення: удар прийме лицар.')):risk.lethal?t('Перехват: житель погибнет на этом пути.','Перехоплення: житель загине на цьому шляху.'):risk.sheltered?t('Перехват: дух ударит с помехой.','Перехоплення: дух ударить із перешкодою.'):t('Перехват: дух ударит на этом пути.','Перехоплення: дух ударить на цьому шляху.');}
      }
      if (['cast','shoot','burn','snare','soul-rupture'].includes(mode) && !target) {
        destination.dataset.mode='cast'; destination.dataset.valid=String(ratio===1);
        destination.style.width=destination.style.height='18px';place(destination,point);destination.hidden=false;
      }
      if (mode === 'summon') {
        const spirit = state.entities.find(e => e.kind === 'minion');
        const diameter = tokenNodes.get(spirit?.id)?.offsetWidth || sourceDiameter;
        destination.dataset.mode = 'summon'; destination.dataset.valid = String(result.ok);
        destination.style.width = destination.style.height = diameter + 'px';
        place(destination, point); destination.hidden = false;
      }
      if(area){
        const diameter=area*2*rect.height/100*core.metricScale(fieldAspect);
        destination.dataset.mode='area';destination.dataset.valid=String(result.ok);destination.style.width=destination.style.height=diameter+'px';place(destination,point);destination.hidden=false;
        if(result.ok)for(const affected of core.areaTargets(state,action))tokenNodes.get(affected.id)?.classList.add('is-area-target');
      }
      paintAim(layout);
    }
    function scheduleAim() {
      // Coalesce high-rate pointer devices into one paint, without easing or a trailing loop.
      if (!aimFrame) aimFrame = requestAnimationFrame(() => { aimFrame = 0; updateAim(); });
    }
    function previewTarget(id) {
      if (![...targetModes,'summon'].includes(mode)) return;
      const target = core.findTarget(state,id);
      if (!target || target.id === selected) { aimTarget = null; aimPoint = null; updateAim(); return; }
      aimTarget = target.id; aimPoint = { x: target.x, y: target.y }; updateAim();
    }
    function raisable(entity) {return core.isRaisable(entity);}
    function validTarget(entity) { if(finaleCast)return !previewClock?.paused&&mode==='soul-rupture'&&entity?.id==='knight'&&active(entity);return !busy && !!mode && (targetModes.includes(mode)||mode==='summon'&&(state.necromancy&&!state.practice)) && (mode!=='last-charge'||entity.kind==='wizard') && core.check(state, { type: mode, actorId: selected, targetId: entity.id }).ok; }
    function opponentOfActor(entity) {
      const source = actor();
      return !!source && active(entity) && !entity.houseId && (entity.team === 'wizard') !== (source.team === 'wizard');
    }
    function targetAtPoint(point, exactId = null, rect = board.getBoundingClientRect()) {
      if (!targetModes.includes(mode)&&!(mode==='summon'&&(state.necromancy&&!state.practice))) return null;
      const candidate = entity => mode==='soul-rupture'?entity?.id==='knight'&&active(entity):mode==='bombard'?active(entity)&&entity.team==='wizard':mode==='summon'&&(state.necromancy&&!state.practice)?raisable(entity):mode==='enter' ? active(entity)&&entity.kind==='house' : mode==='burn'?active(entity)&&(['house','barricade'].includes(entity.kind)||opponentOfActor(entity)):mode==='guard'?active(entity)&&entity.team==='civilian'&&!entity.houseId:mode==='snare'?active(entity)&&entity.team==='civilian'&&!entity.houseId:mode==='last-charge'?active(entity)&&entity.kind==='wizard':opponentOfActor(entity);
      // A directly pointed figure always wins; never redirect an illegal target to its neighbour.
      if (exactId) { const entity = core.findTarget(state,exactId); return candidate(entity) ? entity : null; }
      if (!point || !rect.width || !rect.height) return null;
      let nearest = null, nearestDistance = Infinity;
      for (const entity of targets()) {
        if (!candidate(entity)) continue;
        const distance = Math.hypot((entity.x - point.x) * rect.width / 100, (entity.y - point.y) * rect.height / 100);
        const radius = Math.max(28, (tokenNodes.get(entity.id)?.offsetWidth || 60) / 2 + 14);
        if (distance <= radius && distance < nearestDistance) { nearest = entity; nearestDistance = distance; }
      }
      return nearest;
    }
    function tokenDecoration(node) {
      const pulse = svgNode('svg', 'zg-toy-token-self-pulse'), rim = svgNode('circle');
      pulse.setAttribute('viewBox', '0 0 100 100'); pulse.setAttribute('aria-hidden', 'true');
      rim.setAttribute('cx', '50'); rim.setAttribute('cy', '50'); rim.setAttribute('r', '47'); rim.setAttribute('pathLength', '100'); pulse.append(rim); node.append(pulse);
      const badges=make('span','zg-toy-token-statuses');node.append(badges);
      ['guard', 'hide', 'protected', ...(trial?['intercept']:[])].forEach(kind => {
        const badge = make('span', 'zg-toy-token-status'), icon = make('img');
        badge.dataset.kind = kind; badge.hidden = true; badge.setAttribute('aria-hidden', 'true');
        badge.title = kind === 'guard' ? t('Щит: принять один удар за выбранного жителя, пока он рядом. До следующего хода рыцаря.', 'Щит: прийняти один удар за обраного жителя, поки він поруч. До наступного ходу лицаря.') : kind === 'hide' ? t('Спрятался: атаки с помехой', 'Сховався: атаки з перешкодою') : t('Под защитой рыцаря', 'Під захистом лицаря');
        icon.src=kind==='intercept'?'assets/stories/esteros/toy-stage-v3/skill-intercept-v1.png':'assets/stories/esteros/toy-status-v1/'+kind+'.png';icon.alt='';icon.draggable=false;
        badge.append(icon); badges.append(badge);
      });
    }
    async function inspireMotion(event,snapshot){
      if(stopped)return;
      renderTokens(snapshot);cue('inspire-horn',{durationMs:1050});
      const source=snapshot.entities.find(e=>e.id===event.actorId),caster=tokenNodes.get(event.actorId);
      if(!source||!caster)return;
      const targets=(event.targetIds||[]).map(id=>snapshot.entities.find(e=>e.id===id)).filter(e=>e&&active(e));
      const nodes=[caster,...targets.map(e=>tokenNodes.get(e.id)).filter(Boolean)],motes=[],rings=[];
      nodes.forEach(n=>n.classList.add('is-inspired-cast'));
      if(!reduced()){
        const diameter=(event.radius||26)*2*board.getBoundingClientRect().height/100*core.metricScale(fieldAspect);
        for(let i=0;i<2;i++){const ring=make('span','zg-toy-inspire-wave');ring.style.width=ring.style.height=diameter+'px';place(ring,source);board.append(ring);rings.push(ring);}
        for(const target of targets.slice(0,12))for(let i=0;i<3;i++){const node=make('i','zg-toy-inspire-mote');node.setAttribute('aria-hidden','true');board.append(node);motes.push({node,target,index:i});}
        burst(source,'hope',18);
      }
      let received=false;
      try{await tween(reduced()?0:1050,p=>{
        rings.forEach((ring,i)=>{const q=Math.max(0,Math.min(1,(p-i*.13)/.8));ring.style.opacity=String(Math.sin(Math.PI*q)*.52);ring.style.transform='translate(-50%,-50%) scale('+(.12+.88*q)+')';});
        motes.forEach(({node,target,index})=>{const q=Math.max(0,Math.min(1,(p-index*.055)/.64)),travel=q*q*(3-2*q);place(node,{x:source.x+(target.x-source.x)*travel,y:source.y+(target.y-source.y)*travel-Math.sin(q*Math.PI)*(2+index*.65)});node.style.opacity=String(Math.sin(q*Math.PI));node.style.transform='translate(-50%,-50%) scale('+(1.1-q*.5)+')';});
        if(p>=.72&&!received){received=true;for(const target of targets)burst(target,'hope',7);}
      });}finally{nodes.forEach(n=>n.classList.remove('is-inspired-cast'));motes.forEach(m=>m.node.remove());rings.forEach(n=>n.remove());}
    }
    async function selfPulse(id, kind, snapshot) {
      const token = tokenNodes.get(id); if (!token || stopped) return;
      if (snapshot) renderTokens(snapshot);
      token.classList.add('is-self-activating'); if (kind === 'hide') token.classList.add('is-ducking');
      let emitted = -1;
      await tween(650, progress => {
        const step = Math.floor(progress * 12); if (step === emitted || reduced() || !ctx) return; emitted = step;
        const entity = displayedState.entities.find(e => e.id === id); if (!entity) return;
        const r = board.getBoundingClientRect(), angle = -Math.PI / 2 + progress * Math.PI * 1.7, radius = token.offsetWidth / 2 + 3;
        const life = .28 + Math.random() * .15;
        if (particles.length < 220) particles.push({ x: entity.x / 100 * r.width + Math.cos(angle) * radius, y: entity.y / 100 * r.height + Math.sin(angle) * radius,
          vx: Math.cos(angle) * 7, vy: Math.sin(angle) * 7 - 4, gravity: -4, size: .7 + Math.random() * .6, color: '#d7b575', glow: 3, life, max: life });
        if (!frame) { lastFrame = 0; frame = requestAnimationFrame(frameParticles); }
      });
      token.classList.remove('is-self-activating', 'is-ducking');
    }
    function paintHealth(node, hpValue, team) {
      const hp=node.querySelector('.zg-toy-token-health');
      const value=Math.max(0,Math.floor(hpValue)), signature=team+':'+value;
      if(hp.dataset.paint===signature)return;
      hp.dataset.paint=signature;hp.dataset.team=team;hp.replaceChildren();
      // Retain a hidden numeric fallback and the accessible token health label.
      hp.textContent=value+'/'+(node.dataset.maxHp || value);
      for(let i=0;i<value;i++){const heart=make('i','zg-toy-heart');heart.setAttribute('aria-hidden','true');hp.append(heart);}
    }
    function beginHealthLoss(id) {
      if(healthAnimations.has(id))return healthAnimations.get(id);
      const changes=pendingHealth.get(id), node=tokenNodes.get(id), change=changes?.shift();
      if(!change||!node)return Promise.resolve();
      if(!changes.length)pendingHealth.delete(id);
      const hp=node.querySelector('.zg-toy-token-health'), all=[...hp.querySelectorAll('.zg-toy-heart')];
      const count=Math.min(all.length,change.lost);
      if(!count||reduced()){if(count)cue('heart-split');paintHealth(node,change.hp,change.team);return Promise.resolve();}
      const lost=all.slice(-count);hp.dataset.breaking='true';
      const color=change.team==='wizard'?'violet':'red';
      const layers=lost.map(heart=>{
        heart.classList.add('is-breaking');
        return ['whole','split','scatter'].map(frame=>{
          const layer=make('span','zg-toy-heart-frame');layer.dataset.frame=frame;
          if(frame==='whole')layer.style.backgroundImage='url("'+HEALTH_ART+color+'-whole.png")';
          else HEALTH_PARTS[color][frame].forEach(([x,y,width,height],i)=>{
            const piece=make('span','zg-toy-heart-piece');piece.dataset.piece=String(i);
            Object.assign(piece.style,{left:(x/512*100)+'%',top:(y/512*100)+'%',width:(width/512*100)+'%',height:(height/512*100)+'%',backgroundImage:'url("'+HEALTH_ART+color+'-'+(frame==='split'?'half':'shard')+'-'+i+'.png")'});
            if(frame==='split')piece.style.transformOrigin=(i?'0%':'100%')+' 95%';
            layer.append(piece);
          });
          heart.append(layer);return layer;
        });
      });
      let splitSound=false, scatterSound=false;
      const unit=n=>Math.max(0,Math.min(1,n));
      const animation=tween(900,p=>{
        if(p>=.08&&!splitSound){splitSound=true;cue('heart-split');}
        if(p>=.43&&!scatterSound){scatterSound=true;cue('heart-scatter');}
        lost.forEach((heart,i)=>{
          const q=unit(p*1.12-i*.07), split=unit((q-.08)/.14), scatter=unit((q-.43)/.14), opening=unit((q-.08)/.43), flying=unit((q-.43)/.57);
          layers[i][0].style.opacity=String(1-split);layers[i][1].style.opacity=String(split*(1-scatter));layers[i][2].style.opacity=String(scatter);
          [...layers[i][1].children].forEach((piece,j)=>{
            const side=j?1:-1;
            piece.style.transform='translate('+(side*(opening*1.4-.9))+'px,'+(j*opening*.45)+'px) rotate('+(side*(opening*9-4))+'deg)';
          });
          [...layers[i][2].children].forEach((piece,j)=>{
            const [x,y,width,height]=HEALTH_PARTS[color].scatter[j], dx=(x+width/2-256)/256, dy=(y+height/2-280)/256;
            piece.style.transform='translate('+(dx*flying*6)+'px,'+(dy*flying*4+flying*flying*4)+'px) rotate('+(dx*flying*(14+j*3))+'deg)';
          });
          heart.style.opacity=String(1-unit((q-.68)/.32));
          heart.style.width=(HEART_SIZE*(1-unit((q-.84)/.16)))+'px';
        });
      }).then(()=>{
        delete hp.dataset.breaking;delete hp.dataset.paint;healthAnimations.delete(id);
        if(!stopped)paintHealth(node,change.hp,change.team);
      });
      healthAnimations.set(id,animation);return animation;
    }
    function showStatus(badge, visible) {
      if(badge.dataset.visible===String(visible))return;
      badge.dataset.visible=String(visible);
      const version=badge.visibilityVersion=(badge.visibilityVersion||0)+1;
      badge.classList.remove('is-expiring');
      if(visible){badge.hidden=false;return;}
      if(badge.dataset.kind==='guard'&&!badge.hidden&&!reduced()){
        badge.classList.add('is-expiring');
        wait(180).then(()=>{if(!stopped&&badge.visibilityVersion===version){badge.hidden=true;badge.classList.remove('is-expiring');}});
      }else badge.hidden=true;
    }
    const entranceNodes=new Map();
    function renderEntrances(snapshot) {
      const resident=core.findTarget(snapshot,selected);
      (snapshot.houses||[]).forEach(house=>{
        let button=entranceNodes.get(house.id);
        if(!button){
          button=make('button','zg-toy-house-enter');button.type='button';button.dataset.house=house.id;
          const icon=make('img');icon.src=HOUSE_ENTER_ART;icon.alt='';icon.draggable=false;button.append(icon);
          button.onclick=e=>{e.stopPropagation();runAction({type:'enter',actorId:selected,targetId:house.id});};
          button.title=t('Войти в домик','Увійти в будиночок');button.setAttribute('aria-label',button.title);entranceNodes.set(house.id,button);tokens.append(button);
        }
        const visible=!busy&&!stopped&&state.phase!=='ended'&&['','move','enter'].includes(mode)&&controlled(resident)&&nearbyHouse(resident,house,snapshot)&&core.check(state,{type:'enter',actorId:selected,targetId:house.id}).ok;
        button.hidden=!visible;button.disabled=!visible;place(button,house);
        button.style.marginLeft=((tokenNodes.get(house.id)?.offsetWidth||100)*.37)+'px';
        button.style.marginTop=((tokenNodes.get(house.id)?.offsetWidth||100)*.3)+'px';
      });
      entranceNodes.forEach((node,id)=>{if(!snapshot.houses?.some(h=>h.id===id)){node.remove();entranceNodes.delete(id);}});
    }
    // A zero-HP mount stays visible through its hit snapshot; the fall event ends the mounted pose.
    function mountedPortrait(entity) { return entity?.kind==='knight'&&!config.finale&&entity.mount?.status==='active'; }
    function renderPortrait(entity) {
      if(!entity)return;
      const mounted=mountedPortrait(entity),signature=entity.id+':'+(mounted?'mounted':'foot')+':'+!!entity.crownBroken;
      if(selectedPortrait===signature)return;
      portrait.replaceChildren(figure(entity.kind,mounted,entity.crownBroken));selectedPortrait=signature;
      portrait.classList.remove('is-switching');void portrait.offsetWidth;portrait.classList.add('is-switching');
    }
    function renderMount(node,entity) {
      let mount=node.querySelector('.zg-toy-mount');
      const mounted=mountedPortrait(entity);
      if(entity.kind==='knight'){
        const img=node.querySelector('.zg-toy-figure')?.querySelector('img'),src=mounted?UPGRADE_ART+'knight-mounted.png':'assets/stories/esteros/toy-stage-v2/knight.png';
        if(img&&node.dataset.mountedPortrait!==String(mounted)){img.src=src;node.dataset.mountedPortrait=String(mounted);}
      }
      if(!mounted){mount?.remove();node.classList.remove('is-mounted');return;}
      if(!mount){
        mount=make('span','zg-toy-mount');mount.append(make('span','zg-toy-mount-health'));node.append(mount);
      }
      node.classList.add('is-mounted');
      const hp=mount.querySelector('.zg-toy-mount-health');hp.replaceChildren();
      for(let i=0;i<entity.mount.maxHp;i++){const heart=make('i','zg-toy-heart');heart.classList.toggle('is-empty',i>=entity.mount.hp);hp.append(heart);}
      mount.setAttribute('aria-label',t('Лошадка: ','Коник: ')+entity.mount.hp+'/'+entity.mount.maxHp);
      mount.title=t('Лошадка принимает урон первой · два шага','Коник приймає шкоду першим · два кроки');
    }
    function renderBanner(node,entity,snapshot) {
      let banner=node.querySelector('.zg-toy-inspire-banner');
      const inspired=active(entity)&&(entity.kind==='knight'&&entity.inspiring||['archer','spearman'].includes(entity.kind)&&(core.damageOf?.(snapshot,entity)??entity.damage)>entity.damage);
      if(!inspired){banner?.remove();return;}
      if(!banner){banner=make('span','zg-toy-inspire-banner');const art=make('img');art.src='assets/stories/esteros/toy-inspire-v1/banner.png';art.alt='';art.draggable=false;banner.append(art);node.append(banner);}
      banner.dataset.commander=String(entity.kind==='knight');
      banner.title=entity.kind==='knight'?t('Воодушевляет защитников рядом','Надихає захисників поруч'):t('Воодушевление: +1 урон','Натхнення: +1 шкоди');
      banner.setAttribute('aria-label',banner.title);
    }
    function renderTokens(snapshot = state) {
      if(residentCry){const speaker=snapshot.entities.find(e=>e.id===residentCry.dataset.speaker);if(!active(speaker)||speaker.hp<=0||speaker.houseId||speaker.sheltered)clearResidentCry();else positionResidentCry(speaker,speaker.id);}
      snapshot.fieldAspect = fieldAspect; displayedState = snapshot;
      const fires=new Set(ambientFire?['ordinary']:[]);for(const h of snapshot.houses||[])if(h.burning&&active(h)||h.status==='ruined'&&(h.kind==='house'||h.burned))fires.add(h.fireKind||(h.burning?'hellfire':'ordinary'));
      if(snapshot.entities.some(e=>e.burning&&active(e)))fires.add('hellfire');audio?.setFire?.([...fires]);
      const rect = board.getBoundingClientRect(), unitPx = rect.height / 100 * core.metricScale(fieldAspect);
      if (unitPx > 0) snapshot.contactGap = state.contactGap = 2 / unitPx;
      (snapshot.props || []).forEach(prop=>{
        let node=propNodes.get(prop.id);
        if(!node){
          node=make('div','zg-toy-haystack');node.setAttribute('role','img');node.setAttribute('aria-label',t('Стог сена — препятствие','Стіг сіна — перешкода'));
          const img=make('img');img.src='assets/stories/esteros/toy-field-props-v1/haystack.png';img.alt='';img.draggable=false;node.append(img);tokens.append(node);propNodes.set(prop.id,node);
        }
        place(node,prop);node.style.width=((prop.visualSize||prop.bodyRadius*2.5)*unitPx)+'px';
        const image=node.querySelector('img');image.src=prop.image||'assets/stories/esteros/toy-field-props-v1/haystack.png';image.style.transform='rotate('+(prop.rotation||0)+'deg)';
        if(prop.kind!=='haystack'){node.style.transform='translate(-50%,-50%)';node.setAttribute('aria-label',t('Декорация','Декорація'));}
      });
      propNodes.forEach((node,id)=>{if(!snapshot.props?.some(p=>p.id===id)){node.remove();propNodes.delete(id);}});
      (snapshot.houses || []).forEach(house => {
        let node=tokenNodes.get(house.id);
        if(!node){
          node=make('button','zg-toy-stage-token zg-toy-house');node.type='button';node.dataset.entity=house.id;node.dataset.kind=house.kind;
          const img=make('img','zg-toy-house-art');img.src=house.kind==='barricade'?UPGRADE_ART+'barricade.png':HOUSE_ART;img.alt='';img.draggable=false;
          const ruin=make('img','zg-toy-house-ruin');ruin.src=house.kind==='barricade'?UPGRADE_ART+'barricade-ruined.png':HOUSE_RUIN_ART;ruin.alt='';ruin.draggable=false;
          node.append(img,ruin,make('span','zg-toy-token-health'));
          node.onclick=e=>{e.stopPropagation();tokenClick(house.id,e);};node.addEventListener('focus',()=>previewTarget(house.id));
          tokenNodes.set(house.id,node);tokens.append(node);
        }
        node.classList.toggle('is-barricade',house.kind==='barricade');
        if(house.visualSize)node.style.width=(house.visualSize*unitPx)+'px';
        node.style.setProperty('--house-rotation',(house.rotation||0)+'deg');
        if(unitPx>0){house.bodyRadius=(node.offsetWidth||100)*.38/unitPx;const logical=state.houses.find(h=>h.id===house.id);if(logical)logical.bodyRadius=house.bodyRadius;}
        syncFire(node,!!house.burning&&active(house)||house.status==='ruined'&&(house.kind==='house'||house.burned),house.fireKind||(house.burning?'hellfire':'ordinary'));
        place(node,house);node.dataset.status=house.status;node.dataset.burned=String(!!house.burned||house.kind==='house'&&house.status==='ruined');node.dataset.team='neutral';node.dataset.maxHp=String(house.maxHp);
        node.disabled=!active(house)||state.phase==='ended';node.classList.toggle('is-selected',selected===house.id);node.classList.toggle('is-targetable',mode==='burn'&&validTarget(house));
        const resident=core.occupant(snapshot,house);node.dataset.occupied=String(!!resident);
        const description=named(house)+' · '+house.hp+'/'+house.maxHp+(house.kind==='barricade'?'':' · '+(resident?t('Внутри: ','Усередині: ')+named(resident):t('Свободен','Вільний')));
        node.setAttribute('aria-label',description+(house.burning?' · '+t('Горит: −1 HP за раунд','Горить: −1 HP за раунд'):''));node.title=node.getAttribute('aria-label');
        const hp=node.querySelector('.zg-toy-token-health');if(!hp.dataset.breaking)paintHealth(node,house.hp,'neutral');hp.setAttribute('aria-hidden','true');
      });
      const protectingKnight=snapshot.entities.find(e=>e.id==='knight'&&active(e)&&e.guard);
      snapshot.entities.forEach(entity => {
        let node = tokenNodes.get(entity.id);
        if (!node) { node = make('button', 'zg-toy-stage-token'); node.type = 'button'; node.dataset.entity = entity.id; node.dataset.kind = entity.kind; node.append(figure(entity.kind), make('span', 'zg-toy-token-health')); tokenDecoration(node); node.onclick = e => { e.stopPropagation(); tokenClick(entity.id, e); }; node.addEventListener('focus', () => previewTarget(entity.id)); node.addEventListener('blur', () => { if (aimTarget === entity.id) { aimTarget = null; aimPoint = null; updateAim(); } }); tokenNodes.set(entity.id, node); tokens.append(node); }
        if(entity.kind==='wizard'&&entity.crownBroken){const img=node.querySelector('img');if(img&&!img.src.endsWith('wizard-wounded-v1.png'))img.src='assets/stories/esteros/toy-stage-v2/wizard-wounded-v1.png';}
        syncFire(node,entity.kind!=='knight'&&active(entity)&&!!entity.burning,'hellfire');
        node.dataset.team = entity.team;node.classList.toggle('is-in-house',!!entity.houseId);node.classList.toggle('is-raised',!!entity.raised);
        if (unitPx > 0) {
          entity.bodyRadius = (node.offsetWidth || 60) / (2 * unitPx);
          const logical = state.entities.find(e => e.id === entity.id); if (logical) logical.bodyRadius = entity.bodyRadius;
        }
        if (node.dataset.moving !== 'true') place(node, entity); node.dataset.team = entity.team; node.dataset.status = entity.status; node.classList.toggle('is-selected', entity.id === selected); node.classList.toggle('is-controlled', entity.id === selected && controlled(entity)); node.classList.toggle('is-friendly', controlled(entity)); node.classList.toggle('is-targetable', validTarget(entity)); node.classList.toggle('is-guarding', !!entity.guard); node.classList.toggle('is-sheltered', !!entity.sheltered); node.hidden = node.dataset.soulReleased==='true' || entity.status === 'unmanifested' || !!config.cinematicFinale && ['escaped','retreated'].includes(entity.status); node.disabled = (!active(entity)&&!(mode==='summon'&&(state.necromancy&&!state.practice)&&raisable(entity))) || state.phase === 'ended';node.classList.toggle('is-raisable',mode==='summon'&&(state.necromancy&&!state.practice)&&raisable(entity));
        node.setAttribute('aria-label', named(entity) + (entity.burning&&active(entity)?' · '+t('Горит: −1 HP за раунд','Горить: −1 HP за раунд'):'') + (entity.houseId ? ' · '+t('в домике','у будиночку') : '') + (entity.guard ? ' · ' + t('прикрывает выбранного жителя', 'прикриває обраного жителя') : '') + (entity.sheltered ? ' · ' + t('в укрытии', 'в укритті') : '') + (active(entity) ? ' · ' + t('здоровье', 'здоров’я') + ' ' + entity.hp + '/' + entity.maxHp : ' · ' + (entity.status === 'retreated' ? t('отступил', 'відступив') : entity.status === 'escaped' ? t('ушёл к деревне', 'пішов до села') : t('фигурка опрокинута', 'фігурку перекинуто'))));
        const targetError = ((['strike', 'shoot', 'cast','snare','last-charge'].includes(mode) && opponentOfActor(entity)||mode==='guard'&&entity.team==='civilian') || (mode==='summon'&&state.necromancy&&!state.practice&&raisable(entity))) ? core.check(state, { type: mode, actorId: selected, targetId: entity.id }).error : null; node.title = targetError ? explain(targetError, { type: mode, targetId: entity.id }) : validTarget(entity) ? (mode==='guard'?t('Прикрыть','Прикрити'):mode==='summon'?t('Поднять духа','Підняти духа'):mode==='snare'?t('Наложить путы','Накласти пута'):t('Атаковать', 'Атакувати')) : named(entity);
        if(entity.slowed){const slow=t('Тёмные путы: следующий шаг вдвое короче','Темні пута: наступний крок удвічі коротший');node.title+=' · '+slow;node.setAttribute('aria-label',node.getAttribute('aria-label')+' · '+slow);}
        if (entity.id === selected) node.setAttribute('aria-current', 'true'); else node.removeAttribute('aria-current');
        const protectedByKnight=!!(protectingKnight&&core.protects?.(snapshot,protectingKnight,entity));
        const effects={guard:entity.guard,hide:entity.sheltered,protected:protectedByKnight||entity.escapeShield,intercept:trial&&entity.kind==='minion'};
        node.querySelectorAll('.zg-toy-token-status').forEach(badge => { showStatus(badge,!!(active(entity)&&effects[badge.dataset.kind]));if(badge.dataset.kind==='intercept'){badge.classList.toggle('is-spent',core.controlled(snapshot,entity)&&(!busy||busySide==='player')&&!entity.reactionReady);badge.title=entity.reactionReady?t('Перехват готов: один выпад по проходящему противнику','Перехоплення готове: один випад по супротивнику, що проходить'):t('Перехват недоступен до следующего хода волшебника','Перехоплення недоступне до наступного ходу чарівника');} });
        const spent=trial&&!snapshot.practice&&(!busy||busySide==='player')&&snapshot.phase!=='ended'&&core.controlled(snapshot,entity)&&active(entity)&&!abilities(entity).some(type=>core.actionAvailable(snapshot,entity,type)&&hopeAffordable(snapshot,type,entity)&&!(type==='hide'&&entity.sheltered)&&!(type==='guard'&&entity.guard));
        node.dataset.actionSpent=String(spent);
        if(spent){const label=t('Ход завершён','Хід завершено');node.title+=' · '+label;node.setAttribute('aria-label',node.getAttribute('aria-label')+' · '+label);}
        if(active(entity)&&protectedByKnight)node.setAttribute('aria-label',node.getAttribute('aria-label')+' · '+t('рыцарь примет один удар за него','лицар прийме один удар за нього'));
        renderMount(node,entity);renderBanner(node,entity,snapshot);
        node.dataset.maxHp=String(entity.maxHp); const hp=node.querySelector('.zg-toy-token-health'); if(!hp.dataset.breaking)paintHealth(node,entity.hp,entity.team); hp.setAttribute('aria-hidden','true');
      });
      tokenNodes.forEach((node, id) => { if (!core.findTarget(snapshot,id)) { node.remove(); tokenNodes.delete(id); } });
      renderEntrances(snapshot);
      const saved = snapshot.entities.filter(e => e.team === 'civilian' && e.status === 'escaped').length, lost = snapshot.entities.filter(e => e.team === 'civilian' && e.status === 'fallen').length;
      status.textContent = t('Спаслись', 'Врятувалися') + ' ' + saved + '/' + (snapshot.initialResidents??3) + ' · ' + t('Погибли', 'Загинули') + ' ' + lost;
      const maximum=core.hopeMax(snapshot),regen = core.hopeRegen(snapshot);
      while(embers.children.length<maximum){const slot=make('i');slot.append(statIcon('hope'));embers.append(slot);}
      while(embers.children.length>maximum)embers.children[embers.children.length-1].remove();
      hope.setAttribute('aria-valuemax',String(maximum));
      hopeCount.textContent = String(snapshot.combatHope).replace('.',',') + '/' + maximum; hopeRegen.textContent = '+' + String(regen).replace('.',',') + t(' от жителей за раунд', ' від жителів за раунд'); hopeRegen.title = t('По 1 надежде от каждого живого жителя, который ещё на поле.', 'По 1 надії від кожного живого жителя, який ще на полі.');
      status.hidden=!!config.cinematicFinale;hopeRegen.hidden=!!config.cinematicFinale;exit.hidden=!!config.cinematicFinale;
      if (state.practice) { status.textContent = t('Тест анимаций · обе стороны', 'Тест анімацій · обидва боки'); hopeRegen.textContent = t('Не расходуется', 'Не витрачається'); hopeRegen.title = hopeRegen.textContent; }
      renderUnitStats(core.findTarget(snapshot,selected));renderPortrait(core.findTarget(snapshot,selected));
      hope.setAttribute('aria-valuetext', snapshot.combatHope+t(' из ',' із ')+maximum+(config.cinematicFinale?'':t('; восстановление ', '; відновлення ')+regen+t(' за раунд',' за раунд')));
      hope.setAttribute('aria-valuenow', String(snapshot.combatHope)); hope.dataset.lastHope=String(snapshot.combatHope>0&&snapshot.combatHope<=1);
      const intensity=Math.max(0,Math.min(1,(maximum-snapshot.combatHope)/(maximum-1)));
      embers.style.setProperty('--hope-glow',(4+intensity*12)+'px');
      embers.style.setProperty('--hope-brightness',String(1.08+intensity*.75));
      [...embers.children].forEach((el,i)=>{
        const fill=Math.max(0,Math.min(1,snapshot.combatHope-i));
        el.classList.toggle('is-lit',fill>0);
      });
    }
    function defaultHint() {
      if(finaleCast)return mode==='soul-rupture'?t('Нажми на рыцаря.','Натисни на лицаря.'):t('Выбери «Разрыв души».','Обери «Розрив душі».');
      if (state.phase === 'ended') return '';
      if(state.finaleReady&&!busy)return t('Жители ушли. Выбери «Последний выпад» и укажи волшебника.','Жителі пішли. Обери «Останній випад» і вкажи чарівника.');
      if (busy) return busySide === 'retreat' ? t('Рыцарь отступает.', 'Лицар відступає.') : busySide === 'opening' ? openingCaption() + '…' : busySide === 'opponent' ? t('Сейчас ход соперника.', 'Зараз хід супротивника.') : t('Фигурка действует.', 'Фігурка діє.');
      if(core.areaRadius(state,actor(),mode))return t('Выбери круг. Подсвеченные фигурки попадут под действие.','Обери коло. Підсвічені фігурки потраплять під дію.');
      if(mode==='guard')return t('Прикрой отставшего: рядом с рыцарем он перестанет мешкать.','Прикрий відсталого: поруч із лицарем він перестане баритися.');
      if(mode==='summon'&&state.necromancy&&!state.practice)return t('Выбери погибшего жителя или защитника в пределах призыва.','Обери загиблого жителя або захисника в межах поклику.');
      if(mode==='burn')return t('Выбери цель для адского пламени.','Обери ціль для пекельного полум’я.');
      if(extraSkills.has(mode))return skillDefinitions[mode][1];
      if(trial&&viewed()?.houseExitStep&&viewed().actionsLeft<=0)return t('Выход прикрыт. Доступен короткий бесплатный шаг.','Вихід прикрито. Доступний короткий безкоштовний крок.');
      if(state.meadow && !mode && controlled(actor()))return '';
      if(viewed()?.kind==='house')return t('Один житель может спрятаться внутри. Домик принимает урон, пока не разрушен.','Один житель може сховатися всередині. Будиночок приймає шкоду, поки не зруйнований.');
      if(viewed()?.houseId)return t('Житель в домике. Выбери «Шаг» для выхода в нужную сторону или «Выйти».','Житель у будиночку. Обери «Крок» для виходу в потрібний бік або «Вийти».');
      if(mode==='enter')return t('Выбери свободный домик в пределах шага. По дороге возможен перехват.','Обери вільний будиночок у межах кроку. Дорогою можливе перехоплення.');
      if(trial){
        const entity=viewed();
        if(!controlled(entity))return t('Способности соперника — для просмотра.','Здібності супротивника — для перегляду.');
        if(!state.practice&&!abilities(entity).some(type=>core.actionAvailable(state,entity,type)))return errorMessages.ap;
        if(mode==='move')return entity.team==='civilian'?t('Укажи путь к левому выходу. Предупреждение покажет перехват.','Вкажи шлях до лівого виходу. Попередження покаже перехоплення.'):t('Шаг выбран. Остальные фигурки сохранят свои действия.','Крок обрано. Інші фігурки збережуть свої дії.');
        if(entity.team==='civilian')return state.houses.length?t('Иди к выходу, укройся на месте или спрячься в домике.','Іди до виходу, сховайся на місці або в будиночку.'):t('Иди к левому выходу или укройся на этот ход. Перед шагом проверь перехват.','Іди до лівого виходу або сховайся на цей хід. Перед кроком перевір перехоплення.');
        if(entity.kind==='minion')return entity.reactionReady?t('Перехват готов. Обычный удар не расходует его заряд.','Перехоплення готове. Звичайний удар не витрачає його заряд.'):t('Перехват восстановится в начале следующего хода волшебника.','Перехоплення відновиться на початку наступного ходу чарівника.');
      }
      if (state.practice && !mode) return t('Выбирай любую фигурку. Действия без лимита, цели не погибают.', 'Обирай будь-яку фігурку. Дії без ліміту, цілі не гинуть.');
      if (viewed()?.team === 'civilian') return viewed().sheltered ? t('В укрытии. Следующая атака с помехой.', 'В укритті. Наступна атака з перешкодою.') : controlled(viewed()) ? t('Укрой жителя. После хода он отступит сам.', 'Укрий жителя. Після ходу він відступить сам.') : t('Укрытием управляет сторона рыцаря.', 'Укриттям керує бік лицаря.');
      if (!controlled(viewed())) return t('Способности только для просмотра.', 'Здібності лише для перегляду.');
      if (!state.ap) return t('Действия закончились.', 'Дії скінчилися.');
      if (mode === 'move') return t('Шаг выбран. Укажи место.', 'Крок обрано. Вкажи місце.');
      if (mode === 'summon') return t('Укажи место призыва.', 'Вкажи місце поклику.');
      if (mode === 'cast' || mode === 'strike' || mode === 'shoot') {
        const count = targets().filter(validTarget).length;
        if (count) return t('Нажми на подсвеченную цель.', 'Натисни на підсвічену ціль.');
        return mode === 'strike' ? t('Никого в пределах удара. Сначала подойди ближе.', 'Нікого в межах удару. Спершу підійди ближче.') : t('Цели слишком далеко. Сначала подойди ближе.', 'Цілі надто далеко. Спершу підійди ближче.');
      }
      if (viewed()?.kind === 'knight') {
        const danger = core.threats(state).find(p => ['cast', 'strike'].includes(p.kind) && !p.intercepted);
        if (danger) return danger.sheltered ? t('Житель укрылся, но удар всё ещё может попасть.', 'Житель сховався, але удар усе ще може влучити.') : danger.kind === 'cast' ? t('Волшебник целится в жителя. Прикрой его или отправь в укрытие.', 'Чарівник цілиться в жителя. Прикрий його або відправ в укриття.') : t('Дух готовится убить жителя. Уничтожь духа или прикрой жителя.', 'Дух готується вбити жителя. Знищ духа або прикрий жителя.');
        if (viewed().guard) return t('Рыцарь примет один удар по жителю в пределах щита.', 'Лицар прийме один удар по жителю в межах щита.');
      }
      if (viewed()?.kind === 'knight' && state.combatHope < core.hopeCost('strike', viewed())) return hopeUnavailable('strike', viewed());
      if(viewed()?.kind==='archer')return t('Выбери «Навесной выстрел» и духа или волшебника в пределах дальности.','Обери «Навісний постріл» і духа або чарівника в межах дальності.');
      if(viewed()?.kind==='spearman')return t('Подойди на расстояние копья. Выпад наносит 2 урона.','Підійди на відстань списа. Випад завдає 2 шкоди.');
      if (viewed()?.kind === 'knight') return state.entities.some(target => core.check(state, { type: 'strike', actorId: selected, targetId: target.id }).ok) ? t('Дух рядом. Выбери «Удар».', 'Дух поруч. Обери «Удар».') : t('Подойди к духу, затем выбери «Удар».', 'Підійди до духа, потім обери «Удар».');
      return viewed()?.kind === 'wizard' ? t('Подойди на дистанцию нити и атакуй жителей. Щит примет только один удар.', 'Підійди на відстань нитки й атакуй жителів. Щит прийме лише один удар.') : t('Перехвати бегущих жителей. Шаг и удар — два действия.', 'Перехопи жителів, що тікають. Крок та удар — дві дії.');
    }
    function openingCaption(){return Array.isArray(state.arrivals)?t('Перед боем','Перед боєм'):t('На поляне','На галявині');}
    function turnCaption() { if (state.phase === 'ended' && !busy) return t('Сцена завершена', 'Сцену завершено'); if (busy && busySide === 'retreat') return t('Отступление', 'Відступ'); if (busy && busySide === 'opening') return openingCaption(); return busy && busySide === 'opponent' ? t('Ход соперника', 'Хід супротивника') : t('Твой ход', 'Твій хід') + ' · ' + state.turn; }
    let testFinishing=false,resolvingState=null,testFinalePrelude=config.finaleTestEntry==='charge';
    function completeTestStage(){
      if(!config.testControls||stopped||testFinishing||state.phase==='ended'||state.finale)return false;
      // Logic already computed the active turn; retain its casualties, but never wait for its visuals.
      const latest=resolvingState||state;
      const result=latest.phase==='ended'?{state:latest}:core.completeStageForTest(latest);
      if(result.error)return false;
      testFinishing=true;closeReadyPanel();audio?.stopEffects?.();
      state=result.state;displayedState=state;busy=false;activeSkill=null;
      renderTurnButton();showOutcome();return true;
    }
    function renderTurnButton() {
      if(config.testControls)config.onTestControls?.({complete:completeTestStage,enabled:!stopped&&!testFinishing&&state.phase!=='ended'&&!state.finale});
      turn.textContent = state.phase === 'ended' && !busy ? t('Сцена завершена', 'Сцену завершено') : busy ? busySide === 'retreat' ? t('Отступление…', 'Відступ…') : busySide === 'opening' ? openingCaption() + '…' : busySide === 'opponent' ? t('Ход соперника', 'Хід супротивника') : t('Действие…', 'Дія…') : controlled(viewed()) ? t('Завершить ход', 'Завершити хід') : t('Завершить свой ход', 'Завершити свій хід');
      if (state.practice && !busy) turn.textContent = trial?t('Сбросить перехваты','Скинути перехоплення'):t('Снять защиту', 'Зняти захист');
      turn.setAttribute('aria-label', turn.textContent + ' · ' + words[role][uk ? 1 : 0]); turn.disabled = busy || state.phase === 'ended';
      const ready=busy?[]:(w.ZargotaToyTurnReadiness?.ready(state,core)||[]);
      readyNote.hidden=!ready.length;readyNote.textContent=t('Ещё могут действовать: ','Ще можуть діяти: ')+ready.length;
      if(!ready.length)closeReadyPanel();
    }
    function closeReadyPanel(){readyPanel.hidden=true;readyNote.setAttribute('aria-expanded','false');}
    function showReadyPanel(){
      const ready=w.ZargotaToyTurnReadiness?.ready(state,core)||[];
      if(!ready.length||busy)return false;
      readyPanel.replaceChildren(make('strong','',t('У них остались действия','У них лишилися дії')));
      const list=make('div','zg-toy-ready-list');
      ready.forEach(item=>{
        const entity=state.entities.find(e=>e.id===item.id),button=make('button','zg-toy-ready-unit'),copy=make('span');button.type='button';
        copy.append(make('b','',named(entity)),make('small','',item.actions.map(type=>skillDefinitions[type][0]).join(' · ')));
        button.append(figure(entity.kind),copy);button.onclick=()=>{closeReadyPanel();selected=item.id;mode='';keyAim=null;aimPoint=null;aimTarget=null;destination.hidden=true;renderControls();tokenNodes.get(item.id)?.focus({preventScroll:true});};list.append(button);
      });
      const skip=make('button','zg-toy-ready-skip',t('Всё равно завершить ход','Усе одно завершити хід'));skip.type='button';skip.onclick=finishTurn;
      readyPanel.append(list,skip);readyPanel.hidden=false;readyNote.setAttribute('aria-expanded','true');return true;
    }
    readyNote.onclick=()=>{if(readyPanel.hidden)showReadyPanel();else closeReadyPanel();};
    function renderControls(message) {
      const skillScroll=skills.scrollLeft;
      closeReadyPanel();
      abilityPopover?.hide();
      const revealFinale=state.finaleReady&&role==='knight'&&!busy&&!finaleHintShown;
      if(revealFinale){finaleHintShown=true;selected='knight';mode='';aimPoint=null;aimTarget=null;keyAim=null;}
      deploymentArea.hidden=true;
      if(state.deployment){const b=state.meadow.deploymentBounds;Object.assign(deploymentArea.style,{left:b.left+'%',top:b.top+'%',width:(b.right-b.left)+'%',height:(b.bottom-b.top)+'%'});}
      openingNote.hidden=true;
      openingNote.textContent=state.deployment?t('Отрежь путь к деревне · размести двух духов','Відріж шлях до села · розмісти двох духів'):role==='knight'?t('Освободи путь слева. Прикрой жителя перед опасным шагом.','Звільни шлях ліворуч. Прикрий жителя перед небезпечним кроком.'):t('Духи перехватывают бегущих. Волшебник атакует нитью.','Духи перехоплюють утікачів. Чарівник атакує ниткою.');
      const entity = viewed(); panel.dataset.mode = mode==='soul-rupture'?'cast':mode; panel.dataset.selectedTeam = entity?.team || ''; panel.dataset.inspecting = String(!controlled(entity)); panel.classList.toggle('is-busy', busy); panel.classList.toggle('is-ended', state.phase === 'ended');
      label.textContent = entity?.kind === 'mother' ? t('Жительница', 'Жителька') : named(entity);
      const outcomeCaption = entity?.status === 'retreated' ? t('Отступил', 'Відступив') : entity?.status === 'fallen' ? t('Фигурка опрокинута', 'Фігурку перекинуто') : entity?.status === 'escaped' ? t('Ушёл к деревне', 'Пішов до села') : '';
      unitCaption.textContent = outcomeCaption || (entity?.team === 'civilian' ? controlled(entity) ? t('Твоя сторона', 'Твій бік') : t('Сторона рыцаря', 'Бік лицаря') : controlled(entity) ? t('Твоя фигурка', 'Твоя фігурка') : t('Фигурка соперника', 'Фігурка супротивника')); unitCaption.hidden = false; if(entity?.kind==='barricade')unitCaption.textContent=t('Преграда','Перешкода'); if(entity?.kind==='house')unitCaption.textContent=t('Укрытие · один житель','Укриття · один житель'); if (state.practice) unitCaption.textContent = t('Тестовая фигурка', 'Тестова фігурка');
      [...pips.querySelectorAll('i')].forEach((pip, i) => pip.classList.toggle('is-lit', i < state.ap && !busy)); pips.querySelector('span').textContent = turnCaption(); pips.setAttribute('aria-label', state.ap + ' ' + (state.ap === 1 ? t('действие из двух', 'дія з двох') : state.ap === 0 ? t('действий из двух', 'дій з двох') : t('действия из двух', 'дії з двох')));
      renderPortrait(entity);
      if (state.practice) { pips.querySelector('span').textContent = t('∞ Без лимитов', '∞ Без лімітів'); pips.setAttribute('aria-label', t('Без лимитов', 'Без лімітів')); }
      if(trial&&!state.practice&&entity){
        const remaining=['house','barricade'].includes(entity.kind)?named(entity):entity.team==='civilian'?t('Действие: ','Дія: ')+entity.actionsLeft+(entity.houseExitStep?t(' · Короткий шаг бесплатно',' · Короткий крок безкоштовно'):''):t('Шаг: ','Крок: ')+entity.movesLeft+t(' · Способность: ',' · Здібність: ')+entity.actionsLeft+(entity.kind==='wizard'&&state.upgrades?.wizard?.includes('doublecast')?t(' · Нить: ',' · Нитка: ')+Math.max(0,2-(entity.castsThisTurn||0)):'')+(entity.kind==='knight'&&state.upgrades?.knight?.includes('double-strike')?t(' · Удары: ',' · Удари: ')+Math.max(0,2-(entity.strikesThisTurn||0)):'');
        pips.querySelector('span').textContent=busy?turnCaption():remaining;pips.setAttribute('aria-label',remaining);
        [...pips.querySelectorAll('i')].forEach((pip,i)=>{pip.hidden=['house','barricade'].includes(entity.kind)||i===1&&entity.team==='civilian';pip.classList.toggle('is-lit',!busy&&(entity.team==='civilian'?entity.actionsLeft||Number(!!entity.houseExitStep):i===0?entity.movesLeft:entity.actionsLeft)>0);});
      }
      if(finaleCast){pips.querySelector('span').textContent=t('Шаг: 0 · Способность: 1','Крок: 0 · Здібність: 1');[...pips.querySelectorAll('i')].forEach((pip,i)=>pip.classList.toggle('is-lit',i===1));}
      hint.textContent = message || defaultHint();footer.classList.toggle('has-extra-skills',abilities(entity).length>3); skills.replaceChildren();
      abilities(entity).forEach((type, i) => {
        const def = type==='strike'&&entity.kind==='spearman'?[t('Выпад копьём','Випад списом'),t('1 действие · 2 урона на расстоянии копья. Надежду не расходует.','1 дія · 2 шкоди на відстані списа. Не витрачає надії.')]:skillDefinitions[type].slice(), button = make('button', 'zg-toy-stage-skill'), art = make('span', 'zg-toy-stage-skill-art'), img = make('img'), tooltip = make('span', 'zg-toy-stage-skill-tooltip', def[1]);
        if(core.areaRadius(state,entity,type))def[1]+=t(' Действует по выбранному кругу.',' Діє по вибраному колу.');
        button.type = 'button'; button.dataset.action = type; button.setAttribute('aria-label', def[0] + '. ' + def[1]); button.setAttribute('aria-keyshortcuts', String(i + 1)); button.setAttribute('aria-pressed', String(mode === type)); button.disabled = !canAct(type);
        const unavailable = finaleCast?(type==='soul-rupture'?'':t('Сейчас доступен только «Разрыв души».','Зараз доступний лише «Розрив душі».')):state.phase === 'ended' && !busy ? t('Сцена завершена.', 'Сцену завершено.') : busy ? defaultHint() : !controlled(entity) ? t('Фигурка соперника. Можно только посмотреть способности.', 'Фігурка супротивника. Можна лише переглянути здібності.') : !state.practice && type === 'hide' && entity.sheltered ? t('Этот житель уже в укрытии.', 'Цей житель уже в укритті.') : !core.actionAvailable(state,entity,type) ? abilitySpent(type,entity)?spentSkillText(type):errorMessages.ap : !hopeAffordable(state,type,entity) ? hopeUnavailable(type, entity) : '';
        const detail = unavailable || (trial&&type==='move'&&entity.houseExitStep&&entity.actionsLeft<=0?t('Короткий бесплатный шаг после выхода под прикрытием. Доступен только в этом ходу.','Короткий безкоштовний крок після виходу під прикриттям. Доступний лише в цьому ході.'):type==='cast'&&state.upgrades?.wizard?.includes('doublecast')?t('Тёмная нить: осталось атак ','Темна нитка: лишилося атак ')+Math.max(0,2-(entity.castsThisTurn||0)): state.deployment&&type==='summon'?t('Два первых духа — без затрат. Можно пропустить и действовать иначе.','Два перших духи — без витрат. Можна пропустити й діяти інакше.'):trial&&type==='strike'&&entity.kind==='minion'?t('Удар по цели рядом. Не расходует заряд пассивного Перехвата.','Удар по цілі поруч. Не витрачає заряд пасивного Перехоплення.'):type === 'strike' && entity.kind === 'knight' ? t('1 способность · удар по духу рядом. При численном перевесе бойцов можно ударить и волшебника. Надежду не расходует.', '1 здібність · удар по духу поруч. За чисельної переваги бійців можна вдарити й чарівника. Надію не витрачає.') : def[1]);
        button.classList.toggle('is-activating', activeSkill?.id === selected && activeSkill.type === type);
        button.classList.toggle('is-unaffordable', controlled(entity) && !hopeAffordable(state,type,entity));
        tooltip.textContent = detail; button.title = detail; button.dataset.skillDescription=(unavailable?def[1]:detail)+(core.areaRadius(state,entity,type)?t(' Действует по области.',' Діє по області.'):'');button.dataset.skillStatus=unavailable||'';button.setAttribute('aria-label', def[0] + '. ' + detail);
        const shortcut=make('kbd','zg-toy-skill-shortcut',String(i+1));shortcut.setAttribute('aria-hidden','true');button.append(shortcut);
        const knightArt=entity.kind==='knight' ? (['inspire','sweep'].includes(type)?type:['dash','last-charge'].includes(type)?'dash':type==='strike'&&state.upgrades?.knight?.includes('double-strike')?'double-strike':type==='move'&&core.mounted(entity)?'horse':null) : null;
        const finalUpgradeArt=entity.kind==='knight'&&['bombard','renewal'].includes(type)?'assets/stories/esteros/toy-upgrades-v3/'+type+'.jpg':null;
        if(extraSkills.has(type)&&type!=='burn'&&!knightArt&&!finalUpgradeArt){button.classList.add('is-text-skill');button.append(make('span','zg-toy-stage-skill-caption',def[0]),make('span','zg-toy-stage-skill-description',def[1]),abilityCosts(type,entity),tooltip);button.onclick=()=>selectAbility(type);skills.append(button);return;}
        img.src = (type==='soul-rupture'?'assets/stories/esteros/toy-finale-film-v1/soul-rupture.png':null)||finalUpgradeArt|| (knightArt?'assets/stories/esteros/toy-knight-abilities-v1/'+knightArt+'.jpg':type==='burn'?'assets/stories/esteros/toy-upgrades-v2/hellfire.png':type==='shoot'?DEFENDER_ART+'archer.png':type==='strike'&&entity.kind==='spearman'?DEFENDER_ART+'spearman.png':type==='enter'?HOUSE_ENTER_ART:'assets/stories/esteros/toy-stage-' + (type === 'hide' ? 'v4' : 'v3') + '/skill-' + (type==='leave'?'move':type) + '.png'); img.alt = ''; img.draggable = false; tooltip.setAttribute('aria-hidden', 'true');
        art.append(img); button.append(art, make('span', 'zg-toy-stage-skill-caption', def[0]), abilityCosts(type, entity), tooltip); button.onclick = () => selectAbility(type); skills.append(button);
      });
      if(trial&&entity?.kind==='minion'){
        const passive=make('div','zg-toy-stage-skill zg-toy-passive-card'),art=make('span','zg-toy-stage-skill-art'),img=make('img');
        const description=t('Автоматический удар при движении рядом с духом. Один перехват за раунд, отдельно от обычной атаки. Восстанавливается в начале хода волшебника.','Автоматичний удар під час руху поруч із духом. Одне перехоплення за раунд, окремо від звичайної атаки. Відновлюється на початку ходу чарівника.');
        const status=entity.reactionReady?t('Готово','Готове'):t('Восстановится в ход волшебника','Відновиться в хід чарівника');
        passive.tabIndex=0;passive.setAttribute('role','group');passive.setAttribute('aria-label',t('Пассивная способность. ','Пасивна здібність. ')+description+' '+status);
        passive.dataset.skillDescription=description;passive.dataset.skillStatus=status;passive.title=description;
        passive.classList.toggle('is-passive-spent',!entity.reactionReady);
        img.src='assets/stories/esteros/toy-stage-v3/skill-intercept-v1.png';img.alt='';img.draggable=false;art.append(img);
        passive.append(art,make('span','zg-toy-passive-label',t('Пассивная способность','Пасивна здібність')),make('span','zg-toy-stage-skill-caption',t('Перехват','Перехоплення')),make('span','zg-toy-passive-status',status));skills.append(passive);
      }
      abilityPopover?.refresh();renderTurnButton(); updateRange(); renderTokens(busy ? displayedState : state);
      skills.scrollLeft=skillScroll;
      if(revealFinale){const card=[...skills.children].find(el=>el.dataset.action==='last-charge');if(card){card.classList.add('is-intro-hint');card.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:reduced()?'auto':'smooth'});wait(1900).then(()=>card.classList.remove('is-intro-hint'));}}
    }
    function explain(error, action = {}) { const e = String(error || ''); if(e==='no-defenders')return t('Рядом нет лучников или копейщиков.','Поруч немає лучників або списників.'); if(e==='out-of-range'&&action.type==='summon')return t('Тело слишком далеко. Подойди ближе к нему.','Тіло надто далеко. Підійди ближче до нього.'); if(e==='corpse-required')return t('Выбери тело погибшего человека. Кто его убил — неважно. Павшую нежить и уже использованные тела поднять нельзя.','Обери тіло загиблої людини. Хто її вбив — байдуже. Полеглу нежить і вже використані тіла підняти не можна.'); if(e==='skill-used')return t('Эта способность уже использована на этапе.','Цю здібність уже використано на етапі.');if(e==='skill-locked')return t('Сначала выбери это улучшение между этапами.','Спершу обери це поліпшення між етапами.');if(e==='finale-not-ready')return t('Сначала выведи оставшихся жителей.','Спершу виведи решту жителів.'); if(e.startsWith('deployment-'))return e==='deployment-spacing'?t('Разведи духов дальше друг от друга.','Розведи духів далі один від одного.'):e==='deployment-near'?t('Оставь жителю место для первого решения.','Залиш жителю місце для першого рішення.'):t('Здесь духа поставить нельзя. Выбери свободное место на пути отхода слева.','Тут духа поставити не можна. Обери вільне місце на шляху відступу ліворуч.'); if(e==='house-occupied')return t('В домике уже есть житель. Выбери другой.','У будиночку вже є житель. Обери інший.'); if(e==='house-unreachable')return t('За один шаг до домика не добраться. Сначала подойди.','За один крок до будиночка не дістатися. Спершу підійди.'); if(e==='inside-house')return t('Житель внутри. Сначала нужно разрушить домик.','Житель усередині. Спочатку треба зруйнувати будиночок.'); if (e === 'insufficient-hope') return hopeUnavailable(action.type); if (e === 'already-sheltered') return t('Этот житель уже в укрытии.', 'Цей житель уже в укритті.'); if(e==='invalid-target'&&action.type==='guard')return t('Выбери одного жителя рядом вне домика.','Обери одного жителя поруч поза будиночком.'); if (e === 'invalid-target' && actor()?.kind === 'knight') return t('Рыцарь атакует духов, а жителей прикрывает. Волшебника он не атакует.', 'Лицар атакує духів, а жителів прикриває. Чарівника він не атакує.'); if (e === 'out-of-range' && ['strike','shoot','cast','burn','snare','last-charge'].includes(action.type)) return t('Цель слишком далеко. Сначала подойди ближе.', 'Ціль надто далеко. Спершу підійди ближче.'); if (e === 'path-blocked') return t('Путь перекрыт фигуркой или препятствием. Выбери обход.', 'Шлях перекрито фігуркою або перешкодою. Обери обхід.'); if (e === 'out-of-bounds') return t('Поставь фигурку ближе к середине поля.', 'Постав фігурку ближче до середини поля.'); if (e === 'already-guarding') return t('Щит уже прикрывает выбранного жителя.', 'Щит уже прикриває обраного жителя.'); if (/range|far/.test(e)) return errorMessages.range; if (/occup|collision|space/.test(e)) return errorMessages.occupied; if (/ap|action|cost/.test(e)) return errorMessages.ap; if (/limit|summon/.test(e)) return errorMessages.summon; return errorMessages.target; }
    function selectAbility(type) {
      if (!canAct(type)) { if (!busy && controlled(actor()) && state.phase !== 'ended' && !hopeAffordable(state,type,actor())) renderControls(hopeUnavailable(type)); return; } audio?.unlock();cue('select',{durationMs:120}); if (['hide','leave','rally','inspire','sweep','renewal'].includes(type)) { runAction({ type, actorId: selected }); return; } mode = mode === type ? '' : type; aimPoint = null; aimTarget = null; keyAim = actor() ? { x: actor().x, y: actor().y } : null; destination.hidden = true; if(finaleCast)panel.dataset.finaleBeat=mode?'select-knight':'choose-rupture'; renderControls(); board.focus({ preventScroll: true }); updateAim(); }
    function tokenClick(id, event = null) {
      if(finaleCast){if(!stopped&&!previewClock?.paused&&id==='knight'&&mode==='soul-rupture')finaleCast.finish(true);return;}
      if (stopped || state.phase === 'ended') return; audio?.unlock(); const entity = core.findTarget(busy ? displayedState : state,id); if(!busy&&core.areaRadius(state,actor(),mode)){const rect=board.getBoundingClientRect(),pointer=event?.detail!==0&&Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY);if(pointer)pointAction((event.clientX-rect.left)/rect.width*100,(event.clientY-rect.top)/rect.height*100);else runAction({type:mode,actorId:selected,x:entity.x,y:entity.y});return;} if(!busy&&mode==='summon'&&(state.necromancy&&!state.practice)&&raisable(entity)){runAction({type:'summon',actorId:selected,targetId:id});return;} if (!active(entity)) return;
      if(!busy&&mode==='guard'&&entity.team==='civilian'){runAction({type:'guard',actorId:selected,targetId:id});return;}
      if(!busy&&entity.kind==='house'&&actor()?.team==='civilian'&&['enter','move'].includes(mode)&&nearbyHouse(actor(),entity)){runAction({type:'enter',actorId:selected,targetId:id});return;}
      if(!busy&&entity.kind==='house'&&mode==='enter'){renderControls(t('Сначала подойди к свободному домику.','Спершу підійди до вільного будиночка.'));return;}
      if(!busy&&['strike','cast','burn'].includes(mode)&&entity.houseId&&actor()?.team==='wizard'){runAction({type:mode,actorId:selected,targetId:entity.houseId});return;}
      if (!busy && (mode === 'summon' || ['move','dash'].includes(mode) && entity.id !== selected)) { const rect=board.getBoundingClientRect(), pointer=event?.detail!==0&&Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY); pointAction(pointer?(event.clientX-rect.left)/rect.width*100:entity.x, pointer?(event.clientY-rect.top)/rect.height*100:entity.y); return; }
      if (!busy && (opponentOfActor(entity)||mode==='burn'&&['house','barricade'].includes(entity.kind)) && targetModes.includes(mode)) { runAction({ type: mode, actorId: selected, targetId: id }); return; }
      cue('select',{durationMs:120});selected = id; mode = ''; keyAim = null; destination.hidden = true; renderControls();
    }
    function pointAction(x, y) {
      if(finaleCast){const target=targetAtPoint({x,y});if(target)tokenClick(target.id);return;}
      if (busy || stopped || ![...moveModes,...targetModes,'summon'].includes(mode)) return;
      if (['move','dash'].includes(mode)) {
        const calculated = core.planMove(state, selected, {x, y}, movePreview,mode), rect=board.getBoundingClientRect();
        // PointerEvent carries subpixels; click MouseEvent may round them.
        // Commit the route the player actually saw, not a second rounded plan.
        const samePreview=movePreview&&calculated?.routeKey===movePreview.routeKey&&Math.hypot((x-movePreview.requested.x)*rect.width/100,(y-movePreview.requested.y)*rect.height/100)<=1.5;
        const destination = samePreview ? movePreview : calculated;
        if (!destination) { inputFeedback({x, y}, false); renderControls(t('Здесь нет места для шага.', 'Тут немає місця для кроку.')); return; }
        runAction({ type: mode, actorId: selected, ...destination }); return;
      }
      const target = targetAtPoint({ x, y });
      runAction({ type: state.deployment && mode==='summon' ? 'deploy' : mode, actorId: selected, x, y, ...(targetModes.includes(mode)||mode==='summon'&&(state.necromancy&&!state.practice) ? { targetId: target?.id } : {}) });
    }
    async function spendHope(event, snapshot) {
      const token=tokenNodes.get(event.actorId), target=snapshot.entities.find(e=>e.id===event.actorId);
      if(!token||!target||stopped)return;
      const slots=[...embers.children].slice(Math.floor(event.to),Math.ceil(event.from)), motes=[];
      cue('hope-flight',{durationMs:570+slots.length*65});
      try{
        if(!reduced()){
          const rect=board.getBoundingClientRect(),end=token.getBoundingClientRect();
          const to={x:end.left+end.width/2-rect.left,y:end.top+end.height/2-rect.top};
          slots.forEach((slot,i)=>{
            slot.classList.add('is-consuming');const r=slot.getBoundingClientRect();
            const from={x:r.left+r.width/2-rect.left,y:r.top+r.height/2-rect.top};
            const node=make('span','zg-toy-hope-flight');node.setAttribute('aria-hidden','true');node.append(statIcon('hope'));board.append(node);
            const trail=Array.from({length:4},()=>{const spark=make('i','zg-toy-hope-flight-trail');spark.setAttribute('aria-hidden','true');board.append(spark);return spark;});
            motes.push({node,trail,from,index:i});
          });
          await tween(570+slots.length*65,p=>motes.forEach(({node,trail,from,index})=>{
            const q=Math.max(0,Math.min(1,(p-index*.06)/.86)),travel=Math.pow(q,2.2);
            const point=t=>({x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t-Math.sin(t*Math.PI)*45});
            const at=point(travel);node.style.left=at.x+'px';node.style.top=at.y+'px';node.style.opacity=String(q>.91?(1-q)/.09:1);node.style.transform='translate(-50%,-50%) scale('+(1.25-travel*.75)+')';
            trail.forEach((spark,j)=>{const a=point(Math.max(0,travel-(j+1)*.025));spark.style.left=a.x+'px';spark.style.top=a.y+'px';spark.style.opacity=String(Math.sin(q*Math.PI)*(1-j/5)*.75);});
          }));
        }
        if(stopped)return;
        cue('hope-absorb',{durationMs:160});token.classList.add('is-hope-absorbing');burst(target,'hope',12);
        await wait(160);
      }finally{slots.forEach(s=>s.classList.remove('is-consuming'));motes.forEach(m=>{m.node.remove();m.trail.forEach(n=>n.remove());});token.classList.remove('is-hope-absorbing');}
    }
    async function rescueHopeFlight(from,to){
      if(stopped||!from||!to)return;
      if(reduced()){burst(to,'hope',8);return;}
      const mote=make('span','zg-toy-hope-flight'),trail=[];
      mote.setAttribute('aria-hidden','true');mote.append(statIcon('hope'));board.append(mote);
      for(let i=0;i<6;i++){const spark=make('i','zg-toy-hope-flight-trail');spark.setAttribute('aria-hidden','true');board.append(spark);trail.push(spark);}
      const stopFlight=cue('hope-flight',{durationMs:1050});burst(from,'hope',8);
      const at=p=>({x:from.x+(to.x-from.x)*p,y:from.y+(to.y-from.y)*p-Math.sin(p*Math.PI)*6});
      try{await tween(1050,p=>{
        const q=p*p*(3-2*p);place(mote,at(q));mote.style.opacity=String(Math.min(1,p*8,(1-p)*8));
        mote.style.transform='translate(-50%,-50%) scale('+(1+.18*Math.sin(p*Math.PI))+')';
        trail.forEach((spark,i)=>{place(spark,at(Math.max(0,q-(i+1)*.035)));spark.style.opacity=String(Math.sin(p*Math.PI)*(1-i/7)*.85);});
      });}finally{stopFlight?.();mote.remove();trail.forEach(s=>s.remove());}
    }
    async function lastHopeShield(id, point) {
      if(stopped)return;
      const token=tokenNodes.get(id),shield=make('span','zg-toy-last-hope-shield');
      shield.setAttribute('aria-hidden','true');const svg=svgNode('svg','');svg.setAttribute('viewBox','0 0 100 116');
      const path=svgNode('path','');path.setAttribute('d','M50 5 Q72 19 92 22 L88 62 Q82 91 50 109 Q18 91 12 62 L8 22 Q28 19 50 5Z');svg.append(path);shield.append(svg);
      shield.style.width=((token?.offsetWidth||60)*1.5)+'px';place(shield,point);board.append(shield);cue('hope-shield');
      try{await tween(reduced()?0:620,p=>{shield.style.opacity=String(Math.min(1,p*12)*(1-Math.max(0,(p-.65)/.35)));shield.style.transform='translate(-50%,-50%) scale('+(.75+Math.min(1,p*5)*.3)+')';});}
      finally{shield.remove();}
    }
    async function hopeFlow(event, snapshot) {
      if (stopped || reduced() || !event.sourceIds?.length) return;
      const rect = board.getBoundingClientRect(), target = hope.getBoundingClientRect();
      const to = { x: (target.left + target.width / 2 - rect.left) / rect.width * 100, y: (target.top + target.height / 2 - rect.top) / rect.height * 100 };
      await Promise.all(event.sourceIds.map(async (id, index) => {
        const from = snapshot.entities.find(e => e.id === id && active(e)); if (!from) return;
        const mote = make('span', 'zg-toy-hope-mote'); mote.setAttribute('aria-hidden', 'true'); board.append(mote);
        await tween(540 + index * 70, p => { const q = p * p * (3 - 2 * p); place(mote, { x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q - Math.sin(p * Math.PI) * 4 }); mote.style.opacity = String(Math.sin(p * Math.PI) * .85); });
        mote.remove();
      }));
    }
    async function burnHouse(id, point, kind='ordinary') {
      const house=tokenNodes.get(id);
      if(!house||stopped)return;
      if(reduced()){cue('house-break');return;}
      houseBurns.get(id)?.();
      const fire=make('span','zg-toy-house-fire');fire.dataset.fireKind=kind;fire.setAttribute('aria-hidden','true');
      const glow=make('span','zg-toy-house-fire-glow'),smoke=make('span','zg-toy-house-smoke');
      fire.append(glow,smoke);
      const sites=[[63,85,22,0],[27,72,25,.08],[82,67,29,.16],[49,55,37,.24],[23,45,30,.32],[71,40,34,.39],[46,25,32,.46]];
      const flames=sites.map(([x,y,width,start],i)=>{
        const flame=make('i','zg-toy-house-flame');place(flame,{x,y});flame.style.width=width+'%';
        flame.style.setProperty('--fire-period',(1.05+i%3*.27)+'s');flame.style.setProperty('--fire-delay',(-i*.23)+'s');flame.style.setProperty('--fire-flip',i%2?'-1':'1');
        fire.append(flame);return {node:flame,start,y};
      });
      for(let i=0;i<5;i++){
        const puff=make('i','zg-toy-house-smoke-puff');puff.style.left=(22+i*13)+'%';puff.style.width=(40+i%3*9)+'%';
        puff.style.setProperty('--smoke-delay',(-i*.47)+'s');puff.style.setProperty('--smoke-drift',(10+i*6)+'%');smoke.append(puff);
      }
      for(let i=0;i<12;i++){
        const spark=make('i','zg-toy-fire-spark');place(spark,{x:20+(i*19)%65,y:37+(i*13)%43});
        spark.style.setProperty('--spark-delay',(-i*.19)+'s');spark.style.setProperty('--spark-drift',(-18+i*4)+'px');fire.append(spark);
      }
      const vars=['--burn-brightness','--burn-saturation','--burn-collapse','--burn-intact','--burn-ruin','--burn-sparks'];
      const clear=()=>{fire.remove();house.classList.remove('is-burning');delete house.dataset.burnPhase;vars.forEach(key=>house.style.removeProperty(key));houseBurns.delete(id);};
      houseBurns.set(id,clear);house.append(fire);house.classList.add('is-burning');
      const unit=n=>Math.max(0,Math.min(1,n));let collapsed=false;
      try{
        await tween(3200,p=>{
          const charring=unit((p-.12)/.48),collapse=unit((p-.64)/.2),fade=unit((p-.8)/.2);
          house.dataset.burnPhase=p<.23?'ignite':p<.64?'engulf':p<.84?'collapse':'embers';
          house.style.setProperty('--burn-brightness',String(.83-charring*.52));house.style.setProperty('--burn-saturation',String(.8-charring*.7));
          house.style.setProperty('--burn-collapse',String(collapse));house.style.setProperty('--burn-intact',String(1-collapse));house.style.setProperty('--burn-ruin',String(collapse));
          house.style.setProperty('--burn-sparks',String(unit(p*6)*(1-fade)));
          glow.style.opacity=String(unit(p*5)*(1-fade)*.85);smoke.style.opacity=String(unit(p*4)*.82);
          flames.forEach(({node,start,y},i)=>{
            const grow=unit((p-start)/.18),tail=1-unit((p-.7-i*.014)/(.26-i*.014)),height=(.3+grow*.7)*(1-collapse*.55);
            node.style.opacity=String(grow*tail*.92);node.style.top=(y+(87-y)*collapse*.7)+'%';
            node.style.transform='translate(-50%,-88%) scale('+( .55+grow*.45)+','+height+')';
          });
          if(p>=.66&&!collapsed){collapsed=true;cue('house-break');burst(point,'dust',18);}
        });
      }finally{clear();}
    }
    async function riseFromCorpse(event, point) {
      if(stopped||reduced())return;
      const corpse=tokenNodes.get(event.corpseId), rising=make('span','zg-toy-rising-spirit');
      rising.setAttribute('aria-hidden','true');rising.dataset.corpse=event.corpseId;
      const origin=event.state?.entities?.find(e=>e.id===event.corpseId)||point;
      const spirit=figure('minion');rising.append(spirit);place(rising,origin);
      const size=[...tokenNodes.values()].find(node=>node.dataset.kind==='minion')?.offsetWidth||tokenNodes.get('wizard')?.offsetWidth||60;
      rising.style.width=rising.style.height=size+'px';board.append(rising);corpse?.classList.add('is-being-raised');
      const wisps=[];
      for(let i=0;i<4;i++){const wisp=make('i','zg-toy-rising-wisp');rising.append(wisp);wisps.push(wisp);}
      let release=false;
      try{
        await tween(1050,p=>{
          const lift=1-Math.pow(1-p,3),fade=Math.min(1,p*4);
          place(rising,{x:origin.x+(point.x-origin.x)*lift,y:origin.y+(point.y-origin.y)*lift});
          rising.style.opacity=String(fade);
          spirit.style.transform='translateY('+(18*(1-lift))+'px) rotate('+(54*(1-lift))+'deg) scale('+(.55+.45*lift)+')';
          spirit.style.clipPath='inset('+(62*(1-lift))+'% 0 0 0 round 50%)';
          if(corpse)corpse.style.opacity=String(.55*(1-lift));
          wisps.forEach((wisp,i)=>{
            const phase=Math.max(0,Math.min(1,(p-i*.09)/.7));
            wisp.style.opacity=String(Math.sin(Math.PI*phase)*.55);
            wisp.style.transform='translate('+((i-1.5)*8*phase)+'px,'+(-size*.75*phase)+'px) scale('+(.5+phase*.6)+')';
          });
          if(p>.4&&!release){release=true;burst(point,'magic',14,'wizard');}
        });
      }finally{rising.remove();corpse?.classList.remove('is-being-raised');corpse?.style.removeProperty('opacity');}
    }
    async function spearCharge(id,from,to){
      const token=tokenNodes.get(id);if(!token||stopped)return;
      const layer=finaleEnergyLayer('is-white is-spear-charge'),canvas=make('canvas','zg-toy-spear-light');layer.append(canvas);
      const bounds=board.getBoundingClientRect(),ratio=Math.min(1.5,w.devicePixelRatio||1),width=bounds.width,height=bounds.height;
      canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);const g=canvas.getContext('2d'),drawable=!!g?.createLinearGradient;
      const dx=(to.x-from.x)*width/100,dy=(to.y-from.y)*height/100,angle=Math.atan2(dy,dx),radius=(token.offsetWidth||50)/2;
      token.dataset.moving='true';
      try{
        await tween(finaleFx.dashMs,p=>{
          const launch=Math.max(0,(p-.34)/.66),travel=launch*launch*launch,preparation=Math.min(1,p/.34);
          const progress=p<.34?-Math.sin(preparation*Math.PI)*.045:travel,point={x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress};place(token,point);
          // The body disappears inside one compact lance; there are no trailing ribbons.
          token.style.opacity=String(1-Math.min(1,launch*5)*.8);
          if(!drawable)return;
          g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,width,height);g.globalCompositeOperation='screen';
          const power=launch>0?1:preparation*.7,hx=point.x*width/100,hy=point.y*height/100;
          g.save();g.translate(hx,hy);g.rotate(angle);
          const aura=g.createRadialGradient(0,0,0,0,0,radius*2.7);aura.addColorStop(0,'rgba(255,255,246,'+(power*.95)+')');aura.addColorStop(.3,'rgba(255,246,215,'+(power*.55)+')');aura.addColorStop(1,'rgba(255,236,188,0)');g.fillStyle=aura;g.fillRect(-radius*2.7,-radius*2.7,radius*5.4,radius*5.4);
          if(launch>0){
            const tip=radius*(1.6+Math.min(1,launch*4)*2.1),back=-radius*1.05,half=radius*.64;
            const light=g.createLinearGradient(back,0,tip,0);light.addColorStop(0,'rgba(255,244,216,0)');light.addColorStop(.22,'rgba(255,244,220,.9)');light.addColorStop(.5,'#fffffa');light.addColorStop(1,'#ffffff');g.fillStyle=light;g.shadowColor='#fff5df';g.shadowBlur=radius*.7;
            g.beginPath();g.moveTo(back,0);g.lineTo(-radius*.4,-half*.6);g.lineTo(radius*.2,-half);g.lineTo(tip,0);g.lineTo(radius*.2,half);g.lineTo(-radius*.4,half*.6);g.closePath();g.fill();
            g.shadowBlur=0;g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=2;g.beginPath();g.moveTo(-radius*.6,0);g.lineTo(tip+radius*.3,0);g.stroke();
            // Short displaced shards convey speed without a tail attached to the token.
            for(let i=0;i<16;i++){const q=(launch*2.3+i*.618034)%1,side=Math.sin(i*4.73)*radius*(.6+q),x=-radius*(.7+q*2.3),length=3+(i%4)*2;g.globalAlpha=(1-q)*Math.min(1,launch*6)*.65;g.fillStyle='#fff5df';g.beginPath();g.moveTo(x,side);g.lineTo(x-length,side-1);g.lineTo(x-length*.5,side+1.5);g.closePath();g.fill();}g.globalAlpha=1;
          }else{
            for(let i=0;i<8;i++){const turn=i*2.39996,r=(1-preparation)*radius*2.6+radius*.3;g.fillStyle='rgba(255,252,234,'+(preparation*.8)+')';g.beginPath();g.arc(Math.cos(turn)*r,Math.sin(turn)*r,1+i%3*.5,0,Math.PI*2);g.fill();}
          }
          g.restore();
        });
      }finally{delete token.dataset.moving;token.style.removeProperty('opacity');layer.remove();}
    }
    async function hopeStrikeImpact(point){
      if(stopped||reduced())return;
      const layer=finaleEnergyLayer('is-hope-impact'),flash=make('i','zg-toy-hope-impact-flash'),fracture=make('i','zg-toy-hope-impact-fracture');
      flash.style.background='radial-gradient(ellipse at '+point.x+'% '+point.y+'%,#fff 0%,#fff9eacc 9%,#fff3d044 30%,transparent 68%)';layer.append(flash,fracture);place(fracture,point);
      const oldTransform=board.style.transform||'';
      try{await tween(460,p=>{
        const decay=Math.pow(1-p,3);board.style.transform=oldTransform+' translate3d('+(Math.sin(p*39)*8*decay)+'px,'+(Math.cos(p*47)*5*decay)+'px,0)';
        flash.style.opacity=String(Math.pow(1-Math.min(1,p/.65),2)*.92);
        fracture.style.opacity=String(1-p);fracture.style.transform='translate(-50%,-50%) rotate(-18deg) scale('+(.65+p*1.5)+')';
      });}finally{board.style.transform=oldTransform;layer.remove();}
    }
    async function ghostCharge(id,from,to) {
      if(conceptEffects&&!reduced())return spearCharge(id,from,to);
      const token=tokenNodes.get(id);if(!token||!from||!to||stopped)return;
      if(reduced()){place(token,to);return;}
      const echoes=Array.from({length:Math.round(finaleFx.echoes)},()=>{const node=make('span','zg-toy-charge-echo');node.append(figure('knight'));node.style.setProperty('--echo-size',token.offsetWidth+'px');board.append(node);return node;});
      const energy=(finaleFilm||config.finaleEffectsPreview)?finaleEnergyLayer('is-white'):null,streaks=[];
      if(energy){
        const svg=svgNode('svg','zg-toy-finale-strands');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');energy.append(svg);
        for(let i=0;i<Math.round(finaleFx.strands);i++){const path=svgNode('path');path.setAttribute('fill','none');path.setAttribute('vector-effect','non-scaling-stroke');path.setAttribute('stroke-width',String(i===0?3:1+i%2));svg.append(path);streaks.push(path);}
      }
      token.dataset.moving='true';
      try{const paint=p=>{
        const progress=conceptEffects?p*p*(2-p):1-Math.pow(1-p,2),point={x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress};place(token,point);
        if(energy){energy.style.opacity=String(Math.min(1,p*6));streaks.forEach((path,i)=>{const spread=(i-(finaleFx.strands-1)/2)*1.15,tail={x:from.x+(point.x-from.x)*Math.max(0,p-.6),y:from.y+spread};if(conceptEffects){const tx=point.x-Math.min(24,6+(point.x-from.x)*.95),ty=from.y+spread*.85;path.setAttribute('d','M '+tx+' '+ty+' C '+(tx+5)+' '+(ty+Math.sin(p*6+i*.8)*2.8)+' '+(point.x-6)+' '+(point.y+spread*1.2)+' '+point.x+' '+point.y);}else{path.setAttribute('d','M '+tail.x+' '+tail.y+' C '+(tail.x+(point.x-tail.x)*.35)+' '+(tail.y+Math.sin(p*9+i)*3)+' '+(point.x-4)+' '+(point.y+spread*1.6)+' '+point.x+' '+point.y);}});}
        if((finaleFilm||config.finaleEffectsPreview)&&p>0&&p<1&&ctx&&particles.length<180){for(let n=0;n<Math.floor(finaleFx.whiteDensity)+(Math.random()<finaleFx.whiteDensity%1?1:0);n++){const r=board.getBoundingClientRect(),life=.35+Math.random()*.3;particles.push({x:point.x*r.width/100,y:point.y*r.height/100,vx:-90-Math.random()*160,vy:(Math.random()-.5)*100,gravity:0,size:.7+Math.random()*1.3,color:'#fff5e4',glow:10,life,max:life});if(!frame)frame=requestAnimationFrame(frameParticles);}}
        echoes.forEach((node,i)=>{const trail=Math.max(0,progress-(i+1)*.065);place(node,{x:from.x+(to.x-from.x)*trail,y:from.y+(to.y-from.y)*trail});node.style.opacity=String(Math.min(1,p*8)*(1-p)*(.34-i*.04));});
      };if(finaleFilm)await finaleFilm.charge(paint,finaleFx.dashMs/1000);else await tween(finaleFx.dashMs,paint);}finally{energy?.remove();echoes.forEach(node=>node.remove());delete token.dataset.moving;}
    }
    function chargeContact(point){burst(point,'hope',conceptEffects?Math.max(44,finaleFx.impactParticles):finaleFx.impactParticles);cue(conceptEffects?'finale-crown-impact':'strike',conceptEffects?{durationMs:2400}:undefined);effect(point,'is-slash');if(conceptEffects)hopeStrikeImpact(point);}
    async function knightBackstep(knight,back){
      const from={x:knight.x,y:knight.y},node=tokenNodes.get(knight.id);
      cue('final-dash',{durationMs:380});
      await tween(380,p=>{
        const a=1-Math.pow(1-p,3),lift=reduced()?0:Math.sin(Math.PI*p)*2.4;
        place(node,{x:from.x+(back.x-from.x)*a,y:from.y+(back.y-from.y)*a-lift});
      });
      if(!stopped){Object.assign(knight,back);renderTokens(state);}
    }
    async function finishRuptureCamera(knight){
      if(stopped)return;
      panel.dataset.finaleBeat='finale-darkening';
      const cover=make('div','zg-toy-preview-blackout');cover.setAttribute('aria-hidden','true');
      Object.assign(cover.style,{position:'fixed',inset:'0',background:'#000',opacity:'0',zIndex:'2147483646',pointerEvents:'none'});
      (document.body||host).append(cover);
      const oldTransform=board.style.transform||'',oldOrigin=board.style.transformOrigin||'';
      const cleanup=()=>{cover.remove();board.style.transform=oldTransform;board.style.transformOrigin=oldOrigin;motions.delete(cleanup);};
      motions.add(cleanup);board.style.transformOrigin=knight.x+'% '+knight.y+'%';
      // Editorial beat reserved before Soul Rupture: knight gathers light while the player chooses the spell.
      await tween(2200,p=>{
        const a=p*p*(3-2*p),shift=reduced()?0:a;
        board.style.transform='translate('+((50-knight.x)*shift*.45)+'%,'+((50-knight.y)*shift*.45)+'%) scale('+(1+shift*.3)+')';
        cover.style.opacity=String(Math.max(0,Math.min(1,(p-.28)/.62)));
      });
      if(stopped)return;
      // Keep the stage black; expose only the existing preview transport after the full-screen fade.
      if(config.finaleEffectsPreview){panel.style.opacity='0';cover.remove();}
    }
    function gatherKnightLight(knight){
      const layer=finaleEnergyLayer('is-white is-knight-gathering'),node=tokenNodes.get(knight.id);
      const random=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
      const motes=Array.from({length:reduced()?5:24},(_,i)=>{
        const dot=make('i','zg-toy-gather-mote'+(i%7===0?' is-wisp':i%5===0?' is-flare':'')),size=1.3+Math.pow(random(i+31),2)*4.4;
        dot.style.width=size+'px';dot.style.height=(i%7===0?size*2.5:size)+'px';dot.style.setProperty('--mote-glow',(5+size*2.4)+'px');layer.append(dot);
        return {dot,i,size,life:1100+random(i+11)*2100,rest:200+random(i+72)*1300,offset:random(i+91)*6000};
      });
      node?.classList.add('is-preparing-strike');let frameId=0,last=null,elapsed=0,ended=false;
      function paint(now){
        if(ended||stopped)return;
        if(last!==null&&!document.hidden&&!previewClock?.paused)elapsed+=Math.min(50,Math.max(0,now-last));last=now;
        const rect=board.getBoundingClientRect(),radius=(node?.offsetWidth||50)*1.8;
        motes.forEach(({dot,i,life,rest,offset})=>{
          const age=elapsed+offset,cycle=Math.floor(age/(life+rest)),local=age%(life+rest),p=reduced()?.5:local/life;
          if(p>1){dot.style.opacity='0';return;}
          const seed=i*17+cycle*139,angle=random(seed+5)*Math.PI*2,startRadius=radius*(.35+random(seed+7)*.8),drift=random(seed+13)*2-1;
          const sx=Math.cos(angle)*startRadius,sy=Math.sin(angle)*startRadius*(.55+random(seed+17)*.7);
          const a=Math.pow(p,1.8),wander=Math.sin(p*Math.PI)*Math.sin(p*(3+random(seed+24)*5)+i)*radius*.16;
          const x=sx*(1-a)+Math.cos(angle+1.57)*wander+drift*radius*.22*Math.sin(p*Math.PI),y=sy*(1-a)-Math.sin(p*Math.PI)*radius*.17+Math.sin(angle+1.57)*wander;
          place(dot,{x:knight.x+x/rect.width*100,y:knight.y+y/rect.height*100});
          const envelope=Math.pow(Math.sin(Math.PI*p),.8),flicker=.35+.65*Math.pow(Math.sin(age/(140+random(seed+32)*260)+i),2);
          dot.style.opacity=String(envelope*flicker*(.48+random(seed+41)*.5));dot.style.transform='translate(-50%,-50%) rotate('+(angle*180/Math.PI+p*drift*70)+'deg) scale('+(.7+envelope*.4)+')';
        });
        if(!reduced())frameId=requestAnimationFrame(paint);
      }
      function stopGather(){if(ended)return;ended=true;cancelAnimationFrame(frameId);motions.delete(stopGather);layer.remove();node?.classList.remove('is-preparing-strike');}
      motions.add(stopGather);paint(performance.now());return stopGather;
    }
    function requestFinaleCast(wizard,knight){
      if(stopped)return Promise.resolve(false);
      return new Promise(resolve=>{
        let done=false;const previousMode=mode,previousSelected=selected;
        const visible=[unitMeta,pips,skills,hint].map(node=>({node,visibility:node.style.visibility,inert:node.inert,aria:node.getAttribute('aria-hidden')}));
        function finish(cast){
          if(done)return;done=true;motions.delete(cancel);finaleCast=null;mode=previousMode;selected=previousSelected;aimPoint=null;aimTarget=null;keyAim=null;updateAim();
          if(cast)panel.classList.add('is-final-controls-dismissed');
          panel.classList.remove('is-final-player-turn');
          visible.forEach(({node,visibility,inert,aria})=>{node.style.visibility=visibility||'';node.inert=inert;if(aria===null)node.removeAttribute('aria-hidden');else node.setAttribute('aria-hidden',aria);});
          if(!stopped){renderControls();resize();}
          resolve(cast);
        }
        const cancel=()=>finish(false);motions.add(cancel);finaleCast={finish};selected=wizard.id;mode='';
        panel.classList.remove('is-final-controls-dismissed');panel.classList.add('is-final-player-turn');panel.dataset.finaleBeat='choose-rupture';
        visible.forEach(({node})=>{node.style.visibility='visible';node.inert=false;node.removeAttribute('aria-hidden');});
        renderControls();renderUnitStats(wizard);resize();panel.focus({preventScroll:true});
      });
    }
    function prepareEffectsPreview(){
      busy=true;panel.classList.remove('is-entering');panel.classList.add('has-finale-film','is-effects-preview');if(conceptEffects)panel.classList.add('is-concept-effects');
      state.entities.forEach(e=>{if(e.team==='civilian')e.status='escaped';else if(['knight','wizard','minion'].includes(e.kind)){e.status='active';e.hp=Math.max(1,e.hp);}});
      displayedState=state;renderControls();renderTokens(state);
      let running=false;
      config.onEffectsPreviewReady?.({async play(part='all'){
        if(stopped||running)return;running=true;
        const knight=state.entities.find(e=>e.id==='knight'),wizard=state.entities.find(e=>e.id==='wizard'),spirits=state.entities.filter(e=>e.kind==='minion'&&active(e));
        if(!knight||!wizard)return;
        const to={x:wizard.x-5,y:wizard.y};
        try{
          if(part==='all'||part==='dash'){
            panel.dataset.finaleBeat='charge';tokenNodes.get(knight.id)?.classList.add('is-final-charge');
            cue('final-dash',{durationMs:finaleFx.dashMs});await ghostCharge(knight.id,knight,to);if(stopped)return;
            Object.assign(knight,to);panel.dataset.finaleBeat='impact';chargeContact(wizard);wizard.hp=Math.max(1,wizard.hp-2);renderTokens(state);await targetRecoil(wizard.id,1,0,16,'knight');
            tokenNodes.get(knight.id)?.classList.remove('is-final-charge');
          }else{Object.assign(knight,to);renderTokens(state);}
          if((part==='all'||part==='souls')&&!stopped)await shatterSoulArmy(wizard,spirits);
          if((part==='all'||part==='rupture')&&!stopped){
            if(part==='rupture'){spirits.forEach(e=>{e.hp=0;e.status='fallen';tokenNodes.get(e.id)?.classList.add('is-soul-destroyed');});renderTokens(state);}
            panel.dataset.finaleBeat='knight-prepares';
            const back={x:Math.max(12,wizard.x-20),y:wizard.y+3};
            if(part==='all')await knightBackstep(knight,back);
            if(stopped)return;Object.assign(knight,back);renderTokens(state);await wait(part==='all'?100:300);
            if(!stopped){
              const release=gatherKnightLight(knight);
              try{if(!config.interactiveFinalePreview||await requestFinaleCast(wizard,knight)){release();if(!stopped)await ruptureKnight(wizard,knight);}}finally{release();}
            }
          }
          if(!stopped)panel.dataset.finaleBeat='complete';
        }finally{running=false;}
      },pause(value){if(stopped)return;previewClock.paused=!!value;panel.classList.toggle('is-effects-paused',!!value);if(value)audio?.stopEffects?.();},get phase(){return panel.dataset.finaleBeat||'ready';}});
    }
    function finaleEnergyLayer(kind){
      const layer=make('div','zg-toy-finale-energy '+kind);layer.setAttribute('aria-hidden','true');board.append(layer);return layer;
    }
    function soulLight(layer,index){
      const light=make('i','zg-toy-finale-soul');if(conceptEffects)light.classList.add('is-ragged-soul');light.style.setProperty('--soul-size',((5+index%4*2)*finaleFx.soulSize)+'px');layer.append(light);return light;
    }
    async function releaseSoulArmy(wizard,spirits){
      if(authoredSoulAtlas?.decode)await authoredSoulAtlas.decode();
      if(stopped)return;
      const layer=finaleEnergyLayer('is-soul-release');
      const rect=board.getBoundingClientRect(),width=rect.width||1600,height=rect.height||1000,density=Math.min(1.5,w.devicePixelRatio||1);
      const flightCanvas=make('canvas','zg-toy-soul-flight');flightCanvas.width=Math.round(width*density);flightCanvas.height=Math.round(height*density);layer.append(flightCanvas);
      const flightInk=flightCanvas.getContext('2d');
      const unit=n=>Math.max(0,Math.min(1,n)),smooth=n=>{const p=unit(n);return p*p*(3-2*p);};
      const origin={x:wizard.x*width/100,y:(wizard.y-3)*height/100};
      const souls=spirits.map((target,i)=>{
        const node=make('canvas','zg-toy-freed-soul');node.setAttribute('aria-hidden','true');node.dataset.target=target.id;
        const size=Math.max(72,Math.min(116,width*.10))*(.9+i%3*.1);node.width=node.height=Math.round(size*density);node.style.setProperty('--released-soul-width',size+'px');
        node.style.opacity='0';place(node,target);layer.append(node);
        const flash=make('i','zg-toy-soul-impact');flash.style.opacity='0';place(flash,target);layer.append(flash);
        const end={x:target.x*width/100,y:target.y*height/100},dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy)||1;
        return {target,node,flash,size,paint:node.getContext('2d'),end,dx,dy,length,nx:-dy/length,ny:dx/length,phase:i*2.399,delay:i%4*25,arrival:430+(i%5)*25,hit:false,index:i};
      });
      function point(soul,s,time){
        const bend=Math.sin(Math.PI*s)*(Math.sin(soul.phase)*soul.length*.17+Math.sin(s*Math.PI*2+soul.phase)*Math.min(28,soul.length*.12));
        return {x:origin.x+soul.dx*s+soul.nx*bend,y:origin.y+soul.dy*s+soul.ny*bend};
      }
      tokenNodes.get(wizard.id)?.classList.add('is-crown-broken');
      // Recoil overlaps the escaping magic instead of preceding it.
      const wizardToken=tokenNodes.get(wizard.id),recoilStart={x:wizard.x,y:wizard.y};
      const recoilEnd={x:Math.min(93,wizard.x+2.5),y:wizard.y+.35};
      if(wizardToken)wizardToken.dataset.moving='true';
      const recoil=tween(reduced()?0:800,p=>{
        const eased=1-Math.pow(1-p,3);
        wizard.x=recoilStart.x+(recoilEnd.x-recoilStart.x)*eased;
        wizard.y=recoilStart.y+(recoilEnd.y-recoilStart.y)*eased;
        if(wizardToken){place(wizardToken,wizard);wizardToken.style.transform='translate(-50%,-50%) rotate('+(-3*Math.sin(p*Math.PI))+'deg)';}
        origin.x=wizard.x*width/100;origin.y=(wizard.y-3)*height/100;
      }).finally(()=>{if(wizardToken){delete wizardToken.dataset.moving;wizardToken.style.transform='';}});
      cue('finale-soul-release',{durationMs:5200});
      try{
        await tween(5200,p=>{
          const ms=p*5200;
          panel.dataset.finaleBeat=ms<160?'crown-release':ms<560?'souls-released':ms<850?'souls-converge':ms<1500?'army-shattered':'souls-ascend';
          layer.dataset.progress=String(p);
          if(flightInk?.drawImage){flightInk.setTransform(density,0,0,density,0,0);flightInk.clearRect(0,0,width,height);}
          souls.forEach(soul=>{
            const arrival=soul.delay+soul.arrival;
            if(flightInk?.drawImage&&authoredSoulAtlas?.naturalWidth){
              // Each texture slice follows the same fixed route at a delayed
              // time: the pointed right edge leads, the tail follows its history.
              const cell=authoredSoulAtlas.naturalWidth/2,head=(ms-soul.delay)/soul.arrival;
              const lag=Math.min(.60,Math.max(.24,110/soul.length)),segments=40;
              for(let j=0;j<segments;j++){
                const u=j/segments,t=head-(1-u)*lag,next=t+lag/segments;
                if(next<=0||t>=1)continue;
                const lo=Math.max(0,t),hi=Math.min(1,next),p0=point(soul,lo,0),p1=point(soul,hi,0);
                const dx=p1.x-p0.x,dy=p1.y-p0.y,span=Math.hypot(dx,dy);
                const thick=soul.size*(.36+.10*Math.sin(u*Math.PI))*(1-.28*smooth((head-.65)/.65));
                const sourceU=u+(lo-t)/lag,sourceW=(hi-lo)/lag;
                flightInk.save();flightInk.translate(p0.x,p0.y);flightInk.rotate(Math.atan2(dy,dx));
                flightInk.globalAlpha=.92*smooth((ms-soul.delay)/80);
                flightInk.drawImage(authoredSoulAtlas,(soul.index%2+sourceU)*cell,0,sourceW*cell,cell,0,-thick/2,span+.5,thick);
                flightInk.restore();
              }
            }
            if(ms>=arrival&&!soul.hit){
              soul.hit=true;soul.target.hp=0;soul.target.status='fallen';
              tokenNodes.get(soul.target.id)?.classList.add('is-soul-freed');
            }
            const impactAge=ms-arrival;
            const host=tokenNodes.get(soul.target.id);
            if(host&&impactAge>=0){
              const glow=smooth(impactAge/70)*(1-smooth((impactAge-100)/550));
              host.style.opacity=String(1-smooth((impactAge-240)/760));
              host.style.filter='brightness('+(1+glow*1.8)+') drop-shadow(0 0 '+(glow*12)+'px #cf9aff)';
              if(impactAge>=1000){host.dataset.soulReleased='true';host.hidden=true;}
            }
            soul.flash.style.opacity=String(smooth(impactAge/80)*(1-smooth((impactAge-180)/820))*.9);
            soul.flash.style.transform='translate(-50%,-50%) scale('+(.65+smooth(impactAge/900)*.45)+')';
            const age=impactAge-650,rise=unit(age/3000),absorb=smooth(impactAge/380);
            soul.node.style.transformOrigin=age>=0?'50% 25%':'100% 50%';
            soul.node.dataset.absorbed=String(absorb);
            if(ms<arrival){
              // A compact textured magic burst travels to the host.
              // The ghost silhouette is reserved for release from the body.
              const flight=Math.pow(unit((ms-soul.delay)/soul.arrival),.8),pos=point(soul,flight,ms/1000);
              place(soul.node,{x:pos.x/width*100,y:pos.y/height*100});
              soul.node.dataset.flight='returning';
              soul.node.style.opacity=String(smooth((ms-soul.delay)/80)*.92);
              const heading=Math.atan2(soul.dy,soul.dx)*180/Math.PI;
              const lean=heading+Math.sin(ms/180+soul.phase)*9*Math.sin(flight*Math.PI);
              soul.node.style.transform='translate(-100%,-50%) rotate('+lean+'deg) scale('+(1.4+.45*flight)+','+(1-.35*flight)+')';
            }else if(age<0){
              // Move the trailing texture through a fixed absorption plane
              // at the target. Its leading edge, not its centre, arrives first.
              const heading=Math.atan2(soul.dy,soul.dx),travel=soul.size*1.85*absorb;
              place(soul.node,{x:soul.target.x+Math.cos(heading)*travel/width*100,y:soul.target.y+Math.sin(heading)*travel/height*100});
              soul.node.dataset.flight='entering';
              soul.node.style.opacity='.92';
              soul.node.style.transform='translate(-100%,-50%) rotate('+(heading*180/Math.PI)+'deg) scale(1.85,'+(.65-.22*absorb)+')';
            }else{
              // Project an orbital path with depth; the hood is the pivot.
              // Near arcs pass in front, grow and bank into their direction.
              function orbit(r){
                const drift=smooth(r/.22),departure=smooth((r-.44)/.56);
                const turn=soul.phase+r*Math.PI*(5.4+(soul.index%3)*.3);
                const depth=Math.sin(turn)*drift*(1-departure*.6),perspective=1/(1-depth*.32);
                const radius=7*drift*(1-departure*.6),lift=12*drift+100*departure*departure;
                return {x:soul.target.x+Math.cos(turn)*radius*perspective,
                  y:soul.target.y-lift+depth*4.5,depth,perspective,departure};
              }
              const pose=orbit(rise),before=orbit(Math.max(0,rise-.006)),after=orbit(Math.min(1,rise+.006));
              place(soul.node,pose);soul.node.dataset.flight='ascending';soul.node.dataset.depth=String(pose.depth);
              soul.node.style.zIndex=String(20+Math.round(pose.depth*10));
              soul.node.style.opacity=String(smooth(age/420)*(1-smooth((rise-.68)/.32))*(.64+.14*pose.depth));
              const bank=Math.max(-38,Math.min(38,Math.atan2(after.x-before.x,Math.abs(before.y-after.y)+.25)*180/Math.PI));
              const size=(.93-.16*pose.departure)*pose.perspective;
              if(flightInk?.drawImage){
                // A short fading trace of the actual flight, below the figure.
                // No repeated silhouettes: only soft spectral light.
                const visibility=smooth(age/500)*(1-smooth((rise-.65)/.35));
                flightInk.save();flightInk.lineCap='round';flightInk.shadowColor='#cfa9ef';flightInk.shadowBlur=5;
                const tailPoint=r=>{const q=orbit(r),v0=orbit(Math.max(0,r-.006)),v1=orbit(Math.min(1,r+.006));
                  const angle=Math.max(-38,Math.min(38,Math.atan2(v1.x-v0.x,Math.abs(v0.y-v1.y)+.25)*180/Math.PI))*Math.PI/180;
                  const offset=soul.size*.36*q.perspective;
                  return {x:q.x*width/100-Math.sin(angle)*offset,y:q.y*height/100+Math.cos(angle)*offset};};
                for(let j=0;j<14;j++){
                  const r0=rise-j*.006,r1=rise-(j+1)*.006;if(r1<0)break;
                  const a=tailPoint(r0),b=tailPoint(r1),fade=1-j/14;
                  flightInk.strokeStyle='rgba(207,173,240,'+(.19*fade*fade*visibility)+')';
                  flightInk.lineWidth=(1+5*fade)*pose.perspective;
                  flightInk.beginPath();flightInk.moveTo(a.x,a.y);flightInk.lineTo(b.x,b.y);flightInk.stroke();
                }
                flightInk.restore();
              }
              soul.node.style.transform='translate(-50%,-25%) rotate('+bank+'deg) scale('+size+')';

            }
            const released=age>=0;
            const glimmer=released?Math.exp(-Math.pow((rise-(.42+(soul.index%3)*.045))/.16,2))*Math.pow(.5+.5*Math.cos(age/1000*13+soul.phase),2):0;
            const depth=released?Number(soul.node.dataset.depth):0;
            soul.node.style.filter=released?'blur('+(1.05-depth*.35)+'px) brightness('+(1+depth*.12+glimmer*.85)+') drop-shadow(0 0 '+(5+glimmer*7)+'px #dfbaffaa)':'';
            soul.node.dataset.appearance=released?'ghost':'magic';
            const ink=soul.paint;
            if(ink?.drawImage&&authoredSoulAtlas?.naturalWidth){
              const cell=authoredSoulAtlas.naturalWidth/2,size=soul.size,time=ms/1000;
              ink.setTransform(density,0,0,density,0,0);ink.clearRect(0,0,size,size);
              if(released){
                // Warp a continuous 2D mesh: local pinches travel through the
                // torso and folds independently, with a comparatively stable hood.
                const cols=8,rows=20,flow=age/1000,phase=soul.phase;
                function vertex(u,v){
                  const lower=smooth((v-.16)/.84),wake=smooth(flow/.55);
                  const wave=Math.sin(flow*3.5-v*6+phase);
                  const pinch=Math.exp(-Math.pow((v-(.48+.13*Math.sin(flow*2+phase)))/.18,2));
                  const width=1-wake*(.43*lower+.30*pinch);
                  const bend=wake*lower*(.11*wave+.055*Math.sin(flow*2.4-v*10+u*3+phase));
                  return {x:size*(.5+(u-.5)*width+bend),
                    y:size*(v*.84+.08+lower*.045*Math.sin(flow*2.8-u*5-v*3+phase)),u:u*size,v:v*size};
                }
                function triangle(a,b,c,alpha){
                  const det=(b.u-a.u)*(c.v-a.v)-(c.u-a.u)*(b.v-a.v);
                  const xx=((b.x-a.x)*(c.v-a.v)-(c.x-a.x)*(b.v-a.v))/det;
                  const xy=((c.x-a.x)*(b.u-a.u)-(b.x-a.x)*(c.u-a.u))/det;
                  const yx=((b.y-a.y)*(c.v-a.v)-(c.y-a.y)*(b.v-a.v))/det;
                  const yy=((c.y-a.y)*(b.u-a.u)-(b.y-a.y)*(c.u-a.u))/det;
                  ink.save();ink.globalAlpha=alpha;ink.beginPath();
                  ink.moveTo(a.x,a.y);ink.lineTo(b.x,b.y);ink.lineTo(c.x,c.y);ink.closePath();ink.clip();
                  ink.transform(xx,yx,xy,yy,a.x-xx*a.u-xy*a.v,a.y-yx*a.u-yy*a.v);
                  ink.drawImage(authoredSoulAtlas,(soul.index%2)*cell,cell,cell,cell,0,0,size,size);ink.restore();
                }
                for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
                  const u=x/cols,v=y/rows,lower=smooth((v-.25)/.75);
                  const a=vertex(u,v),b=vertex(u+1/cols,v),c=vertex(u,v+1/rows),d=vertex(u+1/cols,v+1/rows);
                  const alpha=(1-smooth((rise-(.78-.30*lower))/.28))*(.78+.22*Math.sin(flow*2.3-v*5+u*3+phase)**2);
                  triangle(a,b,c,alpha);triangle(b,d,c,alpha);
                }
              }
              ink.globalAlpha=1;
            }
          });
        });
        if(!stopped){displayedState=state;renderTokens(state);}
      }finally{await recoil;layer.remove();}
    }
    async function shatterSoulArmy(wizard,spirits){
      if(conceptEffects&&!stopped)return releaseSoulArmy(wizard,spirits);
      if(stopped)return;panel.dataset.finaleBeat='souls-released';
      const layer=finaleEnergyLayer('is-purple'),lights=[];
      spirits.forEach((target,i)=>{for(let j=0;j<(reduced()?1:Math.round(finaleFx.soulsPerTarget));j++)lights.push({node:soulLight(layer,i+j),target,phase:i*.81+j*2.1,orbit:(11+i%3*4+j*2)*finaleFx.orbitRadius});});
      tokenNodes.get(wizard.id)?.classList.add('is-crown-broken');cue('cast',{durationMs:2700});
      try{
        await tween(finaleFx.orbitMs,p=>{
          lights.forEach(({node,target,phase,orbit},i)=>{
            const launch=Math.min(1,p*4),turn=p*finaleFx.orbitTurns+phase;
            const x=wizard.x+Math.cos(turn)*orbit*launch+(target.x-wizard.x)*p*.35;
            const y=wizard.y+Math.sin(turn*1.23)*orbit*launch+(target.y-wizard.y)*p*.35;
            place(node,{x,y});node.style.opacity=String(Math.min(1,p*6));node.style.transform='translate(-50%,-50%) rotate('+(turn*57)+'deg) scale('+(.8+Math.sin(turn)*.25)+')';
            node.dataset.originX=String(x);node.dataset.originY=String(y);
          });
        });
        if(stopped)return;panel.dataset.finaleBeat='souls-converge';
        const origins=lights.map(({node})=>({x:Number(node.dataset.originX),y:Number(node.dataset.originY)}));
        await tween(finaleFx.convergeMs,p=>{const a=p*p*p;lights.forEach(({node,target,phase},i)=>{const origin=origins[i],x=origin.x+(target.x-origin.x)*a+Math.sin(p*Math.PI)*Math.sin(phase)*3,y=origin.y+(target.y-origin.y)*a+Math.sin(p*Math.PI)*Math.cos(phase)*4;place(node,{x,y});node.style.transform='translate(-50%,-50%) scale('+(1+p*.8)+')';});});
        if(stopped)return;panel.dataset.finaleBeat='army-shattered';cue('spirit-death',{durationMs:700});
        spirits.forEach(spirit=>{burst(spirit,'magic',finaleFx.purpleParticles,'wizard');effect(spirit,'is-fall');const node=tokenNodes.get(spirit.id);node?.style.setProperty('--soul-shatter-ms',finaleFx.shatterMs+'ms');node?.classList.add('is-soul-destroyed');spirit.hp=0;spirit.status='fallen';});
        const pulse=finaleFx.pulseRadius?make('i','zg-toy-finale-shockwave'):null;if(pulse){place(pulse,wizard);const diameter=board.clientWidth*finaleFx.pulseRadius/50;pulse.style.width=pulse.style.height=diameter+'px';layer.append(pulse);}
        await tween(finaleFx.shatterMs,p=>{if(pulse){pulse.style.opacity=String(Math.sin(Math.PI*p)*.7);pulse.style.transform='translate(-50%,-50%) scale('+p+')';}lights.forEach(({node,target,phase})=>{place(node,{x:target.x+Math.cos(phase)*p*6,y:target.y+Math.sin(phase)*p*7});node.style.opacity=String(1-p);node.style.transform='translate(-50%,-50%) scale('+(1-p*.8)+')';});});
        if(!stopped){displayedState=state;renderTokens(state);}
      }finally{layer.remove();}
    }
    async function finaleResponse(){
      if(stopped)return null;
      panel.dataset.finaleBeat='wizard-response';panel.dataset.finaleSpeaker='wizard';
      const project=config.project||{},base='home-toy-final-response';
      const replies=[{id:'anger',text:'Ты ничего не изменил.',textUk:'Ти нічого не змінив.'},{id:'doubt',text:'Может быть… ты прав.',textUk:'Може… ти маєш рацію.'}];
      const defaults=[{id:base,text:'Достойная магия.',textUk:'Гідна магія.',slides:[{speaker:'esteros-toy-wizard',text:'Я думал, ты бережёшь этот свет для себя.',textUk:'Я думав, ти бережеш це світло для себе.'},{speaker:'esteros-toy-knight',text:'…',textUk:'…'}],links:replies.map(r=>({id:r.id,to:base+'-'+r.id,label:r.text,labelUk:r.textUk}))},...replies.map(r=>({id:base+'-'+r.id,text:r.text,textUk:r.textUk,links:[]}))].map(n=>({kind:'dialogue',speaker:'esteros-toy-wizard',showPortrait:true,textSpeed:36,textAnimation:'typewriter',...n}));
      const nodes=[...(project.nodes||[]).filter(n=>n.id!==base),...defaults.filter(n=>n.id===base||!project.nodes?.some(p=>p.id===n.id))];
      const story={...project,nodes,speakers:{'esteros-toy-knight':{name:'Рыцарь',nameUk:'Лицар',portrait:'assets/stories/esteros/toy-stage-v2/knight.png'},'esteros-toy-wizard':{name:'Волшебник',nameUk:'Чарівник',portrait:'assets/stories/esteros/toy-stage-v2/wizard.png'},...project.speakers}};
      story.speakers['esteros-toy-wizard']={...story.speakers['esteros-toy-wizard'],portrait:'assets/stories/esteros/toy-stage-v2/wizard-wounded-v1.png'};
      const entry=nodes.find(n=>n.id===(role==='wizard'?base:base+'-doubt'));
      panel.classList.add('is-final-story-dialogue','has-story-dialogue');
      try{return await new Promise(resolve=>{
        let done=false,close=null,tone='doubt';
        const finish=value=>{if(done)return;done=true;motions.delete(cancel);close?.();dialogueStop=null;resolve(value);};
        const cancel=()=>finish(null);motions.add(cancel);
        close=w.ZargotaCardEvents.dialogue(story,entry,panel,{lang:uk?'uk':'ru',character:config.character,flags:config.dialogueFlags||{},textEditing:config.textEditing,
          onSpeaking:page=>/^[.\s…]*$/.test(uk?page.textUk||page.text||'':page.text||'')?undefined:w.ZargotaToyAudio?.talk(page.speaker?.includes('knight')?'knight':'wizard',!muted),
          pageFadeMs:550,onPage:page=>{panel.dataset.finaleSpeaker=page.speaker==='esteros-toy-knight'?'knight':'wizard';},choose:()=>true,
          complete:id=>{tone=id===base+'-anger'?'anger':'doubt';state.finaleReply=tone;}
        },()=>finish(tone));
        if(done)close?.();else dialogueStop=()=>finish(null);
      });}finally{panel.classList.remove('is-final-story-dialogue','has-story-dialogue');}
    }
    // A textured, opaque smoke front: light is composited separately so the smoke
    // can obscure the battlefield instead of becoming another luminous ring.
    async function ruptureSmokeWave(point,token){
      const layer=finaleEnergyLayer('is-smoke-wave'),canvas=make('canvas','zg-toy-rupture-smoke');layer.append(canvas);
      const bounds=board.getBoundingClientRect(),scale=Math.min(1.5,1400/bounds.width),width=Math.round(bounds.width*scale),height=Math.round(bounds.height*scale);
      canvas.width=width;canvas.height=height;const g=canvas.getContext('2d');
      const cx=point.x*width/100,cy=point.y*height/100,maxRadius=Math.hypot(width,height)*.68;
      const unit=n=>Math.max(0,Math.min(1,n));
      const seed=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
      const puffs=Array.from({length:76},(_,i)=>({angle:i*2.399963,spread:.69+seed(i+4)*.34,size:.13+seed(i+65)*.14,spin:(seed(i+99)-.5)*.8,texture:i%4}));
      // Rasterize fractal density once, then reuse it throughout playback/replays.
      if(!ruptureSmokeTextures&&!(authoredSmokeAtlas?.complete&&authoredSmokeAtlas.naturalWidth)&&g?.createImageData){
        ruptureSmokeTextures=Array.from({length:4},(_,index)=>{
          const sprite=make('canvas'),size=160;sprite.width=sprite.height=size;const sc=sprite.getContext('2d'),pixels=sc.createImageData(size,size);
          function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),a=seed(ix+iy*157+index*1901),b=seed(ix+1+iy*157+index*1901),c=seed(ix+(iy+1)*157+index*1901),d=seed(ix+1+(iy+1)*157+index*1901);return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;}
          function density(x,y){return noise(x*2.4+9,y*2.4+9)*.66+noise(x*5+31,y*5+31)*.24+noise(x*12+71,y*12+71)*.08+noise(x*29+101,y*29+101)*.02;}
          for(let y=0;y<size;y++)for(let x=0;x<size;x++){
            const nx=(x-size/2)/(size/2),ny=(y-size/2)/(size/2),r=Math.hypot(nx,ny),n=density(nx,ny),edge=unit((1-r+(n-.5)*.35)*2.7),volume=unit(.65+n*.65)*edge*edge*(3-2*edge);
            const slope=(n-density(nx-.025,ny-.035))*2.5,shade=unit(.25+n*.46-(nx+ny)*.12+slope),offset=(y*size+x)*4;
            pixels.data[offset]=20+shade*55;pixels.data[offset+1]=17+shade*49;pixels.data[offset+2]=28+shade*60;pixels.data[offset+3]=Math.round(volume*235);
          }
          sc.putImageData(pixels,0,0);return sprite;
        });
      }
      const atlas=authoredSmokeAtlas?.complete&&authoredSmokeAtlas.naturalWidth?authoredSmokeAtlas:null;
      if(atlas&&!tintedSmokeAtlas){const tint=make('canvas');tint.width=atlas.naturalWidth;tint.height=atlas.naturalHeight;const paint=tint.getContext('2d');paint.drawImage(atlas,0,0);paint.globalCompositeOperation='source-atop';paint.fillStyle='rgba(31,13,49,.52)';paint.fillRect(0,0,tint.width,tint.height);tintedSmokeAtlas=tint;}
      const drawable=!!(g?.createRadialGradient&&(atlas||ruptureSmokeTextures));
      function puffImage(index,x,y,size){if(atlas){const sw=atlas.naturalWidth/2,sh=atlas.naturalHeight/2;g.drawImage(tintedSmokeAtlas,index%2*sw,Math.floor(index/2)*sh,sw,sh,x,y,size,size);}else g.drawImage(ruptureSmokeTextures[index],x,y,size,size);}
      function glow(radius,alpha,white=false){if(alpha<=0)return;const gradient=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(1,radius));gradient.addColorStop(0,white?'rgba(255,249,255,'+alpha+')':'rgba(214,168,255,'+alpha+')');gradient.addColorStop(.18,'rgba(199,130,255,'+(alpha*.8)+')');gradient.addColorStop(.5,'rgba(129,63,204,'+(alpha*.3)+')');gradient.addColorStop(1,'rgba(73,20,137,0)');g.fillStyle=gradient;g.fillRect(0,0,width,height);}
      try{
        await tween(4400,p=>{
          const elapsed=p*4.4;
          layer.dataset.progress=String(p);layer.dataset.smokeStage=elapsed<.8?'flash':elapsed<2.1?'wave':'dissipating';
          // Keep the fallen token whole beneath the smoke: no disintegration.
          if(token){token.style.opacity=String(1-unit(p*3)*.62);token.style.transform='translate(-50%,-50%) rotate('+(unit(p*5)*23)+'deg)';}
          if(!drawable)return;
          const seconds=Math.max(0,elapsed-.22),front=1-Math.exp(-seconds*.8),radius=14+maxRadius*front,fade=1-unit((seconds-1.8)/2.1),grow=unit(seconds*5);
          g.clearRect(0,0,width,height);g.globalCompositeOperation='source-over';g.globalAlpha=1;
          // Early radial pressure marks; the leading edge loses brightness rapidly.
          g.globalCompositeOperation='screen';glow(radius*.9,Math.exp(-seconds*2)*.55);
          if(seconds<.45){g.strokeStyle='rgba(221,185,255,'+((1-seconds/.45)*.5)+')';g.lineWidth=1;for(let i=0;i<44;i++){const angle=i*2.399963,reach=radius*(.6+seed(i)*.4);g.beginPath();g.moveTo(cx+Math.cos(angle)*reach*.15,cy+Math.sin(angle)*reach*.15);g.lineTo(cx+Math.cos(angle)*reach,cy+Math.sin(angle)*reach);g.stroke();}}
          g.globalCompositeOperation='source-over';
          for(const [i,puff] of puffs.entries()){
            const angle=puff.angle+puff.spin*seconds*.16,rad=radius*puff.spread,diameter=(32+maxRadius*puff.size*(.45+front))*grow;
            const x=cx+Math.cos(angle)*rad,y=cy+Math.sin(angle)*rad;
            g.save();g.translate(x,y);g.rotate(puff.angle+puff.spin*seconds);g.globalAlpha=fade*(i<75?.9:.7)*grow;puffImage(puff.texture,-diameter/2,-diameter/2,diameter);g.restore();
          }
          // Fainter inner billows initially fill the blast, then reveal the target.
          for(let i=0;i<28;i++){
            const angle=i*2.399963,rad=radius*(.2+seed(i+400)*.36),size=(60+radius*.22)*grow;
            g.globalAlpha=Math.pow(1-unit(seconds/2),2)*.48;puffImage(i%4,cx+Math.cos(angle)*rad-size/2,cy+Math.sin(angle)*rad-size/2,size);
          }
          g.globalAlpha=1;g.globalCompositeOperation='screen';glow(90+radius*.48,Math.exp(-seconds*2.6)*.95,true);
          // Expand from the hit point, hold white, then reveal the smoke gradually.
          // 0–120 ms expansion, 120–320 ms hold, 320–800 ms smooth release.
          const release=unit((elapsed-.32)/.48),flash=1-release*release*(3-2*release);
          if(flash>0){
            const spread=unit(elapsed/.12),farCorner=Math.hypot(Math.max(cx,width-cx),Math.max(cy,height-cy)),radius=24+farCorner*1.5*spread*spread*(3-2*spread),white=g.createRadialGradient(cx,cy,0,cx,cy,radius);
            white.addColorStop(0,'rgba(255,255,255,'+flash+')');white.addColorStop(.7,'rgba(255,253,255,'+flash+')');white.addColorStop(.9,'rgba(238,215,255,'+(flash*.55)+')');white.addColorStop(1,'rgba(218,175,255,0)');g.fillStyle=white;g.fillRect(0,0,width,height);
          }
          g.globalCompositeOperation='source-over';
        });
      }finally{layer.remove();}
    }
    async function ruptureKnight(wizard,knight){
      if(stopped)return;panel.dataset.finaleBeat='soul-rupture';
      const layer=finaleEnergyLayer('is-purple is-rupture'),lights=Array.from({length:reduced()?3:32},(_,i)=>soulLight(layer,i));
      const ring=make('i','zg-toy-finale-shockwave');place(ring,knight);if(!conceptEffects)layer.append(ring);
      const coreLight=make('i','zg-toy-finale-rupture-core');place(coreLight,wizard);layer.append(coreLight);
      const node=tokenNodes.get(knight.id);cue(conceptEffects?'finale-rupture-charge':'cast',{durationMs:1700});
      try{
        await tween(850,p=>{
          lights.forEach((light,i)=>{const a=i*Math.PI*2/lights.length,rad=(1-p)*(6+i%4);place(light,{x:wizard.x+Math.cos(a+p*7)*rad,y:wizard.y+Math.sin(a+p*7)*rad});light.style.opacity=String(Math.min(1,p*5));});
          coreLight.style.opacity=String(p);coreLight.style.transform='translate(-50%,-50%) scale('+(.25+p*.75)+')';
        });
        if(stopped)return;
        await tween(650,p=>{
          const travel=p*p,head={x:wizard.x+(knight.x-wizard.x)*travel,y:wizard.y+(knight.y-wizard.y)*travel};place(coreLight,head);
          lights.forEach((light,i)=>{const tail=Math.max(0,travel-i*.012),r=Math.sin(p*Math.PI)*(1+i%3)*.6;place(light,{x:wizard.x+(knight.x-wizard.x)*tail,y:wizard.y+(knight.y-wizard.y)*tail+Math.sin(i*1.7+p*14)*r});light.style.opacity=String(.9);});
        });
        if(stopped)return;panel.dataset.finaleBeat='knight-fallen';cue(conceptEffects?'finale-rupture-impact':'spirit-death',{durationMs:conceptEffects?5500:1100});burst(knight,'magic',48,'wizard');
        knight.hp=0;knight.status='fallen';state.soulRuptureUsed=true;node?.classList.add('is-soul-ruptured');
        if(conceptEffects){
          lights.forEach(light=>light.remove());coreLight.remove();
          await Promise.all([ruptureSmokeWave(knight,node),(async()=>{await wait(1200);if(!stopped)await finishRuptureCamera(knight);})()]);
          if(!stopped){displayedState=state;renderTokens(state);}
          return;
        }
        const bounds=board.getBoundingClientRect(),diameter=Math.hypot(bounds.width,bounds.height)*2.1;
        ring.style.width=ring.style.height=diameter+'px';
        await tween(1800,p=>{
          ring.style.opacity=String(Math.sin(Math.PI*Math.min(1,p*1.3))*.85);ring.style.transform='translate(-50%,-50%) scale('+(.015+Math.pow(p,.72))+')';
          coreLight.style.opacity=String(1-p);place(coreLight,knight);coreLight.style.transform='translate(-50%,-50%) scale('+(1+p*7)+')';
          lights.forEach((light,i)=>{const angle=i*Math.PI*2/lights.length,dist=p*(12+i%7*2);place(light,{x:knight.x+Math.cos(angle)*dist,y:knight.y+Math.sin(angle)*dist});light.style.opacity=String((1-p)*.9);});
          if(node){node.style.opacity=String(1-p*.92);node.style.transform='translate(-50%,-50%) rotate('+(p*19)+'deg) scale('+(1-p*.16)+')';}
        });
        if(!stopped){displayedState=state;renderTokens(state);await wait(900);}
      }finally{layer.remove();}
    }
    async function cinematicAfterStrike(result){
      const charge=result.events.find(e=>e.type==='last-charge');if(!charge)return;
      const knight=state.entities.find(e=>e.id==='knight'),wizard=state.entities.find(e=>e.id==='wizard');
      const spirits=state.entities.filter(e=>e.kind==='minion'&&active(e));
      // Core computes the old terminal outcome immediately. The film keeps its live
      // state until the authored response and spell have actually been performed.
      for(const event of result.events){if(stopped)return;if(event.type==='last-charge'){await animate(event,true);break;}await animate(event,true);}
      if(stopped)return;
      state.combatHope=0;state.finaleReady=false;Object.assign(knight,charge.to);wizard.hp=Math.max(1,wizard.hp-2);
      displayedState=state;renderTokens(state);
      await shatterSoulArmy(wizard,spirits);if(stopped)return;
      panel.dataset.finaleBeat='knight-prepares';
      const back={x:Math.max(12,wizard.x-20),y:wizard.y+3};
      await knightBackstep(knight,back);
      if(stopped)return;tokenNodes.get(knight.id)?.classList.add('is-ready-again');await wait(100);
      const release=gatherKnightLight(knight);let tone;
      try{
        // TODO(author): revise pre-rupture dialogue and wizard reply choices; see docs/toy-finale-follow-up.md.
        tone=await finaleResponse();if(stopped||tone===null)return;
        if(role==='wizard'&&!await requestFinaleCast(wizard,knight))return;
        release();await ruptureKnight(wizard,knight);if(stopped)return;
      }finally{release();}
      state.phase='ended';state.finaleComplete=true;state.outcome={...result.state.outcome,finaleReply:tone,soulRuptureUsed:true};
      config.onCheckpoint?.(state);await finaleFilm.ending();
    }

    async function catapultImpact(point, diameter) {
      if(stopped||reduced())return;
      const flash=make('span','zg-toy-catapult-impact');flash.setAttribute('aria-hidden','true');
      flash.style.width=flash.style.height=diameter+'px';place(flash,point);board.append(flash);
      const previous=board.style.transform||'';board.classList.add('is-catapult-shaking');
      try{await tween(460,p=>{
        const falloff=(1-p)*(1-p),x=Math.sin(p*Math.PI*10)*7*falloff,y=Math.cos(p*Math.PI*12)*4*falloff;
        board.style.transform=previous+' translate3d('+x+'px,'+y+'px,0)';
        flash.style.opacity=String((1-p)*.85);
        flash.style.transform='translate(-50%,-50%) scale('+(.4+p*1.3)+')';
      });}finally{board.style.transform=previous;board.classList.remove('is-catapult-shaking');flash.remove();}
    }
    async function areaCastMotion(event,team,onImpact){
      const mark=make('span','zg-toy-area-impact'),rect=board.getBoundingClientRect(),diameter=event.radius*2*rect.height/100*core.metricScale(fieldAspect);
      mark.dataset.team=team;mark.style.width=mark.style.height=diameter+'px';place(mark,event.to);board.append(mark);
      let stone,impact=Promise.resolve();
      try{
        if(event.spell==='bombard'){
          const endFlight=cue('catapult-flight',{durationMs:1250});
          if(!reduced()){
            stone=make('img','zg-toy-catapult-stone');stone.src=CATAPULT_ART;stone.alt='';stone.draggable=false;stone.setAttribute('aria-hidden','true');
            const size=Math.max(120,Math.min(220,rect.width*.14)),startX=-size*.3;
            const endX=event.to.x*rect.width/100,endY=event.to.y*rect.height/100;
            const startY=Math.max(rect.height*.12,Math.min(rect.height*.7,endY-rect.height*.12));
            const dx=endX-startX,dy=endY-startY,lift=Math.min(rect.height*.2,dx*.17);
            stone.style.width=size+'px';stone.style.height=size/2+'px';board.append(stone);
            const paint=p=>{
              const x=startX+dx*p,y=startY+dy*p-Math.sin(p*Math.PI)*lift;
              const angle=Math.atan2(dy-Math.PI*lift*Math.cos(p*Math.PI),dx);
              stone.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+angle+'rad) translate(-80%,-50%)';
            };
            paint(0);await tween(Math.min(1250,900+dx*.15),paint);stone.remove();
          }
          if(stopped)return;
          endFlight?.();cue('catapult-impact');burst(event.to,'fire',24,'knight');burst(event.to,'dust',12,'knight');impact=catapultImpact(event.to,diameter);
        }else{const endFlight=cue(event.spell==='summon'?'summon':event.spell==='burn'?'fire-launch':'cast',{durationMs:520});await projectile(event.from,event.to,team,event.spell==='burn');endFlight?.();if(!stopped&&event.spell==='burn')cue('fire-impact');burst(event.to,event.spell==='burn'?'fire':'magic',20,team);}
        await Promise.all([onImpact?.(),impact,tween(reduced()?1:300,p=>{mark.style.opacity=String(1-p);mark.style.transform='translate(-50%,-50%) scale('+(1+p*.12)+')';})]);
      }finally{stone?.remove();mark.remove();}
    }
    async function animate(event, deferRender=false) {
      if (stopped) return; const snapshot = event.state || event.snapshot, before = displayedState, source = before.entities.find(e => e.id === event.actorId), target = core.findTarget(before,event.targetId), from = event.from || source, to = event.to || target || source;
      if(event.type==='move'&&source?.houseId&&!snapshot?.entities?.find(e=>e.id===event.actorId)?.houseId)cue('door');
      if(event.type==='fall'&&target?.kind==='minion')cue('spirit-death',{durationMs:450});
      const attackSpeech=event.type==='shoot'||event.type==='strike';
      if(attackSpeech)showResidentReactions(residentReactions?.react(event,before,snapshot||before),snapshot||before);
      if(event.type==='mount-hit'){cue('hurt');const node=tokenNodes.get(event.targetId||'knight')?.querySelector('.zg-toy-mount');node?.classList.add('is-hit');await wait(230);node?.classList.remove('is-hit');}
      else if(event.type==='mount-fall'){cue('horse-fall');cue('heart-split');const node=tokenNodes.get(event.targetId||'knight')?.querySelector('.zg-toy-mount');if(node)await tween(550,p=>{node.style.opacity=String(1-p);node.style.transform='translateX(-50%) translateY('+(p*18)+'px) rotate('+(-p*28)+'deg)';});}
      else if(event.type==='area-cast'){await areaCastMotion(event,source?.team||'wizard');}
      else if(event.type==='area-impact'){if(event.lastHopeGuard)await lastHopeShield(event.targetId,to);else if(!event.missed){burst(to,'magic',5,source?.team||'wizard');await targetRecoil(event.targetId,Math.sign(to.x-from.x)||1,0,4,source?.team||'wizard');}}
      else if(event.type==='renewal'){cue('renewal',{durationMs:250});effect(from,'is-summon',24,undefined,'knight');await wait(reduced()?80:250);}
      else if(event.type==='heal'){if(event.lifeDrain){const endDrain=cue('life-drain',{durationMs:520});await projectile(from,to,'wizard');endDrain?.();}if(!deferRender)renderTokens(snapshot);burst(to,event.lifeDrain?'magic':'hope',7,event.lifeDrain?'wizard':'knight');await wait(reduced()?60:180);}
      else if(event.type==='inspire'){await inspireMotion(event,snapshot);}
      else if(event.type==='sweep'){cue('sweep');const ring=make('span','zg-toy-sweep');place(ring,from);const diameter=(event.radius||core.rules.sweepRadius||15)*2*board.getBoundingClientRect().height/100*core.metricScale(fieldAspect);ring.style.width=ring.style.height=diameter+'px';board.append(ring);await tween(450,p=>{ring.style.opacity=String(Math.sin(Math.PI*p));ring.style.transform='translate(-50%,-50%) rotate('+(p*290)+'deg) scale('+(.4+p*.6)+')';});ring.remove();}
      else if (event.type === 'intent') { const r = board.getBoundingClientRect(); if (from && to) { const ray = make('span', 'zg-toy-stage-intent'); place(ray, from); const dx = (to.x - from.x) * r.width / 100, dy = (to.y - from.y) * r.height / 100; ray.style.width = Math.hypot(dx, dy) + 'px'; ray.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)'; ray.dataset.team = source?.team || ''; board.append(ray); await wait(450); ray.remove(); } }
      else if(event.type==='wizard-retreat'){await walk(event.actorId,from,to,null,null,true);}
      else if (event.type === 'move') { if (event.retreating) { busySide = 'retreat'; hint.textContent = defaultHint(); pips.querySelector('span').textContent = turnCaption(); renderTurnButton(); } await walk(event.actorId, from, to, snapshot, event.path,!!event.dash && !event.retreating, 1, !!event.retreating); }
      else if(event.type==='rescue-shield'){await rescueHopeFlight(from,to);if(!stopped)await lastHopeShield(event.targetId,to);}
      else if(event.type==='resident-escape'){await wait(reduced()?0:180);await walk(event.actorId,from,to,null,null,false,1,true);}
      else if(event.type==='last-charge'){
        if(!finaleFilm)audio?.finale?.();config.onFinalCharge?.();
        const knight=tokenNodes.get(event.actorId);knight?.classList.add('is-final-charge');
        // Two deliberate 750 ms footsteps; the musical impact deadline below stays fixed.
        await walk(event.actorId,from,event.stepBack||from,null,null,false,3);await wait(330);
        if(finaleFilm)await finaleFilm.until(finaleFilm.impactTime-(reduced()?0:finaleFx.dashMs/1000));
        else if(config.cinematicFinale)await finaleCue(29-(reduced()?0:.42));
        else if(!reduced())await audio?.waitForImpact?.(420);if(stopped)return;
        cue('final-dash',{durationMs:finaleFx.dashMs});
        await ghostCharge(event.actorId,event.stepBack||from,to);
        if(stopped)return;chargeContact(to);
        // Commit contact before any portrait render or return from the impact art.
        // Otherwise the render restores the knight's pre-charge coordinates.
        const chargingKnight=state.entities.find(e=>e.id===event.actorId);
        if(chargingKnight&&to)Object.assign(chargingKnight,{x:to.x,y:to.y});
        const struckWizard=state.entities.find(e=>e.id===event.targetId&&e.kind==='wizard');
        if(struckWizard){struckWizard.crownBroken=true;renderTokens(state);}
        if(finaleFilm)await finaleFilm.impact();
        else if(config.cinematicFinale){const black=make('div','zg-toy-finale-black');panel.append(black);black.classList.add('is-fading');}
        if(!finaleFilm)await targetRecoil(event.targetId,1,0,16,'knight');knight?.classList.remove('is-final-charge');
      }
      else if(event.type==='snare'){cue('guard');await selfPulse(event.targetId,'snare',snapshot);}
      else if (event.type === 'cast') { await castMotion(event, from, to); }
      else if(event.type==='burn-start'||event.type==='burn-tick'){if(event.lastHopeGuard)await lastHopeShield(event.targetId,to);else burst(to,'fire',7,'wizard');}
      else if (event.type === 'shoot') { await shootMotion(event, from, to); }
      else if (event.type === 'intercept') {hint.textContent=t('Дух перехватывает противника!','Дух перехоплює супротивника!');const spirit=tokenNodes.get(event.actorId);spirit?.classList.add('is-intercept-threat');await wait(220);spirit?.classList.remove('is-intercept-threat');}
      else if (event.type === 'strike') { await strikeMotion(event.actorId, from, to, event.targetId, !!event.missed, event.disadvantage, source?.team || '',!!event.lastHopeGuard); }
      else if (event.type === 'hide') { cue('step'); await selfPulse(event.actorId, 'hide', snapshot); }
      else if (event.type === 'miss') { if (!missedHits.delete(event.targetId)) showMiss(event.targetId, to, event.disadvantage); await wait(450); }
      else if (event.type === 'guard' || event.type === 'block') { cue(event.type==='guard'?'guard':'block',{durationMs:event.type==='guard'?800:300}); if(event.type==='guard'&&event.targetId){await projectile(from,to,'knight');await selfPulse(event.targetId,'guard',snapshot);}await selfPulse(event.actorId, 'guard', snapshot); }
      else if (event.type === 'summon') { const team = source?.team || 'wizard'; cue('summon',{durationMs:1200}); await projectile(from, to, team); if (stopped) return; if(event.corpseId)await riseFromCorpse(event,to);else{effect(to, 'is-summon', undefined, undefined, team); burst(to, 'dark', 36, team); await wait(450);} }
      else if (event.type === 'hit') { await (healthAnimations.get(event.targetId) || (contactHits.has(event.targetId) ? Promise.resolve() : beginHealthLoss(event.targetId))); if (!contactHits.delete(event.targetId)) { cue('hurt'); const token = tokenNodes.get(event.targetId); token?.classList.add('is-hit'); await wait(230); token?.classList.remove('is-hit'); } }
      else if(event.type==='enter'){await walk(event.actorId,from,to,snapshot);cue('door');}
      else if(event.type==='house-destroyed'){
        const burned=event.burned||snapshot?.houses?.find(h=>h.id===event.targetId)?.burned;
        if(burned)await burnHouse(event.targetId,to,event.fireKind||snapshot?.houses?.find(h=>h.id===event.targetId)?.fireKind||'ordinary');
        else{cue('house-break');burst(to,'dust',22);const house=tokenNodes.get(event.targetId);house?.classList.add('is-collapsing');await wait(430);house?.classList.remove('is-collapsing');}
      }
      else if (event.type === 'fall') { effect(to, 'is-fall'); burst(to, 'dark', 17, target?.team || source?.team || ''); await wait(220); }
      else if (event.type === 'save') { cue('escape'); burst(to, 'hope', 26); await wait(240); }
      else if (event.type === 'hope') {
        if (event.amount > 0) { await hopeFlow(event, snapshot || before); if (stopped) return; hope.classList.add('is-kindling'); cue('hope'); }
        else if(['skill','last-charge','last-guard'].includes(event.cause))await spendHope(event,before);
        else hope.classList.add('is-spending');
        if (snapshot && !stopped && !deferRender) renderTokens(snapshot);
        await wait(event.amount > 0 ? 230 : 180); hope.classList.remove('is-kindling', 'is-spending');
      }
      else if (event.type === 'turn') { busySide = event.team === role ? 'player' : 'opponent'; pips.querySelector('span').textContent = turnCaption(); hint.textContent = defaultHint(); renderTurnButton(); cue('turn'); await wait(220); }
      if(!stopped&&!attackSpeech)showResidentReactions(residentReactions?.react(event,before,snapshot||before),snapshot||before);
      if (snapshot && !stopped && !deferRender) renderTokens(snapshot);
    }
    async function animateAreaBatch(batch){
      // Retreats and outcomes still follow impact; damage to separate targets lands together.
      const boundary=batch.findIndex(e=>['move','retreat','wizard-retreat','end'].includes(e.type));
      const impacts=boundary<0?batch:batch.slice(0,boundary),after=boundary<0?[]:batch.slice(boundary);
      const snapshot=impacts.at(-1)?.state||displayedState,seen=new Set();
      const hits=impacts.filter(e=>e.type==='hit');
      for(const id of new Set(hits.map(e=>e.targetId))){
        const targetHits=hits.filter(e=>e.targetId===id),queue=pendingHealth.get(id)||[],last=targetHits.at(-1);
        queue.splice(0,targetHits.length,{hp:core.findTarget(last.state,id).hp,team:core.findTarget(last.state,id).team,lost:targetHits.reduce((n,e)=>n+(e.amount||0),0)});pendingHealth.set(id,queue);
      }
      // Calling all hit animations in this same turn starts every broken heart together.
      const parallel=impacts.filter(e=>{
        if(e.type!=='hit')return true;
        if(seen.has(e.targetId))return false;seen.add(e.targetId);return true;
      });
      const rescues=parallel.filter(e=>e.type==='rescue-shield');
      await Promise.all([
        ...parallel.filter(e=>!['rescue-shield','resident-escape'].includes(e.type)).map(event=>animate({...event,state:snapshot},true)),
        ...rescues.map(async event=>{await animate(event,true);const escape=parallel.find(e=>e.type==='resident-escape'&&e.actorId===event.targetId);if(escape)await animate(escape,true);})
      ]);
      if(stopped)return;
      renderTokens(snapshot);
      for(const event of after){if(stopped)return;await animate(event);}
    }
    async function resolve(result, isTurn = false, action = {}) {
      if (result.error) { renderControls(explain(result.error, action)); return; } resolvingState=result.state; busy = true; busySide = isTurn ? 'opponent' : 'player'; activeSkill = ['guard', 'hide','inspire','sweep'].includes(action.type) ? { id: action.actorId, type: action.type } : null; mode = ''; keyAim = null; destination.hidden = true; renderControls();
      pendingHealth.clear();
      for(const event of result.events || [])if(event.type==='hit'){const entity=event.state&&core.findTarget(event.state,event.targetId);if(entity){const changes=pendingHealth.get(entity.id)||[];changes.push({hp:entity.hp,team:entity.team,lost:event.amount || 0});pendingHealth.set(entity.id,changes);}}
      const events=result.events||[];
      for(let i=0;i<events.length;i++){
        if(stopped)return;
        const event=events[i];
        if(event.type==='area-cast'||event.type==='sweep'){
          let end=i+1;while(end<events.length&&events[end].type!=='area-end')end++;
          const batch=events.slice(i+1,end),source=core.findTarget(displayedState,event.actorId);
          if(event.type==='sweep')await Promise.all([animate(event,true),animateAreaBatch(batch)]);else await areaCastMotion(event,source?.team||'wizard',()=>animateAreaBatch(batch));
          i=end;
        }else await animate(event);
        if(config.cinematicFinale&&event.type==='last-charge')break;
      }
      if (stopped) return; resolvingState=null; state = result.state; state.fieldAspect = fieldAspect; displayedState = state; busy = false; activeSkill = null;
      if (!actor()) selected = state.entities.find(e => active(e) && core.controlled(state, e))?.id || role;
      config.onCheckpoint?.(state);renderControls(); if (state.phase === 'ended'&&!config.cinematicFinale) showOutcome();
    }
    function runAction(action) {
      if (!canAct(action.type==='deploy'?'summon':action.type)) return;
      board.focus({ preventScroll: true });
      const result = core.act(state, action);
      const point = Number.isFinite(action.x) && Number.isFinite(action.y) ? { x: action.x, y: action.y } : core.findTarget(state,action.targetId);
      if (point) inputFeedback(point, !result.error, ['strike','shoot','cast','burn','snare','last-charge'].includes(action.type));
      resolve(result, false, action);
    }
    function finishTurn(){if(busy||stopped||state.phase==='ended')return;closeReadyPanel();audio?.unlock();resolve(core.endTurn(state),true);}
    turn.onclick = () => { if (busy || stopped || state.phase === 'ended') return; if(!showReadyPanel())finishTurn(); };
    function pointerAim(e) {
      if ((busy&&!finaleCast) || previewClock?.paused || !mode) return;
      if (e.target.closest('details,.zg-toy-stage-header,.zg-toy-stage-tools')) { aimPoint = null; aimTarget = null; updateAim(); return; }
      const rect = board.getBoundingClientRect();
      aimPoint = { x: (e.clientX - rect.left) / rect.width * 100, y: (e.clientY - rect.top) / rect.height * 100 };
      aimTarget = e.target.closest('.zg-toy-stage-token')?.dataset.entity || null;
      scheduleAim();
    }
    function clearPointerAim() { aimPoint = null; aimTarget = null; updateAim(); }
    function clickField(e) { if (e.target.closest('button,details,.zg-toy-stage-header,.zg-toy-stage-outcome')) return; const r = board.getBoundingClientRect(); pointAction((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); }
    board.addEventListener('pointermove', pointerAim);
    board.addEventListener('click', clickField);
    (surface||board).addEventListener('pointerleave', clearPointerAim);
    // Background margins remain valid input: the movement planner clamps the
    // destination to the same world boundary and range as the preview.
    if(surface){
      surface.addEventListener('pointermove',e=>{if(!board.contains(e.target))pointerAim(e);});
      surface.addEventListener('click',e=>{if(!board.contains(e.target))clickField(e);});
    }
    function showOutcome() {
      const campaignTotals=state.outcome?.campaignTotals||state.campaignTotals||config.finaleTotals;
      const saved = config.cinematicFinale&&campaignTotals?campaignTotals.saved:state.entities.filter(e => e.team === 'civilian' && e.status === 'escaped').length, lost = config.cinematicFinale&&campaignTotals?campaignTotals.lost:state.entities.filter(e => e.team === 'civilian' && e.status === 'fallen').length;
      const knightFallen = !!state.outcome?.knightFallen, remaining=config.cinematicFinale?campaignTotals?.stranded||0:state.entities.filter(e=>e.team==='civilian'&&active(e)).length;
      const result=state.finaleComplete?'last-charge':state.outcome?.knightRetreated?'retreated':state.outcome?.result || (knightFallen?'knight-fallen':remaining?'unfinished':saved===(state.initialResidents??3)?'all-saved':saved?'some-saved':'none-saved');
      if(config.onDefeat&&core.playerDefeated?.(state,role)){
        if(pendingClose||stopped)return;
        pendingClose=true;panel.focus({preventScroll:true});
        config.onDefeat({role,turns:state.turn,saved,lost,hope:state.combatHope,outcome:state.outcome,state});
        return;
      }
      const captions={
        'all-saved':t('Все жители спасены','Усіх жителів урятовано'),
        'some-saved':t('Спасены не все','Урятовано не всіх'),
        'none-saved':t('Никто не спасся','Ніхто не врятувався'),
        'wizard-fallen':t('Волшебник повержен','Чарівника переможено'),
        'knight-fallen':t('Рыцарь пал','Лицар упав'),
        'unfinished':t('Бой не завершён','Бій не завершено'),
        'retreated':t('Рыцарь отступил','Лицар відступив'),
        'last-charge':t('Последний выпад','Останній випад'),
        'finale':t('Последний выпад','Останній випад')
      };
      const ending=make('div','zg-toy-stage-outcome'),title=make('strong','',captions[result]||t('Этап завершён','Етап завершено'));
      ending.dataset.result=result;
      const line=make('p','',t('Спаслись: ','Урятувалися: ')+saved+'/'+(config.cinematicFinale?campaignTotals?.originalTotal??state.initialResidents??3:state.initialResidents??3)+' · '+t('Погибли: ','Загинули: ')+lost+(remaining?' · '+t('Остались на поле: ','Лишилися на полі: ')+remaining:''));
      const next = make('button', 'zg-toy-stage-end-turn', t('Двигаться дальше', 'Рухатися далі')), retry = make('button', 'zg-toy-stage-retry', t('Повторить этап', 'Повторити етап')); next.type = retry.type = 'button';
      retry.onclick = () => { if (stopped) return; ending.remove(); state = newState(); residentReactions=w.ZargotaToyResidentReactions?.create({stageId,lang:uk?'uk':'ru',distance:core.distance});clearResidentCry(); displayedState = state; selected = role; mode = ''; keyAim = null; busy = false; finaleHintShown=false; particles.length = 0; startOpening(); panel.focus({ preventScroll: true }); };
      retry.hidden=!!config.cinematicFinale;
      next.onclick = () => { if (pendingClose || stopped) return; pendingClose = true; const receipt = { role, turns: state.turn, saved, lost, hope: state.combatHope, outcome: state.outcome, state, campaignTotals:config.cinematicFinale?campaignTotals:undefined, carry:config.cinematicFinale?config.carry:core.campaignCarry?.(state) }; try { if (config.onComplete) config.onComplete(receipt); else config.onClose?.(state); } finally { if (!stopped) stop(); } };
      if(testFinishing&&config.testControls){next.onclick();return;}
      ending.append(title, line, next, retry); (surface||board).append(ending); cue('finish'); next.focus({ preventScroll: true });
    }
    function highlightSummonOnce(){
      if(summonHintShown || role!=='wizard' || state.practice || stopped)return;
      const button=[...skills.children].find(el=>el.dataset.action==='summon');if(!button)return;
      summonHintShown=true;button.classList.add('is-intro-hint');
      wait(1900).then(()=>button.classList.remove('is-intro-hint'));
    }
    function playBoardDialogue(node){
      if(!node || !w.ZargotaCardEvents?.dialogue)return Promise.resolve();
      clearResidentCry();
      const wasBusy=busy;busy=true;mode='';renderControls();surface&&(surface.inert=true);board.inert=true;footer.inert=true;
      panel.classList.add('has-story-dialogue');
      return new Promise(resolve=>{
        let cancel=null,done=false;
        const finish=()=>{if(done)return;done=true;dialogueStop=null;surface&&(surface.inert=false);board.inert=false;footer.inert=false;panel.classList.remove('has-story-dialogue');if(!stopped){busy=wasBusy;renderControls();panel.focus({preventScroll:true});}resolve();};
        cancel=w.ZargotaCardEvents.dialogue(config.project,node,panel,{lang:uk?'uk':'ru',character:config.character,flags:config.dialogueFlags||{},onSpeaking:page=>w.ZargotaToyAudio?.talk(page.speaker?.includes('knight')?'knight':'wizard',!muted)},finish);
        dialogueStop=done?null:()=>{cancel?.();finish();};
      });
    }
    async function cinematicOpening(){
      busy=true;busySide='opening';mode='';panel.classList.add('is-summoning');
      const shown=new Set(state.entities.filter(e=>e.team==='civilian').map(e=>e.id));
      const frame=()=>({...state,entities:state.entities.map(e=>shown.has(e.id)?{...e}:{...e,status:'unmanifested'})});
      displayedState=frame();renderControls();await wait(550);if(stopped)return;
      const wizard=state.entities.find(e=>e.id==='wizard');shown.add(wizard.id);renderTokens(frame());
      await walk(wizard.id,{x:104,y:wizard.y},wizard,null);if(stopped)return;
      const say=async id=>{const node=config.project?.nodes?.find(n=>n.id===id);await playBoardDialogue(node);};
      await say('home-toy-meadow-arrival-wizard');if(stopped)return;
      const spirits=state.entities.filter(e=>e.kind==='minion');
      tokenNodes.get('wizard')?.classList.add('is-calling');cue('summon');
      for(const spirit of spirits){await projectile(wizard,spirit,'wizard');if(stopped)return;
      shown.add(spirit.id);renderTokens(frame());effect(spirit,'is-summon',undefined,undefined,'wizard');burst(spirit,'dark',28,'wizard');}
      tokenNodes.get('wizard')?.classList.remove('is-calling');
      const cries=state.entities.filter(e=>e.team==='civilian').slice(-3).map((e,i)=>[e.id,[t('Что это?..','Що це?..'),t('Не стой! Беги!','Не стій! Тікай!'),t('Подождите…','Зачекайте…')][i]]);
      const bubbles=[];
      for(const [id,text] of cries){
        if(stopped)return;
        const resident=state.entities.find(e=>e.id===id);if(!resident)continue;
        const bubble=make('span','zg-toy-panic-line',text);bubble.setAttribute('role','status');place(bubble,resident);board.append(bubble);bubbles.push(bubble);
        tokenNodes.get(id)?.classList.add('is-startled');await wait(340);
      }
      await wait(700);for(const bubble of bubbles)bubble.remove();for(const [id] of cries)tokenNodes.get(id)?.classList.remove('is-startled');if(stopped)return;
      const knight=state.entities.find(e=>e.id==='knight');shown.add(knight.id);renderTokens(frame());
      await walk(knight.id,{x:-5,y:knight.y},knight,null);if(stopped)return;
      await say('home-toy-meadow-arrival-knight');if(stopped)return;
      panel.classList.remove('is-summoning');displayedState=state;
      if(state.meadow.openingPending)await resolve(core.begin(state),true);
      else {busy=false;busySide='player';renderControls();}
    }
    async function flankOpening(){
      busy=true;busySide='opening';mode='';panel.dataset.arrivals='entering';
      const arrivals=state.arrivals.filter(entry=>active(core.findTarget(state,entry.actorId)));
      const shown=new Map();
      const snapshot=()=>({...state,entities:state.entities.map(entity=>{
        const entry=arrivals.find(item=>item.actorId===entity.id);
        return !entry?{...entity}:shown.has(entity.id)?{...entity,...shown.get(entity.id)}:{...entity,status:'unmanifested'};
      })});
      displayedState=snapshot();renderControls();
      if(!openingDialogueShown){
        openingDialogueShown=true;
        const node=config.project?.nodes?.find(item=>item.id===config.openingDialogueId);
        if(node){await playBoardDialogue(node);if(stopped)return;}
      }
      if(!reduced()){
        for(const entry of arrivals){
          if(stopped)return;
          shown.set(entry.actorId,entry.static?entry.to:entry.from);renderTokens(snapshot());
          const token=tokenNodes.get(entry.actorId);
          if(token)token.dataset.arrivalSide=entry.side;
          if(!entry.static){
            await walk(entry.actorId,entry.from,entry.to,null,entry.path);
            if(stopped)return;
            burst(entry.to,'dust',7,'wizard');
          }
          shown.set(entry.actorId,entry.to);if(token)delete token.dataset.arrivalSide;
          renderTokens(snapshot());
        }
      }
      if(stopped)return;
      delete panel.dataset.arrivals;displayedState=state;
      // Keep the established first response, but only after everyone has arrived.
      if(state.meadow?.openingPending)await resolve(core.begin(state),true);
      else{busy=false;busySide='player';renderControls();}
      if(!stopped&&state.phase!=='ended')showResidentReactions(residentReactions?.opening(state),state);
    }
    let finaleStarted=0;
    async function finaleCue(seconds){
      while(!stopped){
        const elapsed=audio?.sceneTime?.()??(performance.now()-finaleStarted)/1000;
        if(elapsed>=seconds)return;
        await new Promise(resolve=>{let id;const finish=()=>{clearTimeout(id);motions.delete(finish);resolve();};motions.add(finish);id=setTimeout(finish,32);});
      }
    }
    async function finaleLine(node,index,until){
      if(!node){await finaleCue(until);return;}
      const page=[node,...(node.slides||[])][index];if(!page){await finaleCue(until);return;}
      panel.classList.add('has-story-dialogue','is-auto-dialogue');
      const close=w.ZargotaCardEvents?.dialogue(config.project,{...node,...page,slides:[],links:[],textAnimation:'typewriter',textSpeed:page.textSpeed||node.textSpeed||36},panel,{lang:uk?'uk':'ru',automatic:true},()=>{});
      dialogueStop=close;
      await finaleCue(Math.max(0,until-.18));
      panel.classList.add('is-finale-line-leaving');
      await finaleCue(until);close?.();dialogueStop=null;
      panel.classList.remove('is-finale-line-leaving');
      panel.classList.remove('has-story-dialogue','is-auto-dialogue');
    }
    async function awaitFinaleMusic(){
      if(!audio?.scenePlayback)return;
      const gate=make('div','zg-toy-finale-start'),label=make('p','',t('Готовим музыку…','Готуємо музику…'));
      const start=make('button','',t('Включить музыку и начать','Увімкнути музику й почати'));
      start.hidden=true;start.onclick=()=>{audio.unlock?.();};gate.append(label,start);
      const waitingSince=performance.now();let visible=false;
      try{while(!stopped){
        const status=audio.scenePlayback();
        if(status==='playing'||status==='muted')return;
        // A short audio startup must not flash an overlay over the settled field.
        if(!visible&&(status==='blocked'||status==='error'||performance.now()-waitingSince>=800)){
          panel.append(gate);visible=true;
        }
        start.hidden=status==='loading';
        label.textContent=status==='error'?t('Музыка не загрузилась. Попробуй ещё раз.','Музика не завантажилась. Спробуй ще раз.'):status==='blocked'?t('Запусти сцену со звуком.','Запусти сцену зі звуком.'):t('Готовим музыку…','Готуємо музику…');
        await new Promise(resolve=>{let id;const finish=()=>{clearTimeout(id);motions.delete(finish);resolve();};motions.add(finish);id=setTimeout(finish,32);});
      }}finally{gate.remove();}
    }
    async function cinematicFinale() {
      busy=true;busySide='opening';selected='knight';mode='';panel.classList.add('is-cinematic-finale');
      const knight=state.entities.find(e=>e.id==='knight'),wizard=state.entities.find(e=>e.id==='wizard');
      const survivors=state.entities.filter(e=>e.team==='civilian'&&e.hp>0&&['escaped','retreated','active'].includes(e.status));
      const spirits=state.entities.filter(e=>e.kind==='minion'&&active(e));
      const shown=new Map(survivors.map((e,i)=>[e.id,{...e,...(state.finaleResidentStarts?.[e.id]||{x:19+i*4,y:40+i*7}),status:'active'}]));
      shown.set(knight.id,{...knight,...(state.finaleKnightStart||{x:knight.x+13,y:knight.y})});
      const snapshot=()=>({...state,entities:state.entities.map(e=>shown.get(e.id)||(e.team==='wizard'?{...e,status:'unmanifested'}:e))});
      displayedState=snapshot();renderControls();renderTokens(snapshot());
      audio?.holdMusic?.();
      if(config.finaleFilm&&w.ZargotaToyFinaleFilm){
        finaleFilm=w.ZargotaToyFinaleFilm.create({panel,board,role,project:config.project,review:!!config.finaleReview,testControls:config.testControls===true,skipIntro:testFinalePrelude,lang:uk?'uk':'ru',sound:!muted,saved:survivors.length>0||(state.campaignTotals?.saved||0)>0});
        if(!await finaleFilm.start()||stopped)return;
        await finaleFilm.lines('S01');if(stopped)return;
      }
      const enter=async(entity,from,pace=1.6)=>{
        if(stopped)return;shown.set(entity.id,{...entity,...from});renderTokens(snapshot());
        await walk(entity.id,from,entity,null,null,false,pace);
        shown.set(entity.id,entity);renderTokens(snapshot());
      };
      // Reactions change only the cinematic pose; the logical destination remains
      // the centre so the final charge never starts from a stale retreat position.
      const knightReaction=async(dx,dy,beat)=>{
        if(stopped)return;
        panel.dataset.finaleReaction=beat;
        const from=shown.get(knight.id)||knight,to={...knight,x:Math.min(state.bounds.right,knight.x+dx),y:Math.min(state.bounds.bottom,knight.y+dy)};
        await walk(knight.id,from,to,null,null,false,2);
        if(stopped)return;shown.set(knight.id,to);renderTokens(snapshot());
      };
      panel.dataset.finaleBeat='retreat';
      await Promise.all(survivors.map(async(resident,i)=>{
        await wait(i*420);if(stopped)return;
        const from=shown.get(resident.id),to={x:-4,y:from.y};
        await walk(resident.id,from,to,null,null,false,1.3);
        const escape=core.finaleEscape?.(state,resident.id);if(escape&&!escape.error)state=escape.state;
        shown.set(resident.id,{...resident,...to,status:'escaped'});renderTokens(snapshot());
      }));
      await enter(knight,shown.get(knight.id),3.2);await wait(650);if(stopped)return;
      panel.dataset.finaleBeat='surround';
      const entries=new Map((state.finaleArrivals||[]).map(e=>[e.actorId,e]));
      const fromSide=side=>spirits.filter(e=>entries.get(e.id)?.side===side).sort((a,b)=>a.x-b.x);
      const escorts=fromSide('right'),north=fromSide('top'),south=fromSide('bottom'),west=fromSide('left');
      const waves=[[north.shift(),south.shift()].filter(Boolean),west];
      while(north.length||south.length)waves.push([...north.splice(0,2),...south.splice(0,2)]);
      for(const [index,wave] of waves.filter(group=>group.length).entries()){
        panel.dataset.finaleWave=String(index+1);
        await Promise.all(wave.map(async(spirit,i)=>{await wait(i*180);if(stopped)return;await enter(spirit,entries.get(spirit.id).from,1.55);}));
        if(index===0)await knightReaction(2.2,.7,'first-step-back');
        if(stopped)return;await wait(550);if(stopped)return;
      }
      if(stopped)return;await wait(500);if(stopped)return;
      await knightReaction(4.2,.2,'seeking-exit');if(stopped)return;
      panel.dataset.finaleBeat='right-escort';
      panel.dataset.finaleWave='right';
      await Promise.all([
        ...escorts.map(async(spirit,i)=>{await wait(i*450);if(stopped)return;await enter(spirit,entries.get(spirit.id).from,2.2);}),
        (async()=>{await wait(2100);if(stopped)return;await knightReaction(0,0,'back-to-centre');})()
      ]);if(stopped)return;
      await wait(1100);if(stopped)return;
      if(finaleFilm){await finaleFilm.beforeWizard();if(stopped)return;}
      panel.dataset.finaleBeat='wizard-arrival';
      await enter(wizard,entries.get(wizard.id).from,2.6);if(stopped)return;
      await wait(500);if(stopped)return;
      if(finaleFilm){
        panel.dataset.finaleBeat='film-dialogue';await finaleFilm.afterWizard();if(stopped)return;
        testFinalePrelude=false;await finaleFilm.release();if(stopped)return;
      }else{
      panel.dataset.finaleBeat='surrounded';audio?.finale?.(true);
      await awaitFinaleMusic();if(stopped)return;finaleStarted=performance.now();
      const saved=survivors.length>0||(state.campaignTotals?.saved||0)>0;
      const node=config.project?.nodes?.find(n=>n.id==='home-toy-finale-timed-'+(saved?'saved':'lost'));
      panel.dataset.finaleBeat='dialogue';
      const pages=node?[node,...(node.slides||[])]:[];
      const weights=pages.map(page=>Math.max(40,String(uk?page.textUk||page.text:page.text||'').length));
      const total=weights.reduce((sum,value)=>sum+value,0);let elapsedWeight=0;
      for(let index=0;index<pages.length;index++){
        elapsedWeight+=weights[index];
        await finaleLine(node,index,27*elapsedWeight/total);if(stopped)return;
      }
      if(!pages.length)await finaleCue(27);if(stopped)return;
      }
      state.combatHope=1;displayedState=state;renderTokens(state);
      panel.dataset.finaleBeat='charge';
      const result=core.act(state,{type:'last-charge',actorId:'knight',targetId:'wizard'});
      if(result.error)return;
      if(finaleFilm)await cinematicAfterStrike(result);
      else await resolve(result,false,{type:'last-charge',actorId:'knight',targetId:'wizard'});if(stopped)return;
      audio?.stopEffects?.();
      if(!finaleFilm)await finaleCue(31);if(stopped)return;
      config.onComplete?.({finaleMusic:finaleFilm?.detachMusic?.(),role,turns:state.turn,saved:state.campaignTotals?.saved||0,lost:state.campaignTotals?.lost||0,hope:state.combatHope,outcome:state.outcome,state,campaignTotals:state.campaignTotals,carry:config.carry});
      stop();
    }
    async function startOpening() {
      renderTokens(state);core.placeInheritedOverflow?.(state);
      if(config.finaleEffectsPreview){prepareEffectsPreview();return;}
      if(config.resumeState){config.resumeState=null;displayedState=state;busy=false;renderControls();if(state.phase==='ended')showOutcome();return;}
      if(config.cinematicFinale){if(state.phase==='ended'){busy=false;renderControls();showOutcome();}else await cinematicFinale();return;}
      if(Array.isArray(state.arrivals)){
        // Measure the actual token/house sizes before choosing their edge lanes.
        // This is one setup pass, never a per-frame placement calculation.
        renderTokens(state);core.prepareArrivals?.(state);
      }
      if(state.phase==='ended'){displayedState=state;busy=false;renderControls();showOutcome();return;}
      if(state.skipOpening){displayedState=state;if(state.meadow?.openingPending)await resolve(core.begin(state),true);else{busy=false;renderControls();}return;}
      if(state.meadow?.cinematic&&!state.practice){await cinematicOpening();return;}
      if(Array.isArray(state.arrivals)){await flankOpening();return;}
      if(!openingDialogueShown && !state.practice){
        openingDialogueShown=true;
        const node=config.project?.nodes?.find(n=>n.id===config.openingDialogueId);
        if(node){await playBoardDialogue(node);if(stopped)return;}
      }

      if (stopped) return;
      if(state.meadow?.openingPending){
        mode='';await resolve(core.begin(state),true);if(!stopped)highlightSummonOnce();return;
      }
      if (reduced()) { displayedState = state; busy = false; renderControls(); showResidentReactions(residentReactions?.opening(state),state); return; }
      busy = true; busySide = 'opening'; panel.classList.add('is-summoning');
      const arriving = state.entities.filter(e => e.kind === 'minion');
      const shown = new Set();
      const snapshot = () => ({ ...state, entities: state.entities.map(e => e.kind === 'minion' && !shown.has(e.id) ? { ...e, status: 'unmanifested' } : { ...e }) });
      displayedState = snapshot(); renderControls();
      await wait(450); if (stopped) return;
      const wizard = state.entities.find(e => e.id === 'wizard'), wizardNode = tokenNodes.get('wizard');
      wizardNode?.classList.add('is-calling'); cue('summon'); effect(wizard, 'is-summon', undefined, undefined, 'wizard');
      await wait(260);
      for (const spirit of arriving) {
        if (stopped) return;
        await projectile(wizard, spirit, 'wizard'); if (stopped) return;
        effect(spirit, 'is-summon', undefined, undefined, 'wizard'); burst(spirit, 'dark', 20, 'wizard'); shown.add(spirit.id); renderTokens(snapshot());
        const node = tokenNodes.get(spirit.id); node?.classList.add('is-manifesting');
        await wait(280); node?.classList.remove('is-manifesting');
      }
      wizardNode?.classList.remove('is-calling'); if (stopped) return;
      displayedState = state; busy = false; busySide = 'player'; panel.classList.remove('is-summoning'); renderControls();showResidentReactions(residentReactions?.opening(state),state);
    }
    function requestClose() { if (stopped || pendingClose) return; pendingClose = true; try { config.onClose?.(state); } finally { if (!stopped) stop(); } }
    close.onclick = requestClose;
    function soundLabel() { soundButton.textContent = muted ? '♪̸' : '♪'; soundButton.setAttribute('aria-label', muted ? t('Включить звук', 'Увімкнути звук') : t('Выключить звук', 'Вимкнути звук')); soundButton.setAttribute('aria-pressed', String(!muted)); soundButton.title = soundButton.getAttribute('aria-label'); }
    soundButton.onclick = () => { muted = !muted; audio?.setMuted(muted);finaleFilm?.setMuted(muted); config.onSoundChange?.(!muted); if (!muted) audio?.unlock(); soundLabel(); }; soundLabel();
    function keydown(e) {
      if(e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
      if(finaleCast&&/^[1-4]$/.test(e.key)){e.preventDefault();e.stopPropagation();selectAbility(abilities(actor())[Number(e.key)-1]);return;}
      if(e.key==='Escape'&&!readyPanel.hidden){e.preventDefault();e.stopPropagation();closeReadyPanel();turn.focus({preventScroll:true});return;}
      e.stopPropagation(); if(dialogueStop){if(e.key==='Escape'){e.preventDefault();requestClose();}return;} if (e.key === 'Escape') { e.preventDefault(); if (mode) { mode = ''; if(finaleCast)panel.dataset.finaleBeat='choose-rupture'; destination.hidden = true; renderControls(); } else requestClose(); return; }
      if (e.key === 'Tab') { const focusable = [...panel.querySelectorAll('button,[tabindex="0"],summary')].filter(el => !el.disabled && !el.hidden && el.getClientRects().length), first = focusable[0], last = focusable.at(-1); if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); } return; }
      if (busy || state.phase === 'ended' || e.repeat) return;
      const digit=/^(?:Digit|Numpad)([1-9])$/.exec(e.code||'')?.[1]||e.key;
      if (/^[1-9]$/.test(digit)) { const type = abilities(actor())[Number(digit) - 1]; if (type) { e.preventDefault(); selectAbility(type); } return; }
      if ((e.key === ' ' || e.key === 'Enter') && e.target === board && keyAim && ['move','dash','summon'].includes(mode)) { e.preventDefault(); pointAction(keyAim.x, keyAim.y); return; }
      const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key];
      if (step && ['move','dash','summon'].includes(mode)) { e.preventDefault(); keyAim = keyAim || { x: actor().x, y: actor().y }; keyAim.x = Math.max(4, Math.min(96, keyAim.x + step[0])); keyAim.y = Math.max(8, Math.min(92, keyAim.y + step[1])); place(destination, keyAim); destination.hidden = mode !== 'summon'; aimPoint = { ...keyAim }; aimTarget = null; updateAim(); board.focus({ preventScroll: true }); }
    }
    panel.addEventListener('selectstart', e => { const target=e.target.nodeType===1?e.target:e.target.parentElement;if(!target?.closest('input,textarea,[contenteditable=true],[contenteditable=plaintext-only]'))e.preventDefault(); });
    panel.addEventListener('dragstart', e => { if(e.target.closest('img'))e.preventDefault(); });
    panel.addEventListener('keydown', keydown); panel.addEventListener('keyup', e => e.stopPropagation()); panel.addEventListener('pointerdown', e => { e.stopPropagation(); audio?.unlock(); }); panel.addEventListener('click', e => e.stopPropagation());
    function visibility() {
      panel.classList.toggle('is-paused', !!document.hidden); lastFrame = 0;
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else if (particles.length && !frame) frame = requestAnimationFrame(frameParticles);
    }
    document.addEventListener('visibilitychange', visibility); visibility();
    const hadClass = host.classList.contains('has-toy-stage'); host.classList.add('has-toy-stage'); w.addEventListener('resize', resize); resize(); state=newState();displayedState=state;startOpening(); resize(); panel.focus({ preventScroll: true }); wait(1300).then(() => panel.classList.remove('is-entering'));
    function stop() { if (stopped) return; stopped = true; finaleFilm?.stop(); if(config.testControls)config.onTestControls?.({enabled:false});abilityPopover?.destroy();clearResidentCry();dialogueStop?.(); cancelAnimationFrame(frame); cancelAnimationFrame(aimFrame); [...motions].forEach(cancel => cancel()); [...houseBurns.values()].forEach(clear=>clear()); contactHits.clear(); missedHits.clear(); pendingHealth.clear(); healthAnimations.clear(); activeSkill = null; particles.length = 0; audio?.stopEffects?.();if(!config.audio)audio?.stop(); w.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility); panel.remove(); if (!hadClass) host.classList.remove('has-toy-stage'); if (previousFocus?.isConnected && host.contains(previousFocus)) previousFocus.focus({ preventScroll: true }); }
    return stop;
  }
  w.ZargotaToyStage = { playTally, openBoard, approvedFinaleEffects, finaleEffectDefaults, finaleEffectLimits, finaleEffectSettings };
})(window);
