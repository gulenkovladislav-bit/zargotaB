(function (w) {
  'use strict';

  // Author's final arc: three north, three south, one west, two east.
  const finaleFormation = [
    {x:30,y:39,entry:{x:30,y:-6}}, {x:41,y:26,entry:{x:41,y:-6}},
    {x:54,y:25,entry:{x:54,y:-6}},
    {x:32,y:67,entry:{x:32,y:106}}, {x:43,y:77,entry:{x:43,y:106}},
    {x:55,y:76,entry:{x:55,y:106}},
    {x:68,y:67,entry:{x:106,y:67}}, {x:26,y:52,entry:{x:-6,y:37}},
    {x:68,y:37,entry:{x:106,y:37}}
  ];

  // A round of the household toy game. This state never contains the day's resolve.
  const rules = Object.freeze({
    actions: 2, moveRange: 24, minionMoveRange: 30, strikeRange: 11, castRange: 44, archerRange: 40, spearRange: 15,
    guardRadius: 26, summonRange: 30, minionLimit: 3, maxTurns: 6, interceptRadius: 11, residentRange: 10,
    exitX: 14, escapeStep: 5, aspect: 1.6, separation: 6, hideHitThreshold: 4, houseHp: 3, barricadeHp: 3,
    spellAreaRadius: 12, bombardRadius: 16.2, bombardCharges: 3, mountHp: 2, inspireCharges: 2, inspireRadius: 35.1, sweepRadius: 15, hopeReserve: 1, postBattleRaiseChance: .25, hellfireCharges: 3, shelterCoverRadius: 26, shelterBonusRange: 5,
    knightHopeCosts: Object.freeze({ guard: 1, bombard: 4, inspire: 3, sweep: 2, dash: 1, 'last-charge': 1 }),
    bounds: Object.freeze({ left: 12, right: 88, top: 16, bottom: 84 })
  });
  const fieldBounds = state => state?.bounds || rules.bounds;
  const exitAt = state => fieldBounds(state).left + 2;
  const clone = value => JSON.parse(JSON.stringify(value));
  const active = entity => entity && entity.status === 'active';
  const defender = entity => entity && ['archer','spearman'].includes(entity.kind);
  const structure = entity => entity && ['house','barricade'].includes(entity.kind);
  const mounted = entity => entity?.kind==='knight'&&entity.mount?.status==='active'&&entity.mount.hp>0;
  const humanEnemy = entity => !!entity && (entity.team==='civilian'||entity.team==='knight'&&defender(entity));
  const isRaisable = entity => humanEnemy(entity)&&entity.status==='fallen'&&entity.hp<=0&&!entity.raised;
  function soulCount(value) {
    if(!value)return 0;
    if(Number.isFinite(value.souls))return Math.max(0,Math.floor(value.souls));
    const count=n=>Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
    if(!Array.isArray(value.entities))return count(value.lost);
    const fallen=value.entities.filter(e=>e.status==='fallen'&&e.hp<=0);
    return count(value.previousLost)+Math.max(count(value.lost),fallen.filter(e=>e.team==='civilian').length)+fallen.filter(e=>e.team==='knight'&&defender(e)).length;
  }
  function collectSoul(state, entity) {
    if(state.practice||!humanEnemy(entity)||entity.soulCollected)return;
    state.souls=soulCount(state)+1;entity.soulCollected=true;
  }
  const civilians = state => state.entities.filter(e => e.team === 'civilian' && active(e));
  const remainingResidents = state => state.entities.filter(e=>e.team==='civilian'&&['active','retreated'].includes(e.status)).length;
  const find = (state, id) => state.entities.find(e => e.id === id);
  const findTarget = (state, id) => find(state, id) || (state.houses || []).find(e => e.id === id);
  const occupant = (state, house) => house?.kind==='house'?state.entities.find(e => active(e) && e.houseId === house.id):undefined;
  const obstacles = (state, actor) => [...state.entities.filter(e => active(e) && !e.houseId && e.id !== actor.id), ...(state.houses || []).filter(e => active(e) && e.id !== actor.houseId), ...(state.props || []).filter(e=>e.blocking!==false)];
  const attackTargets = state => civilians(state).map(e => e.houseId ? findTarget(state, e.houseId) : e).filter(active);
  const validAspect = aspect => Number.isFinite(aspect) && aspect > 0 ? aspect : rules.aspect;
  // Positions use board percentages. Equal pixel distances must have equal costs;
  // the scale preserves the original range area as the board changes shape.
  const metricScale = aspect => Math.sqrt(validAspect(aspect) / rules.aspect);
  const distance = (a, b, aspect = rules.aspect) => {
    aspect = validAspect(aspect);
    return Math.hypot((a.x - b.x) * aspect, a.y - b.y) / metricScale(aspect);
  };
  const belongsTo = (entity, team) => entity.team === team || team === 'knight' && entity.team === 'civilian';
  const alliedTransit = actor => actor.team === 'civilian' || actor.kind === 'knight' && mounted(actor);
  const canPassThrough = (actor, other) => alliedTransit(actor) && !structure(other) && belongsTo(other, 'knight');
  const controlled = (state, entity) => !!(state && active(entity) && !structure(entity) && (state.practice || belongsTo(entity, state.role)));
  const point = entity => ({ x: entity.x, y: entity.y });
  const hopeCost = (type, actor) => actor?.kind === 'knight' ? rules.knightHopeCosts[type] || 0 : 0;
  const hopeMax = state => state?.practice ? 6 : ({meadow:6,approach:7,village:8,outskirts:9,finale:9}[state?.stageId] || 6);
  const hopeRegen = state => state ? civilians(state).length : 0;
  const startingSpiritCount = (stageId, carry, authoredCount=0) => {
    const base={meadow:1,approach:2,village:2,outskirts:3}[stageId]||0;
    return carry ? (carry.spirits||[]).length+base : base;
  };
  const interception = state => state?.ruleset === 'interception';
  const upgraded = (state, actor, type) => !!state?.upgrades?.[actor?.team]?.includes(type);
  const skillCharges = (state, actor, type) => Math.max(0,(type==='burn'?rules.hellfireCharges:type==='inspire'?rules.inspireCharges:type==='bombard'?rules.bombardCharges:1)-Number(state?.skillUses?.[actor?.id + ':' + type]||0));
  const skillUsed = (state, actor, type) => skillCharges(state,actor,type)===0;
  function protects(state,knight,resident,at=resident) {
    return !!(active(knight)&&knight.hp>0&&knight.guard&&active(resident)&&resident.team==='civilian'&&!resident.houseId&&knight.guardTargetId===resident.id&&distance(knight,at,state.fieldAspect)<=abilityRange(state,'guard',knight)+1e-8);
  }
  function damageOf(state,actor) {
    const base=Math.max(0,Number(actor?.damage)||0),knight=find(state,'knight');
    return base+(defender(actor)&&active(actor)&&active(knight)&&knight.inspiring&&distance(knight,actor,state.fieldAspect)<=rules.inspireRadius+1e-8?1:0);
  }
  function hopeRequired(state,type,actor) {
    const cost=hopeCost(type,actor);
    return cost+(cost&&type!=='last-charge'?rules.hopeReserve:0);
  }
  const hopeAffordable=(state,type,actor)=>!!state&&(state.practice||state.combatHope>=hopeRequired(state,type,actor));
  function availableSkills(state, actor) {
    if (!actor || !['knight','wizard'].includes(actor.kind)) return [];
    const choices = actor.kind === 'knight' ? ['inspire','sweep','bombard','renewal',...(!state.deferFinale&&!state.finale?['dash','rally']:[])] : ['burn','snare'];
    return choices.filter(type=>upgraded(state,actor,type)).concat(actor.kind==='knight'&&state.finaleReady?['last-charge']:[]);
  }
  function abilityRange(state,type,actor,target) {
    if(type==='bombard'){
      const b=fieldBounds(state);
      return distance({x:b.left,y:b.top},{x:b.right,y:b.bottom},state.fieldAspect);
    }
    const base=type==='guard'?rules.guardRadius:type==='inspire'?rules.inspireRadius:type==='sweep'?rules.sweepRadius:type==='shoot'?rules.archerRange:type==='strike'?(actor?.kind==='spearman'?rules.spearRange:rules.strikeRange):type==='summon'?rules.summonRange:rules.castRange;
    const range=base + (['knight','wizard'].includes(actor?.kind)&&['guard','strike','cast','burn','snare'].includes(type)&&upgraded(state,actor,'longreach')?8:0);
    return type==='strike'&&actor&&target&&!structure(target)?Math.max(range,separation(state,actor,target)+.8):range;
  }
  const moveRange = (state, actor, type) => (actor?.kind === 'minion' ? rules.minionMoveRange + (upgraded(state,actor,'pursuit')?8:0) : interception(state) && actor?.team === 'civilian' ? (actor.houseExitStep&&actor.actionsLeft<=0 ? rules.shelterBonusRange : actor.hesitatesUntil>=state.turn && !protects(state,find(state,'knight'),actor) ? 6 : rules.residentRange) : rules.moveRange) * (actor?.slowed ? .5 : 1) * (type==='dash'||actor?._dashPreview ? 1.75 : 1);
  function areaRadius(state, actor, type) {
    return type==='bombard'?rules.bombardRadius:actor?.kind==='wizard'&&upgraded(state,actor,'wide-magic')&&['cast','burn','summon'].includes(type)?rules.spellAreaRadius:0;
  }
  function areaCenter(state,action) {
    if(Number.isFinite(action.x)&&Number.isFinite(action.y))return {x:action.x,y:action.y};
    const target=findTarget(state,action.targetId);return target?point(target):null;
  }
  function areaTargets(state,action) {
    const actor=find(state,action.actorId),center=areaCenter(state,action),radius=areaRadius(state,actor,action.type);
    if(!center||!radius)return [];
    const candidates=action.type==='summon'?state.entities.filter(isRaisable):[...state.entities,...(state.houses||[])].filter(e=>active(e)&&!e.houseId&&(action.type==='bombard'?e.team==='wizard':e.team==='knight'||e.team==='civilian'||structure(e)));
    return candidates.filter(e=>distance(e,center,state.fieldAspect)<=radius+1e-8);
  }
  function lifeDrain(state,actor,target,previousHp,action,events) {
    if(state.practice||actor.kind!=='wizard'||!upgraded(state,actor,'life-drain')||action.burnTick||structure(target)||!['cast','area-impact'].includes(action.type))return;
    const amount=Math.min(Math.max(0,previousHp-target.hp),2-(actor.drainedThisTurn||0),8-actor.hp);
    if(amount<=0)return;
    actor.hp+=amount;actor.maxHp=Math.max(actor.maxHp,actor.hp);actor.drainedThisTurn=(actor.drainedThisTurn||0)+amount;
    emit(state,events,{type:'heal',actorId:actor.id,targetId:actor.id,from:point(target),to:point(actor),amount,lifeDrain:true});
  }
  function renewAllies(state,actor,events) {
    const targets=state.entities.filter(e=>active(e)&&belongsTo(e,'knight')||e.team==='civilian'&&isRaisable(e));
    emit(state,events,{type:'renewal',actorId:actor.id,from:point(actor),to:point(actor)});
    for(const target of targets){
      const revived=!active(target),from=point(target);
      if(revived){const at=resurrectionPoint(state,target,target);if(!at)continue;Object.assign(target,at,{status:'active',houseId:null,sheltered:false,guard:false,movesLeft:1,actionsLeft:1});delete target.burning;delete target.fireKind;state.lost=Math.max(0,state.lost-1);}
      target.maxHp=Math.max(1,target.maxHp||1)+1;
      target.hp=revived?Math.min(2,target.maxHp):Math.min(target.maxHp,target.hp+1);
      emit(state,events,{type:'heal',actorId:actor.id,targetId:target.id,from,to:point(target),amount:revived?target.hp:1,revived});
    }
  }
  function actionAvailable(state, actor, type) {
    if (!active(actor)) return false;
    if (defender(actor) && !['move',actor.kind==='archer'?'shoot':'strike'].includes(type)) return false;
    if (['burn','snare','dash','rally','inspire','sweep','bombard','renewal','last-charge'].includes(type)) {
      if (!availableSkills(state,actor).includes(type)) return false;
      if (!state.practice&&['burn','snare','rally','inspire','bombard','renewal'].includes(type)&&skillUsed(state,actor,type)) return false;
      if (type==='last-charge') return !!state.finaleReady&&(!state.deferFinale||state.finale===true);
    }
    if (state.deployment && actor.id === 'wizard' && type === 'summon') return true;
    if (actor.houseId && !['move', 'leave'].includes(type)) return false;
    if(type==='guard')return actor.kind==='knight'&&(state.practice||(!actor.guard&&!actor.guardUsedThisTurn));
    if(type==='hide'&&interception(state)&&!state.practice&&actor.hideUsed)return false;
    if (!interception(state)) return state.ap >= (type === 'summon' ? 2 : 1);
    if (actor.kind === 'minion' && type !== 'move' && type !== 'strike') return false;
    if (state.practice) return true;
    if(type==='cast' && upgraded(state,actor,'doublecast') && actor.castsThisTurn===1)return true;
    if(type==='strike'&&actor.kind==='knight'&&upgraded(state,actor,'double-strike')&&actor.strikesThisTurn===1)return true;
    return actor.team === 'civilian' ? actor.actionsLeft > 0 || type==='move'&&!!actor.houseExitStep : type === 'move' ? actor.movesLeft > 0 : actor.actionsLeft > 0;
  }

  function entity(id, kind, team, x, y, hp) {
    return { id, kind, team, x, y, hp, maxHp: hp, damage: kind === 'knight' || kind === 'spearman' ? 2 : kind === 'archer' || team === 'wizard' ? 1 : 0, status: 'active', guard: false, sheltered: false, movesLeft: 1, actionsLeft: 1, reactionReady: kind === 'minion' };
  }
  function create(role, seed, practice = false, fieldAspect = rules.aspect, ruleset = 'classic', options = {}) {
    if(options.stageId==='finale')options={...options,stageId:'outskirts',finale:true};
    const state = {
      version: 1, ruleset, practice: practice === true, role: role === 'knight' ? 'knight' : 'wizard', fieldAspect: validAspect(fieldAspect),
      phase: 'player', turn: 1, ap: rules.actions, combatHope: practice === true ? 6 : 3,
      rescued: 0, lost: 0, souls: 0, summons: 0, outcome: null, retreat: null, randomSeed: Number.isFinite(seed) ? seed >>> 0 : 0x6d2b79f5,
      recruitSeed: Number.isFinite(seed) ? seed >>> 0 : 0x6d2b79f5,
      deferFinale:options.deferFinale===true||options.campaignFinale===true,finale:options.finale===true,
      houses: options.houses ? [
        { id: 'house-north', kind: 'house', team: 'neutral', x: 37, y: 20, hp: rules.houseHp, maxHp: rules.houseHp, bodyRadius: 5, status: 'active' },
        { id: 'house-south', kind: 'house', team: 'neutral', x: 37, y: 80, hp: rules.houseHp, maxHp: rules.houseHp, bodyRadius: 5, status: 'active' }
      ] : [],
      entities: [
        entity('knight', 'knight', 'knight', 45, 50, 5),
        entity('wizard', 'wizard', 'wizard', 79, 50, 5),
        entity('villager', 'villager', 'civilian', 31, 26, 1),
        entity('mother', 'mother', 'civilian', 33, 50, 1),
        entity('other', 'other', 'civilian', 31, 74, 1),
        entity('minion', 'minion', 'wizard', 62, 29, 2),
        entity('minion2', 'minion', 'wizard', 62, 71, 2)
      ]
    };
    if (state.houses.length) state.entities.filter(e => e.kind === 'minion').forEach(e => { e.actionsLeft = 1; });
    if ((options.meadow || options.stageId) && interception(state)) {
      const unitX = metricScale(state.fieldAspect) / state.fieldAspect;
      const residentX = Math.min(67, exitAt(state) + 42 * unitX);
      for (const e of civilians(state)) e.x = residentX;
      Object.assign(find(state, 'knight'), { x: residentX - 12 * unitX, y: 50 });
      Object.assign(find(state, 'wizard'), { x: Math.min(86, residentX + 55 * unitX), y: 50 });
      const bounds = { left: exitAt(state) + 4 * unitX, right: residentX - 15 * unitX, top: 20, bottom: 80 };
      state.meadow = { deploymentBounds: bounds };
      for (const [i, id] of ['minion', 'minion2'].entries()) {
        Object.assign(find(state, id), { x: (bounds.left + bounds.right) / 2, y: i ? 74 : 26 });
      }
      if (state.role === 'wizard' && !state.practice) {
        state.deployment = ['minion', 'minion2'];
        state.meadow.openingPending = true;
        state.entities.filter(e => e.kind === 'minion').forEach(e => { e.status = 'unmanifested'; });
      }
    }
    if (['meadow','approach','village','outskirts'].includes(options.stageId)) configureCampaign(state, options);
    configureKnight(state,options);
    if(options.finale)configureFinale(state,options);
    else if(state.deferFinale&&state.stageId==='outskirts'&&!civilians(state).length&&active(find(state,'knight'))){state.phase='player';finish(state,[],'finale-ready');}
    return state;
  }
  function configureKnight(state,options) {
    const knight=find(state,'knight'),prior=options.carry?.knightMount;
    if(!knight)return;
    if(prior){const hp=prior.status==='fallen'?0:Math.max(0,Math.min(rules.mountHp,Number(prior.hp)||0));knight.mount={hp,maxHp:rules.mountHp,status:hp<=0?'fallen':prior.status==='dismounted'?'dismounted':'active'};}
    else if(upgraded(state,knight,'horse'))knight.mount={hp:rules.mountHp,maxHp:rules.mountHp,status:'active'};
    if(mounted(knight))knight.movesLeft=2;
  }
  function configureFinale(state,options) {
    const carry=options.carry||{},knight=find(state,'knight');
    state.finaleContext=clone(carry);state.deferFinale=true;state.finale=true;
    state.campaignTotals=clone(options.finaleTotals||{saved:(Number(carry.previousEscaped)||0)+(Number(carry.escaped)||0),lost:Number(carry.lost)||0,stranded:(Number(carry.previousStranded)||0)+(Number(carry.remaining)||0),souls:soulCount(carry),originalTotal:carry.originalTotal||5});
    const carried=new Set(carry.survivorIds||[]),prior=new Map(state.entities.filter(e=>e.team==='civilian').map(e=>[e.id,e]));
    let legacyPending=Math.max(0,Number(carry.remaining)||0);state.finalePendingEscapeIds=[];
    state.entities=state.entities.filter(e=>e.team!=='civilian');
    for(const id of carried){
      const old=carry.residents?.find(e=>e.id===id),resident=prior.get(id)||entity(id,old?.kind||'villager','civilian',fieldBounds(state).left,50,old?.maxHp||1);
      if(old){resident.hp=old.hp;resident.maxHp=old.maxHp;}
      const pending=old?.status?['active','retreated'].includes(old.status):legacyPending>0;
      if(pending){state.finalePendingEscapeIds.push(id);legacyPending=Math.max(0,legacyPending-1);}
      resident.status=pending?'retreated':'escaped';resident.houseId=null;state.entities.push(resident);
    }
    if(knight?.mount?.status==='active')knight.mount.status='dismounted';
    if(knight){knight.movesLeft=1;knight.guard=false;knight.guardTargetId=null;knight.inspiring=false;if(carry.knightHp===0){knight.hp=0;knight.status='fallen';}}
    delete state.arrivals;delete state.deployment;
    if(state.meadow){state.meadow.openingPending=false;state.meadow.cinematic=false;}
    state.finaleInitialHope=Math.max(rules.hopeReserve,state.combatHope);state.combatHope=rules.hopeReserve;state.finaleReady=!!(active(knight)&&knight.hp>0);
    if(state.finaleReady)knight.hp=1;
    state.phase='player';state.outcome=null;
    const layout=options.finaleLayout&&w.ZargotaToyLayouts?.normalize(options.finaleLayout);
    state.bounds=layout?.bounds||{left:2,right:98,top:8,bottom:92};
    if(layout){state.houses=[];state.props=layout.objects.filter(w.ZargotaToyLayouts.isProp).map(o=>({id:o.id,kind:o.kind,x:o.x,y:o.y,bodyRadius:o.radius,visualSize:o.size,rotation:o.rotation,image:w.ZargotaToyLayouts.picture(o),blocking:o.blocking,status:'active'}));}
    const wizard=find(state,'wizard'),spirits=state.entities.filter(e=>e.kind==='minion'&&active(e)),bounds=fieldBounds(state);
    const slots=layout?.objects.filter(o=>o.kind==='minion');
    const count=slots?slots.length:finaleFormation.length;
    while(spirits.length<count){let id='finale-reinforcement-'+(spirits.length+1);while(find(state,id))id+='-extra';const spirit=entity(id,'minion','wizard',60,50,2);spirit.cinematicOnly=true;state.entities.push(spirit);spirits.push(spirit);}
    const place=(actor,x,y)=>Object.assign(actor,{x:Math.max(bounds.left,Math.min(bounds.right,x)),y:Math.max(bounds.top,Math.min(bounds.bottom,y))});
    const knightSlot=layout?.objects.find(o=>o.kind==='knight'),wizardSlot=layout?.objects.find(o=>o.kind==='wizard');
    place(knight,knightSlot?.x??50,knightSlot?.y??52);place(wizard,wizardSlot?.x??74,wizardSlot?.y??52);
    state.finaleKnightStart=knightSlot?.entry||{x:75,y:50};
    const residents=state.entities.filter(e=>e.team==='civilian'),residentSlots=layout?.objects.filter(w.ZargotaToyLayouts.isResident)||[];
    state.finaleResidentStarts=Object.fromEntries(residents.map((e,i)=>[e.id,residentSlots[i]?{x:residentSlots[i].x,y:residentSlots[i].y}:{x:19+i*4,y:40+i*7}]));
    state.finaleArrivals=[];
    for(const [i,spirit] of spirits.entries()){
      const slot=slots?slots[i]:finaleFormation[i],position=slot&&[slot.x,slot.y];
      if(!position){spirit.status='retreated';continue;}
      place(spirit,...position);
      const side=slot?.entry?.x>=98?'right':slot?.entry?.x<=0?'left':slot?.entry?.y>=98?'bottom':'top';
      state.finaleArrivals.push({actorId:spirit.id,side,from:slot?.entry||{x:side==='right'?100:spirit.x,y:side==='top'?1:side==='bottom'?99:spirit.y},to:point(spirit)});
    }
    state.finaleArrivals.push({actorId:wizard.id,side:'right',from:wizardSlot?.entry||{x:106,y:wizard.y},to:point(wizard)});
    if(!state.finaleReady)finish(state,[],'overrun');
  }
  function finaleEscape(state,id){
    if(!state?.finale||state.phase!=='player')return {state,events:[],error:'ended'};
    const resident=find(state,id);
    if(!resident||resident.team!=='civilian'||resident.hp<=0)return {state,events:[],error:'invalid-target'};
    if(!state.finalePendingEscapeIds?.includes(id))return {state,events:[],error:null};
    const next=clone(state),events=[],target=find(next,id);target.status='escaped';next.finalePendingEscapeIds=next.finalePendingEscapeIds.filter(value=>value!==id);
    if(next.campaignTotals.stranded>0){next.campaignTotals.stranded--;next.campaignTotals.saved++;}
    emit(next,events,{type:'save',actorId:id,to:point(target),finale:true});
    return {state:next,events,error:null};
  }
  function configureCampaign(state, options) {
    state.stageId=options.stageId;state.upgrades=clone(options.upgrades||{knight:[],wizard:[]});state.skillUses={};
    state.upgrades.wizard=(state.upgrades.wizard||[]).map(id=>id==='reinforce'?'pursuit':id);
    // Physical scenery shares the same obstacle geometry as preview, movement and summoning.
    const hay = {meadow:[[29,18],[54,80],[70,26]],approach:[[52,18],[57,83]],village:[[80,82]],outskirts:[]};
    const propScale=rules.aspect*metricScale(state.fieldAspect)/state.fieldAspect;
    state.props=(hay[state.stageId]||[]).map(([x,y],i)=>({id:'hay-'+i,kind:'haystack',x:exitAt(state)+(x-exitAt(state))*propScale,y,bodyRadius:4,status:'active'}));
    const carry=options.carry;state.souls=soulCount(carry);
    state.necromancy=true;state.originalTotal=carry?.originalTotal||5;
    state.previousEscaped=Math.max(0,Number(carry?.previousEscaped)||0);
    state.previousStranded=Math.max(0,Number(carry?.previousStranded)||0);
    state.entities.push(entity('resident4','villager','civilian',45,38,1),entity('resident5','other','civilian',50,62,1));
    if(carry){
      const allowed=new Set(carry.survivorIds||[]);
      for(const id of allowed)if(!find(state,id)){const prior=carry.residents?.find(e=>e.id===id);const resident=entity(id,prior?.kind||'villager','civilian',40,50,prior?.maxHp||1);resident.hp=prior?.hp||resident.maxHp;state.entities.push(resident);}
      state.entities=state.entities.filter(e=>e.team!=='civilian'||allowed.has(e.id));
      state.combatHope=Math.max(rules.hopeReserve,Math.min(hopeMax(state),Math.round(Number(carry.combatHope))||rules.hopeReserve));
      state.previousLost=Math.max(0,Number(carry.lost)||0);
    }else state.previousLost=0;
    const stageOrder=['meadow','approach','village','outskirts'],stageIndex=Math.max(0,stageOrder.indexOf(state.stageId));
    const previousIndex=stageOrder.indexOf(carry?.stageId);
    const nextBattle=!!carry&&!state.finale&&(previousIndex<0?stageIndex>0:stageIndex>previousIndex);
    const knightGrowth=state.finale&&carry?0:carry?(previousIndex<0?(stageIndex>0?1:0):Math.max(0,stageIndex-previousIndex)):stageIndex;
    state.knightStageGrowth=knightGrowth;
    for(const id of ['knight','wizard']){
      const hero=find(state,id),maximum=(carry?.[id+'MaxHp']||5)+(id==='knight'?knightGrowth:0)+(upgraded(state,hero,'reinforce')&&!carry?.upgrades?.[id]?.includes('reinforce')?2:0),oldMax=carry?.[id+'MaxHp']||5;
      hero.maxHp=maximum;hero.hp=carry?Math.max(0,Math.min(maximum,(Number.isFinite(carry[id+'Hp'])?carry[id+'Hp']:1)+Math.max(0,maximum-oldMax))):maximum;
      if(nextBattle&&hero.hp>0)hero.hp=maximum;
      if(carry?.[id+'Hp']===0)hero.hp=0;
      if(hero.hp===0)hero.status='fallen';
    }
    state.initialResidents=civilians(state).length;
    if(state.stageId!=='meadow'){
      delete state.deployment;
      const layouts={
        approach:{residents:[[40,28],[46,50],[45,66],[35,42],[40,81]],knight:[43,45],wizard:[88,50],minions:[[84,24],[85,76],[79,50]],houses:[[30,28],[38,73]]},
        village:{residents:[[36,31],[42,65],[40,50],[30,44],[44,82]],knight:[48,50],wizard:[88,45],minions:[[72,50],[70,75],[70,24]],houses:[[25,31],[36,73],[62,24]]},
        outskirts:{residents:[[32,32],[34,50],[32,68],[42,23],[42,78]],knight:[45,50],wizard:[88,50],minions:[[61,24],[70,50],[61,76]],houses:[]}
      },layout=layouts[state.stageId];
      const residentIds=['villager','mother','other','resident4','resident5'];
      for(const [i,resident] of civilians(state).entries()){const pos=layout.residents[residentIds.indexOf(resident.id)]||[24+(i%4)*10,20+Math.floor(i/4)*12];Object.assign(resident,{x:pos[0],y:pos[1]});const prior=carry?.residents?.find(e=>e.id===resident.id);if(prior){resident.maxHp=prior.maxHp;resident.hp=prior.hp;}}
      for(const id of ['knight','wizard'])Object.assign(find(state,id),{x:layout[id][0],y:layout[id][1]});
      state.entities=state.entities.filter(e=>e.kind!=='minion');
      const spirits=carry?(carry.spirits||[]):[{id:'minion',hp:2,maxHp:2}];
      spirits.forEach((old,i)=>{const pos=layout.minions[i%layout.minions.length],hp=upgraded(state,find(state,'wizard'),'sturdy')?3:2;
        const spirit=entity(old.id,'minion','wizard',pos[0],pos[1],hp);spirit.hp=Math.min(hp,old.hp+Math.max(0,hp-old.maxHp));state.entities.push(spirit);});
      state.summons=carry?.summons||0;
      state.houses=layout.houses.map((pos,i)=>({id:'house-'+i,kind:'house',team:'neutral',x:pos[0],y:pos[1],hp:rules.houseHp,maxHp:rules.houseHp,bodyRadius:5,status:'active'}));
      // These are local defenders, not escaped residents or travelling spirits.
      // An authored layout remains authoritative, including when it omits them.
      if(!options.layout){
        if(state.stageId==='approach')state.entities.push(entity('archer-north','archer','knight',58,29,2),entity('archer-south','archer','knight',57.5,66,2));
        if(state.stageId==='village')state.entities.push(entity('spearman-north','spearman','knight',64,36,3),entity('spearman-south','spearman','knight',72,60,3));
      }
      // Layout coordinates are authored at the reference aspect. Preserve their
      // walking/casting distances on wide screens, without changing board zoom
      // or token size. The escape edge is the shared anchor for every stage.
      const scale=metricScale(state.fieldAspect),scaleX=rules.aspect*scale/state.fieldAspect;
      for(const body of [...state.entities,...state.houses]){
        body.x=Math.max(fieldBounds(state).left,Math.min(fieldBounds(state).right,exitAt(state)+(body.x-exitAt(state))*scaleX));
      }
      if(state.role==='wizard'&&!state.practice)state.meadow.openingPending=true;
      state.entities.filter(e=>e.kind==='minion').forEach(e=>e.actionsLeft=1);
    }
    if(state.stageId==='meadow'){
      delete state.deployment;
      state.entities=state.entities.filter(e=>e.kind!=='minion'||e.id==='minion');
      const positions={villager:[32,27],mother:[34,72],other:[50,35],resident4:[53,56],resident5:[58,76],knight:[39,50],wizard:[84,48],minion:[76,62]};
      for(const e of state.entities){const pos=positions[e.id];if(pos)Object.assign(e,{x:exitAt(state)+(pos[0]-exitAt(state))*propScale,y:pos[1],status:'active'});}
      for(const id of ['other','resident4','resident5']){const e=find(state,id);if(e)e.hesitatesUntil=2;}
      if(upgraded(state,find(state,'wizard'),'sturdy')){const spirit=find(state,'minion');spirit.hp=spirit.maxHp=3;}
      state.meadow.cinematic=true;
      state.meadow.openingPending=state.role==='wizard'&&!state.practice;
    }
    if(options.layout){if(!w.ZargotaToyLayouts)throw Error('toy-layouts-not-loaded');w.ZargotaToyLayouts.apply(state,options.layout,carry,entity);}
    if(options.guaranteedArmy&&!options.finale){
      const spirits=state.entities.filter(e=>e.kind==='minion'), count=startingSpiritCount(state.stageId,carry,spirits.length);
      if(!carry&&spirits.length>count){const kept=new Set(spirits.slice(0,count).map(e=>e.id));state.entities=state.entities.filter(e=>e.kind!=='minion'||kept.has(e.id));}
      const wizard=find(state,'wizard'),hp=upgraded(state,wizard,'sturdy')?3:2;
      for(let i=spirits.length;i<count;i++){
        let id=state.stageId+'-reinforcement-'+(i+1);while(find(state,id))id+='-new';
        const spirit=entity(id,'minion','wizard',wizard.x-10,20+(i%5)*14,hp);
        spirit.spawnOverflow=true;spirit.actionsLeft=1;state.entities.push(spirit);
      }
      placeInheritedOverflow(state);
    }
    if(options.flankArrivals===true&&!state.practice&&state.stageId!=='meadow'){state.arrivalPlan=options.arrivalPlan;configureArrivals(state);}
    if(state.stageId==='outskirts'&&!state.practice&&!options.finale)state.entities.filter(e=>e.team==='civilian'&&active(e)).slice(0,2).forEach(e=>e.escapeShield=true);
    if(!state.initialResidents&&!state.practice&&!options.finale){state.phase='ended';state.outcome={reason:'overrun',result:'none-saved',rescued:0,lost:state.previousLost,remaining:0,hope:state.combatHope,ember:false};}
  }
  function postBattleRaises(state,corpse){
    // A separate, saved battle seed keeps this draw independent of combat dice
    // and stable across previews, checkpoints and reopening the allocation map.
    let hash=(state.recruitSeed??state.randomSeed??0x6d2b79f5)>>>0;
    for(const char of String(state.stageId||'')+':'+corpse.id)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
    hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
    hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
    return ((hash^(hash>>>16))>>>0)/4294967296<rules.postBattleRaiseChance;
  }
  function campaignCarry(state){
    const knight=find(state,'knight'),wizard=find(state,'wizard');
    const spirits=state.entities.filter(e=>e.kind==='minion'&&active(e)&&e.hp>0&&!e.cinematicOnly).map(e=>({id:e.id,hp:e.hp,maxHp:e.maxHp}));
    const ids=new Set(state.entities.map(e=>e.id));let summons=Number(state.summons)||0;
    // Every surviving spirit carries over; unused human bodies each get one 25% draw.
    if(!state.finale)for(const corpse of state.entities.filter(e=>isRaisable(e)&&postBattleRaises(state,e))){
      do{summons++;}while(ids.has('summoned-'+summons));
      const id='summoned-'+summons,hp=upgraded(state,wizard,'sturdy')?3:2;
      ids.add(id);spirits.push({id,hp,maxHp:hp,sourceCorpseId:corpse.id});
    }
    return {stageId:state.stageId,upgrades:clone(state.upgrades||{}),residents:state.entities.filter(e=>e.team==='civilian'&&['active','escaped','retreated'].includes(e.status)).map(e=>({id:e.id,kind:e.kind,hp:e.hp,maxHp:e.maxHp,status:e.status})),originalTotal:state.originalTotal||state.initialResidents||3,souls:soulCount(state),summons,spirits,survivorIds:state.entities.filter(e=>e.team==='civilian'&&['active','escaped','retreated'].includes(e.status)).map(e=>e.id),knightMount:knight?.mount?clone(knight.mount):null,
      knightHp:knight.hp,knightMaxHp:knight.maxHp,wizardHp:wizard.hp,wizardMaxHp:wizard.maxHp,
      combatHope:state.combatHope,lost:(state.previousLost||0)+state.lost,
      escaped:Math.max(0,Number(state.rescued)||0),remaining:remainingResidents(state),
      previousEscaped:Math.max(0,Number(state.previousEscaped)||0),previousStranded:Math.max(0,Number(state.previousStranded)||0)};
  }
  function checkDeployment(state, action) {
    const fail = error => ({ ok: false, error, cost: 0, hopeCost: 0 });
    if (!state.deployment || action?.type !== 'deploy' || action.actorId !== 'wizard') return fail('deployment-required');
    const b = state.meadow.deploymentBounds, p = { x: action.x, y: action.y };
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < b.left || p.x > b.right || p.y < b.top || p.y > b.bottom) return fail('deployment-zone');
    const spirit = find(state, state.deployment[0]);
    if (locationError(state, spirit, p, false)) return fail('occupied');
    // No resident starts inside an interception radius; placement itself never attacks.
    if (civilians(state).some(e => distance(e, p, state.fieldAspect) <= rules.interceptRadius + 3)) return fail('deployment-near');
    if (state.entities.some(e => active(e) && e.kind === 'minion' && distance(e, p, state.fieldAspect) < 18)) return fail('deployment-spacing');
    return { ok: true, error: null, cost: 0, hopeCost: 0 };
  }
  function emit(state, events, event) {
    events.push(Object.assign({}, event, { state: clone(state) }));
  }
  function hope(state, events, amount, cause, detail = {}) {
    const before = state.combatHope;
    state.combatHope = Math.max(['last-charge','last-guard'].includes(cause)?0:Math.min(before,rules.hopeReserve), Math.min(hopeMax(state), before + amount));
    if (state.combatHope !== before) emit(state, events, { ...detail, type: 'hope', from: before, to: state.combatHope, amount: state.combatHope - before, cause });
  }
  function inBounds(p, state) {
    return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= fieldBounds(state).left && p.x <= fieldBounds(state).right && p.y >= fieldBounds(state).top && p.y <= fieldBounds(state).bottom;
  }
  function segmentDistance(p, a, b, aspect) {
    aspect = validAspect(aspect);
    const px = p.x * aspect, ax = a.x * aspect, bx = b.x * aspect;
    const dx = bx - ax, dy = b.y - a.y, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (p.y - a.y) * dy) / length)) : 0;
    return Math.hypot(px - ax - dx * t, p.y - a.y - dy * t) / metricScale(aspect);
  }
  const contactEpsilon = 1e-7;
  const measuredRadius = entity => Number.isFinite(entity?.bodyRadius) && entity.bodyRadius >= 0;
  const bodyRadius = entity => measuredRadius(entity) ? entity.bodyRadius : rules.separation / 2;
  const contactGap = state => Number.isFinite(state.contactGap) && state.contactGap >= 0 ? state.contactGap : 0;
  const separation = (state, a, b) => bodyRadius(a) + bodyRadius(b) + contactGap(state);
  const minimumStep = (state, actor) => measuredRadius(actor) ? Math.max(1e-6, contactGap(state) / 8) : .5;
  function leavingOverlap(state, actor, other, p, clearance) {
    const aspect = validAspect(state.fieldAspect), before = distance(actor, other, aspect);
    if (before >= clearance - contactEpsilon || distance(p, other, aspect) <= before + contactEpsilon) return false;
    const dot = (actor.x - other.x) * (p.x - actor.x) * aspect * aspect + (actor.y - other.y) * (p.y - actor.y);
    return dot >= -contactEpsilon;
  }
  function locationError(state, actor, p, path, intermediate = false) {
    if (!inBounds(p,state)) return 'out-of-bounds';
    const others = obstacles(state, actor);
    const escaping = e => path && leavingOverlap(state, actor, e, p, separation(state, actor, e));
    if (others.some(e => !(intermediate && canPassThrough(actor, e)) && distance(e, p, state.fieldAspect) < separation(state, actor, e) - contactEpsilon && !escaping(e))) return 'occupied';
    if (path && others.some(e => {
      if (canPassThrough(actor, e)) return false;
      // Keep old save geometry unchanged until visual sizes are supplied by the stage.
      const tolerance = !measuredRadius(actor) && !measuredRadius(e) && state.contactGap == null ? .3 : 0;
      return segmentDistance(e, actor, p, state.fieldAspect) < separation(state, actor, e) - tolerance - contactEpsilon && !escaping(e);
    })) return 'path-blocked';
    return null;
  }
  // Allies allow transit, but a range-limited step must still land on free ground.
  // Back up to the entry of any allied footprint containing the endpoint;
  // repeating also handles overlapping formations without a per-pixel search.
  function freeLandingFraction(state, actor, from, to, fraction = 1) {
    if (!alliedTransit(actor)) return fraction;
    const aspect = validAspect(state.fieldAspect), scale = metricScale(aspect);
    const vx = (to.x - from.x) * aspect / scale, vy = (to.y - from.y) / scale;
    const length2 = vx * vx + vy * vy;
    if (!length2) return 0;
    const allies = obstacles(state, actor).filter(e => canPassThrough(actor, e));
    for (let pass = 0; pass <= allies.length; pass++) {
      const before = fraction;
      for (const other of allies) {
        const ox = (from.x - other.x) * aspect / scale, oy = (from.y - other.y) / scale;
        const r = separation(state, actor, other);
        if (Math.hypot(ox + vx * fraction, oy + vy * fraction) >= r - contactEpsilon) continue;
        const dot = ox * vx + oy * vy;
        const discriminant = Math.max(0, dot * dot - length2 * (ox * ox + oy * oy - r * r));
        fraction = Math.max(0, Math.min(fraction, (-dot - Math.sqrt(discriminant)) / length2));
      }
      if (fraction === before || !fraction) break;
    }
    return fraction;
  }
  function arrivalDirections(stageId) {
    return {approach:['bottom','right'],village:['bottom','right','top'],outskirts:['bottom','right','top','left']}[stageId]||[];
  }
  function arrivalSides(stageId, count, plan) {
    const sides=arrivalDirections(stageId);
    if(!sides.length||!Number.isFinite(count)||count<=0)return [];
    count=Math.floor(count);
    const allocation=Object.fromEntries(sides.map(side=>[side,0]));let left=count;
    for(const side of sides){const requested=Number.isFinite(plan?.[side])?Math.max(0,Math.floor(plan[side])):0;allocation[side]=Math.min(left,requested);left-=allocation[side];}
    while(left-->0){const side=sides.reduce((best,current)=>allocation[current]<allocation[best]?current:best,sides[0]);allocation[side]++;}
    const result=[];
    while(result.length<count)for(const side of sides)if(allocation[side]>0){result.push(side);allocation[side]--;}
    return result;
  }
  function configureArrivals(state) {
    const spirits=state.entities.filter(e=>e.kind==='minion'&&active(e)&&e.hp>0),sides=arrivalSides(state.stageId,spirits.length,state.arrivalPlan);
    state.arrivalPlan=Object.fromEntries(arrivalDirections(state.stageId).map(side=>[side,sides.filter(value=>value===side).length]));
    const bounds=fieldBounds(state),aspect=validAspect(state.fieldAspect),scale=metricScale(aspect);
    const counts=sides.reduce((all,side)=>(all[side]=(all[side]||0)+1,all),{}),ordinals={};
    const exposedResidents=civilians(state).filter(e=>!e.houseId&&!e.sheltered);
    state.arrivals=[];
    for(const [index,actor]of spirits.entries()){
      const side=sides[index],original=point(actor),others=obstacles(state,actor);
      const margin=bodyRadius(actor)+1,marginX=margin*scale/aspect,marginY=margin*scale;
      const box={left:bounds.left+marginX,right:bounds.right-marginX,top:bounds.top+marginY,bottom:bounds.bottom-marginY};
      const clear=p=>inBounds(p,state)&&others.every(other=>distance(other,p,aspect)>=separation(state,actor,other)+.5);
      const quiet=p=>exposedResidents.every(resident=>distance(resident,p,aspect)>rules.interceptRadius+.5);
      const corridor=(from,to)=>others.every(other=>segmentDistance(other,from,to,aspect)>=separation(state,actor,other)+.5);
      const horizontal=side==='bottom'||side==='top',low=horizontal?box.left:box.top,high=horizontal?box.right:box.bottom;
      const ordinal=ordinals[side]||0;ordinals[side]=ordinal+1;
      const preferred=low+(high-low)*(ordinal+1)/(counts[side]+1),candidates=[];
      if(low<=high&&box.left<=box.right&&box.top<=box.bottom){
        const samples=Math.max(8,Math.min(96,Math.ceil((high-low)*(horizontal?aspect:1)/scale/3)));
        const axes=[preferred,...Array.from({length:samples+1},(_,i)=>low+(high-low)*i/samples)];
        for(const depth of[0,4,8])for(const axis of axes){
          const to=horizontal?{x:axis,y:side==='bottom'?box.bottom-depth*scale:box.top+depth*scale}:{x:side==='left'?box.left+depth*scale/aspect:box.right-depth*scale/aspect,y:axis};
          if(to.x<box.left||to.x>box.right||to.y<box.top||to.y>box.bottom||!clear(to))continue;
          const from=horizontal?{x:axis,y:side==='bottom'?108:-8}:{x:side==='left'?-8:108,y:axis};
          if(!corridor(from,to))continue;
          candidates.push({from,to,quiet:quiet(to),score:Math.abs(axis-preferred)*(horizontal?aspect:1)/scale+depth});
        }
      }
      candidates.sort((a,b)=>Number(b.quiet)-Number(a.quiet)||a.score-b.score);
      if(candidates.length){
        const {from,to}=candidates[0];Object.assign(actor,to);
        state.arrivals.push({actorId:actor.id,side,from,to,path:[point(from),point(to)]});
        continue;
      }
      // A blocked edge is not permission to walk through scenery. Keep a safe
      // authored landing, or use the nearest free interior point as a static entry.
      const fallback=clear(original)?[original]:[];
      if(box.left<=box.right&&box.top<=box.bottom){
        const nx=Math.max(1,Math.min(48,Math.ceil((box.right-box.left)*aspect/scale/3))),ny=Math.max(1,Math.min(48,Math.ceil((box.bottom-box.top)/scale/3)));
        for(let x=0;x<=nx;x++)for(let y=0;y<=ny;y++){
          const p={x:box.left+(box.right-box.left)*x/nx,y:box.top+(box.bottom-box.top)*y/ny};
          if(clear(p))fallback.push(p);
        }
      }
      fallback.sort((a,b)=>Number(quiet(b))-Number(quiet(a))||distance(original,a,aspect)-distance(original,b,aspect));
      const to=fallback[0]||original;Object.assign(actor,to);
      state.arrivals.push({actorId:actor.id,side,from:point(to),to:point(to),path:[point(to)],static:true,reason:fallback.length?'blocked-edge':'no-safe-landing'});
    }
  }
  function prepareArrivals(state) {
    // The stage may measure larger portrait/house bodies after first render.
    // Replan only an explicitly enabled opening, before any arrival is shown.
    if(state&&!state.practice&&Array.isArray(state.arrivals)&&['approach','village','outskirts'].includes(state.stageId))configureArrivals(state);
    return state;
  }
  function summonBody(state) {
    const known = state.entities.find(e => e.kind === 'minion' && measuredRadius(e));
    return known ? { bodyRadius: known.bodyRadius } : {};
  }
  function resurrectionPoint(state, corpse, body=summonBody(state)) {
    const origin=point(corpse);
    if(!locationError(state,body,origin,false))return origin;
    // A resident's corpse is smaller than a spirit. Make room for the new
    // portrait locally without moving the killer or teleporting across the map.
    const aspect=validAspect(state.fieldAspect),scale=metricScale(aspect);
    const nearby=obstacles(state,body).filter(e=>distance(e,origin,aspect)<separation(state,body,e));
    const blocker=nearby.sort((a,b)=>distance(a,origin,aspect)-distance(b,origin,aspect))[0];
    const away=blocker?Math.atan2(origin.y-blocker.y,(origin.x-blocker.x)*aspect):0;
    const limit=bodyRadius(body)*2+contactGap(state);
    for(let radius=.25;radius<=limit+1e-8;radius+=.25){
      for(let i=0;i<48;i++){
        const angle=away+i*Math.PI/24;
        const p={x:origin.x+Math.cos(angle)*radius*scale/aspect,y:origin.y+Math.sin(angle)*radius*scale};
        if(!locationError(state,body,p,false))return p;
      }
    }
    // Dense formations can fill the corpse's immediate ring. Expand locally
    // before rejecting, still testing the complete spirit footprint.
    const outer=Math.max(14,limit*2.5);
    for(let radius=limit+.75;radius<=outer;radius+=.75){
      for(let i=0;i<32;i++){
        const angle=away+i*Math.PI/16;
        const p={x:origin.x+Math.cos(angle)*radius*scale/aspect,y:origin.y+Math.sin(angle)*radius*scale};
        if(!locationError(state,body,p,false))return p;
      }
    }
    return null;
  }
  function resolveStraightMove(state, actorId, requested) {
    const actor = state && find(state, actorId);
    if (!active(actor) || !inBounds(actor,state) || !requested || !Number.isFinite(requested.x) || !Number.isFinite(requested.y)) return null;
    const aspect = validAspect(state.fieldAspect), scale = metricScale(aspect);
    const dx = requested.x - actor.x, dy = requested.y - actor.y;
    const vx = dx * aspect / scale, vy = dy / scale, squaredLength = vx * vx + vy * vy;
    const minStep = minimumStep(state, actor);
    if (squaredLength < minStep * minStep) return null;
    let fraction = Math.min(1, moveRange(state, actor) / Math.sqrt(squaredLength));
    // Clip the same straight ray at the field edge; do not bend it along a boundary.
    if (dx > 0) fraction = Math.min(fraction, (fieldBounds(state).right - actor.x) / dx);
    if (dx < 0) fraction = Math.min(fraction, (fieldBounds(state).left - actor.x) / dx);
    if (dy > 0) fraction = Math.min(fraction, (fieldBounds(state).bottom - actor.y) / dy);
    if (dy < 0) fraction = Math.min(fraction, (fieldBounds(state).top - actor.y) / dy);
    for (const other of obstacles(state, actor)) {
      if (canPassThrough(actor, other)) continue;
      const ox = (actor.x - other.x) * aspect / scale, oy = (actor.y - other.y) / scale;
      const radius = separation(state, actor, other), originDistance = Math.hypot(ox, oy), dot = ox * vx + oy * vy;
      // A resized or legacy layout may already overlap. Only permit escape, never a deeper crossing.
      if (originDistance <= radius + contactEpsilon) {
        if (dot < -contactEpsilon) return null;
        continue;
      }
      const discriminant = dot * dot - squaredLength * (ox * ox + oy * oy - radius * radius);
      if (discriminant <= contactEpsilon * squaredLength) continue; // A tangent does not enter the neighbouring body.
      const entry = (-dot - Math.sqrt(discriminant)) / squaredLength;
      if (entry >= 0 && entry < fraction) fraction = entry;
    }
    fraction = freeLandingFraction(state, actor, actor, requested, fraction);
    if (fraction <= 0 || Math.sqrt(squaredLength) * fraction < minStep) return null;
    const destination = {
      x: Math.max(fieldBounds(state).left, Math.min(fieldBounds(state).right, actor.x + dx * fraction)),
      y: Math.max(fieldBounds(state).top, Math.min(fieldBounds(state).bottom, actor.y + dy * fraction))
    };
    return locationError(state, actor, destination, true) ? null : destination;
  }
  function resolveMove(state, actorId, requested) {
    const direct = resolveStraightMove(state, actorId, requested);
    const actor = state && find(state, actorId);
    if (!active(actor) || !requested || !Number.isFinite(requested.x) || !Number.isFinite(requested.y)) return direct;
    const aspect = validAspect(state.fieldAspect), scale = metricScale(aspect);
    const vx = (requested.x - actor.x) * aspect / scale, vy = (requested.y - actor.y) / scale;
    const length = Math.hypot(vx, vy);
    if (!length || direct && distance(actor, direct, aspect) >= Math.min(length, moveRange(state, actor)) - 1e-6) return direct;
    let best = direct, remaining = direct ? distance(direct, requested, aspect) : length;
    // Slide along a touching rim when the pointer has a sideways component.
    // Every candidate is still a swept, collision-checked straight step. Never
    // teleport through a body or choose an arbitrary side for a head-on request.
    for (const other of obstacles(state, actor)) {
      if (canPassThrough(actor, other)) continue;
      const ox = (actor.x - other.x) * aspect / scale, oy = (actor.y - other.y) / scale;
      const gap = Math.hypot(ox, oy), radius = separation(state, actor, other);
      if (!gap || gap > radius + Math.max(contactGap(state), .25)) continue;
      const nx = ox / gap, ny = oy / gap, inward = vx * nx + vy * ny;
      if (inward >= -contactEpsilon) continue;
      const tx = vx - inward * nx, ty = vy - inward * ny;
      if (Math.hypot(tx, ty) < length * .08) continue;
      const candidate = resolveStraightMove(state, actorId, { x: actor.x + tx * scale / aspect, y: actor.y + ty * scale });
      if (!candidate) continue;
      const left = distance(candidate, requested, aspect);
      if (left < remaining - 1e-6) { best = candidate; remaining = left; }
    }
    return best;
  }
  // Cache obstacle visibility, not the pointer: cursor movement only connects
  // the two endpoints and runs a bounded shortest-path search.
  let routeCache = null;
  const routeCaches = new Map();
  function planMove(state, actorId, requested, previous = null, type = 'move') {
    if(type==='dash'){
      const preview=clone(state),actor=find(preview,actorId);if(!actor)return null;actor._dashPreview=true;
      return planMove(preview,actorId,requested,previous);
    }
    const actor = state && find(state, actorId), aspect = validAspect(state?.fieldAspect);
    if (!active(actor) || !requested || !Number.isFinite(requested.x) || !Number.isFinite(requested.y)) return null;
    const goal = {x: Math.max(fieldBounds(state).left, Math.min(fieldBounds(state).right, requested.x)), y: Math.max(fieldBounds(state).top, Math.min(fieldBounds(state).bottom, requested.y))};
    const others = obstacles(state, actor);
    // Aim inside a token means approach its rim, never occupy its center.
    for (const e of others) {
      const r = separation(state, actor, e), d = distance(goal, e, aspect);
      if (d < r) {
        // A pointer inside the portrait means approach the figure from this
        // actor's side. Projecting from the portrait centre flips the goal by
        // a whole diameter when the pointer crosses that centre.
        const base = actor, n = distance(base, e, aspect);
        if (!n) return null;
        goal.x = e.x + (base.x - e.x) * r / n;
        goal.y = e.y + (base.y - e.y) * r / n;
      }
    }
    const clear = (a, b) => !locationError(state, {...actor, x:a.x, y:a.y}, b, true);
    const routeKey = JSON.stringify([actorId,alliedTransit(actor),actor.x,actor.y,bodyRadius(actor),aspect,contactGap(state),others.map(e=>[e.id,e.x,e.y,bodyRadius(e)])]);
    let full = [point(actor), goal];
    if (!clear(actor, goal)) {
      const key = routeKey;
      routeCache = routeCaches.get(key);
      if (!routeCache) {
        const nodes = [], step = Math.PI * 2 / 16, scale = metricScale(aspect);
        // A small fixed graph, even in the unlimited summon sandbox.
        const nearby = [...others].sort((a,b) => distance(actor,a,aspect)-distance(actor,b,aspect)).slice(0,8);
        for (const e of nearby) {
          const r = (separation(state, actor, e) + .015) / Math.cos(step / 2);
          for (let j=0;j<16;j++) {
            const a = step*j, p = {x:e.x+Math.cos(a)*r*scale/aspect, y:e.y+Math.sin(a)*r*scale};
            if (!locationError(state, actor, p, false)) nodes.push(p);
          }
        }
        const edges = nodes.map(() => []);
        for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++) if (clear(nodes[i],nodes[j])) {
          const cost=distance(nodes[i],nodes[j],aspect); edges[i].push([j,cost]); edges[j].push([i,cost]);
        }
        routeCache = {key,nodes,edges};
        if(routeCaches.size>=24)routeCaches.delete(routeCaches.keys().next().value);
        routeCaches.set(key,routeCache);
      }
      const nodes=[...routeCache.nodes,point(actor),goal], start=nodes.length-2, end=start+1;
      const edges=routeCache.edges.map(e=>e.slice()); edges.push([],[]);
      for (let i=0;i<start;i++) {
        if (clear(actor,nodes[i])) edges[start].push([i,distance(actor,nodes[i],aspect)]);
        if (clear(nodes[i],goal)) edges[i].push([end,distance(nodes[i],goal,aspect)]);
      }
      if(previous?.routeKey===routeKey && previous.fullPath.length>2 && distance(previous.requested,requested,aspect)<4){
        const first=previous.fullPath[1],anchor=nodes.findIndex((p,i)=>i<start&&distance(p,first,aspect)<1e-7);
        if(anchor>=0&&clear(actor,nodes[anchor]))edges[start]=[[anchor,distance(actor,nodes[anchor],aspect)]];
      }
      const costs=nodes.map(()=>Infinity), prev=nodes.map(()=>-1), done=new Set(); costs[start]=0;
      for (let n=0;n<nodes.length;n++) {
        let u=-1; for(let i=0;i<nodes.length;i++) if(!done.has(i)&&(u<0||costs[i]<costs[u])) u=i;
        if(u<0||!Number.isFinite(costs[u])||u===end) break;
        done.add(u); for(const [v,cost] of edges[u]) if(costs[u]+cost<costs[v]) {costs[v]=costs[u]+cost;prev[v]=u;}
      }
      if (Number.isFinite(costs[end])) { full=[]; for(let i=end;i!==-1;i=prev[i]) full.unshift(nodes[i]); }
      else { const stop=resolveStraightMove(state,actorId,requested); if(!stop)return null;full=[point(actor),stop]; }
      // Preserve the current bypass while the pointer moves locally. Two
      // nearly equal routes must not alternate around opposite sides of a
      // figure. The caller owns this preview history; AI/rule calls stay pure.
      if(previous?.routeKey===routeKey && distance(previous.requested,requested,aspect)<4){
        const old=previous.fullPath;let prefix=0,best=null,bestLength=Infinity;
        for(let i=1;i<old.length-1;i++){
          prefix+=distance(old[i-1],old[i],aspect);
          if(clear(old[i],goal)){
            const length=prefix+distance(old[i],goal,aspect);
            if(length<bestLength){bestLength=length;best=[...old.slice(0,i+1),goal];}
          }
        }
        if(best)full=best;
      }
    }
    let left=moveRange(state,actor); const path=[full[0]];
    for(let i=1;i<full.length;i++) {
      const a=path.at(-1), b=full[i], d=distance(a,b,aspect);
      if(d<1e-8)continue;
      if(d>left) {
        const fraction=freeLandingFraction(state,actor,a,b,left/d);
        if(fraction>0)path.push({x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction});
        left-=d*fraction;break;
      }
      path.push(point(b));left-=d;
    }
    const length=moveRange(state,actor)-left;
    if(length<minimumStep(state,actor))return null;
    const complete=distance(path.at(-1),goal,aspect)<1e-6;
    return {...path.at(-1), path, fullPath:full, length, requested:point(requested), complete, routeKey};
  }
  function placeInheritedOverflow(state) {
    const b=fieldBounds(state);
    for(const actor of state.entities.filter(e=>e.spawnOverflow&&active(e))){
      const candidates=[];
      for(let y=b.top;y<=b.bottom;y+=2)for(let x=b.left;x<=b.right;x+=2){const p={x,y};if(!locationError(state,actor,p,false))candidates.push(p);}
      candidates.sort((a,b)=>distance(actor,a,state.fieldAspect)-distance(actor,b,state.fieldAspect));
      if(candidates.length){Object.assign(actor,candidates[0]);delete actor.spawnOverflow;}
    }
  }
  function planEnter(state, actorId, houseId) {
    const actor = find(state, actorId), house = findTarget(state, houseId);
    if (!active(actor) || actor.team !== 'civilian' || actor.houseId || house?.kind !== 'house' || !active(house) || occupant(state, house)) return null;
    if (distance(actor, house, state.fieldAspect) <= separation(state, actor, house) + .05) return { x: actor.x, y: actor.y, path: [point(actor)], length: 0 };
    const route = planMove(state, actorId, house);
    return route && distance(route, house, state.fieldAspect) <= separation(state, actor, house) + .05 ? route : null;
  }
  function shelterCover(state, at) {
    return state.entities.some(e=>active(e)&&(e.kind==='knight'||defender(e))&&distance(e,at,state.fieldAspect)<=rules.shelterCoverRadius);
  }
  function shelterDanger(state, at) {
    return state.entities.some(e=>active(e)&&e.team==='wizard'&&distance(e,at,state.fieldAspect)<=(e.kind==='wizard'?rules.shelterCoverRadius:rules.interceptRadius+6));
  }
  function playerDefeated(state,role=state?.role) {
    if(!state||state.practice||state.finale||state.phase!=='ended')return false;
    const hero=find(state,role==='knight'?'knight':'wizard');
    return !!hero&&(hero.status==='fallen'||hero.hp<=0);
  }
  function pressingAttack(state) {
    const opponents=state.entities.filter(e=>active(e)&&e.team==='wizard');
    return active(find(state,'knight'))&&(opponents.length===1&&opponents[0].kind==='wizard'||state.entities.filter(e=>active(e)&&(e.kind==='knight'||defender(e))).length>opponents.length);
  }
  function planLeave(state, actorId) {
    const actor = find(state, actorId), house = actor?.houseId && findTarget(state, actor.houseId);
    if (!active(house)) return null;
    const scale = metricScale(state.fieldAspect), radius = separation(state, actor, house) + .1, exits=[];
    for (const angle of [Math.PI, -Math.PI / 2, Math.PI / 2, 0, Math.PI * .75, -Math.PI * .75, Math.PI * .25, -Math.PI * .25]) {
      const goal = { x: house.x + Math.cos(angle) * radius * scale / state.fieldAspect, y: house.y + Math.sin(angle) * radius * scale };
      if (!locationError(state, actor, goal, true) && distance(actor, goal, state.fieldAspect) <= Math.max(moveRange(state, actor), radius)+1e-8) exits.push({ ...goal, path: [point(actor), goal] });
    }
    // Prefer an unthreatened door; retain a legal emergency exit if all sides are dangerous.
    return exits.find(exit=>!shelterDanger(state,exit)&&!interceptionPreview(state,actor.id,exit.path)?.unsafe)||exits[0]||null;
  }
  function checkInternal(state, action, team) {
    const fail = (error, requestedHope = 0) => ({ ok: false, error, cost: 0, hopeCost: requestedHope });
    if (!state || state.phase !== 'player') return fail('ended');
    if(state.finale&&action?.type!=='last-charge')return fail('finale-scripted');
    if (action?.type === 'deploy') return checkDeployment(state, action);
    if (!action || typeof action !== 'object' || !['move', 'strike', 'shoot', 'guard', 'cast', 'summon', 'hide', 'enter', 'leave','burn','snare','dash','rally','inspire','sweep','bombard','renewal','last-charge'].includes(action.type)) return fail('invalid-action');
    const actor = find(state, action.actorId);
    if (!active(actor)) return fail('actor-missing');
    if (!state.practice && !belongsTo(actor, team) && !(state.finale && action.type==='last-charge' && actor.kind==='knight')) return fail('not-controlled');
    if (defender(actor) && !['move',actor.kind==='archer'?'shoot':'strike'].includes(action.type)) return fail('invalid-action');
    if (actor.team === 'civilian' && !['hide', 'enter', 'leave'].includes(action.type) && !((interception(state) || state.houses?.length) && action.type === 'move')) return fail('invalid-action');
    if(['burn','snare','dash','rally','inspire','sweep','bombard','renewal'].includes(action.type)){
      if(!availableSkills(state,actor).includes(action.type))return fail('skill-locked');
      if(!state.practice&&['burn','snare','rally','inspire','bombard','renewal'].includes(action.type)&&skillUsed(state,actor,action.type))return fail('skill-used');
    }
    if(action.type==='last-charge'){
      if(actor.kind!=='knight'||!state.finaleReady||(state.deferFinale&&!state.finale))return fail('finale-not-ready');
      if(!hopeAffordable(state,'last-charge',actor))return fail('insufficient-hope',1);
      return {ok:true,error:null,cost:0,hopeCost:0};
    }
    const cost = action.type==='guard'?0:!interception(state) && action.type === 'summon' ? 2 : 1;
    if (!actionAvailable(state,actor,action.type)) return fail(interception(state) ? 'unit-action-spent' : 'insufficient-actions');
    if(areaRadius(state,actor,action.type)){
      const center=areaCenter(state,action);
      if(!center||!inBounds(center,state))return fail('out-of-bounds');
      if(distance(actor,center,state.fieldAspect)>abilityRange(state,action.type,actor)+1e-8)return fail('out-of-range');
      const targets=areaTargets(state,action);
      if(!targets.length)return fail(action.type==='summon'?'corpse-required':'target-missing');
      if(action.type==='summon'&&!targets.some(e=>resurrectionPoint(state,e)))return fail('occupied');
      if(!hopeAffordable(state,action.type,actor))return fail('insufficient-hope',hopeRequired(state,action.type,actor));
      return {ok:true,error:null,cost:state.practice?0:cost,hopeCost:state.practice?0:hopeCost(action.type,actor)};
    }
    if(action.type==='renewal'){
      if(actor.kind!=='knight')return fail('invalid-action');
    }else if(action.type==='inspire'){
      if(actor.kind!=='knight')return fail('invalid-action');
      if(actor.inspiring&&!state.practice)return fail('already-inspired');
      if(hopeAffordable(state,'inspire',actor)&&!state.entities.some(e=>active(e)&&defender(e)&&distance(actor,e,state.fieldAspect)<=rules.inspireRadius))return fail('no-defenders');
    }else if(action.type==='sweep'){
      if(actor.kind!=='knight')return fail('invalid-action');
      if(!state.entities.some(e=>active(e)&&e.kind==='minion'&&distance(actor,e,state.fieldAspect)<=rules.sweepRadius+1e-8))return fail('target-missing');
    }else if(action.type==='rally'){
      if(state.combatHope>=hopeMax(state)&&!state.practice)return fail('hope-full');
    }else if(action.type==='burn'||action.type==='snare'){
      const target=findTarget(state,action.targetId);
      if(!active(target))return fail('target-missing');
      if(action.type==='burn'?!(structure(target)||target.team==='knight'||target.team==='civilian')||!!target.houseId:target.team!=='civilian'||target.houseId)return fail('invalid-target');
      if(distance(actor,target,state.fieldAspect)-(structure(target)?bodyRadius(target):0)>abilityRange(state,action.type,actor)+1e-8)return fail('out-of-range');
      if(action.type==='snare'&&target.slowed)return fail('already-slowed');
    }else if (action.type === 'enter') {
      if (actor.team !== 'civilian' || actor.houseId) return fail('invalid-action');
      const house = findTarget(state, action.targetId);
      if (!active(house) || house.kind !== 'house') return fail('invalid-target');
      if (occupant(state, house)) return fail('house-occupied');
      if (!planEnter(state, actor.id, house.id)) return fail('house-unreachable');
    } else if (action.type === 'leave') {
      if (actor.team !== 'civilian' || !actor.houseId) return fail('invalid-action');
      if (!planLeave(state, actor.id)) return fail('path-blocked');
    } else if (action.type === 'hide') {
      if (actor.team !== 'civilian') return fail('invalid-action');
      if (!state.practice && actor.sheltered) return fail('already-sheltered');
    } else if (action.type === 'move' || action.type==='dash') {
      const p = { x: action.x, y: action.y };
      if(!inBounds(p,state))return fail('out-of-bounds');
      const path = action.path == null ? [point(actor), p] : action.path;
      if (!Array.isArray(path) || path.length < 2 || path.length > 164 || path.some(q => !q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) || distance(path[0],actor,state.fieldAspect)>1e-6 || distance(path.at(-1),p,state.fieldAspect)>1e-6) return fail('invalid-action');
      let length = 0;
      for(let i=1;i<path.length;i++) {
        const error=locationError(state,{...actor,x:path[i-1].x,y:path[i-1].y},path[i],true,i<path.length-1);
        if(error)return fail(error);
        length+=distance(path[i-1],path[i],state.fieldAspect);
      }
      if (length < minimumStep(state, actor) || length > moveRange(state,actor,action.type) + 1e-8) return fail('out-of-range');
      if (actor.houseId) {
        const house = findTarget(state, actor.houseId);
        if (active(house) && distance(house, p, state.fieldAspect) < separation(state, actor, house)) return fail('occupied');
      }
    } else if (action.type === 'guard') {
      if (actor.kind !== 'knight') return fail('invalid-action');
      if (!state.practice && actor.guard) return fail('already-guarding');
      const target=find(state,action.targetId);
      if(!active(target)||target.team!=='civilian'||target.houseId)return fail('invalid-target');
      if(distance(actor,target,state.fieldAspect)>abilityRange(state,'guard',actor)+1e-8)return fail('out-of-range');
    } else if (action.type === 'summon') {
      if (actor.kind !== 'wizard') return fail('invalid-action');
      if (!state.practice && !state.necromancy && state.entities.filter(e => active(e) && e.kind === 'minion').length >= rules.minionLimit) return fail('minion-limit');
      const corpse=state.necromancy&&!state.practice?find(state,action.targetId):null;
      if(state.necromancy && !state.practice && !isRaisable(corpse))return fail('corpse-required');
      const p = corpse?point(corpse):{ x: action.x, y: action.y }, error = corpse?(resurrectionPoint(state,corpse)?null:'occupied'):locationError(state, summonBody(state), p, false);
      if (error) return fail(error);
      if (distance(actor, p, state.fieldAspect) > abilityRange(state,'summon',actor,corpse) + 1e-8) return fail('out-of-range');
    } else {
      const target = findTarget(state, action.targetId);
      if (!active(target)) return fail('target-missing');
      if (target.houseId) return fail('inside-house');
      if (target.team === actor.team || target.id === actor.id) return fail('invalid-target');
      if (action.type === 'cast' && actor.kind !== 'wizard') return fail('invalid-action');
      if (action.type === 'shoot' && actor.kind !== 'archer') return fail('invalid-action');
      if (action.type === 'strike' && !['knight','minion','spearman'].includes(actor.kind)) return fail('invalid-action');
      if (defender(actor) && target.team !== 'wizard') return fail('invalid-target');
      // A defensive knight screens the servants; a numerical advantage permits
      // the same ordinary strike against the exposed wizard, not a finale dash.
      if (actor.kind === 'knight' && !['minion','barricade'].includes(target.kind) && !(target.kind==='wizard'&&interception(state)&&pressingAttack(state))) return fail('invalid-target');
      if (interception(state) && actor.kind === 'minion' && !['civilian','knight','neutral'].includes(target.team)) return fail('invalid-target');
      if (distance(actor, target, state.fieldAspect) - (structure(target) ? bodyRadius(target) : 0) > abilityRange(state,action.type,actor,target) + 1e-8) return fail('out-of-range');
    }
    const requestedHope = hopeCost(action.type, actor);
    if (!hopeAffordable(state,action.type,actor)) return fail('insufficient-hope', hopeRequired(state,action.type,actor));
    return { ok: true, error: null, cost: state.practice ? 0 : cost, hopeCost: state.practice ? 0 : requestedHope };
  }
  function check(state, action) { return checkInternal(state, action, state && state.role); }
  function finish(state, events, reason) {
    if (state.phase === 'ended') return;
    const ember = state.rescued > 0;
    state.phase = 'ended'; state.ap = 0;
    const knightFallen = find(state, 'knight')?.status === 'fallen';
    const result = reason==='wizard-fallen'?'wizard-fallen':reason==='finale-ready'?'finale-ready':knightFallen ? 'knight-fallen' : civilians(state).length ? 'unfinished' : state.rescued === (state.initialResidents??3) ? 'all-saved' : state.rescued ? 'some-saved' : 'none-saved';
    state.outcome = { reason, result, rescued: state.rescued, lost: state.lost, remaining: remainingResidents(state), hope: state.combatHope, ember, knightFallen, knightRetreated: !!state.retreat, retreatCause: state.retreat?.cause || null, stageId:state.stageId||null, carry:state.stageId?campaignCarry(state):null };
    if(state.finale){state.outcome.campaignTotals=clone(state.campaignTotals);state.outcome.carry=clone(state.finaleContext);state.outcome.finale=true;}
    emit(state, events, { type: 'end', outcome: clone(state.outcome) });
  }
  function withdrawKnight(state, events, forcedCause, finishReason='escaped') {
    const knight = find(state, 'knight'), cause = forcedCause || (state.lost ? 'survivors-safe' : 'civilians-safe');
    // A lethal hit already paid last-guard; retreat must not spend the remainder again.
    if (finishReason !== 'finale-ready' && cause !== 'forced-back') hope(state, events, -state.combatHope, cause, { actorId: knight.id });
    state.retreat = { actorId: knight.id, cause, from: point(knight), to: point(knight), completed: false };
    knight.guard = false;knight.guardTargetId=null;
    // Finish the presentation outside the image, not at the playable exit line.
    // Use the complete route: retreat is not limited by this turn's move budget.
    const preview = clone(state), bounds = fieldBounds(state);
    preview.bounds = { ...bounds, left: Math.min(-12, bounds.left - 12) };
    const exits = [knight.y, bounds.top, bounds.bottom].map(y => ({ x: preview.bounds.left, y }));
    const routeToExit = () => {
      const routes = exits.map(exit => planMove(preview, knight.id, exit)?.fullPath)
        .filter(path => path && path.at(-1).x <= preview.bounds.left + 1e-6);
      const length = path => path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p, state.fieldAspect), 0);
      return routes.sort((a, b) => length(a) - length(b))[0];
    };
    let path = routeToExit();
    if (!path) {
      // The rescue shield must still let an encircled knight leave. Keep scenery
      // avoidance, but do not let surrounding figures cancel the cinematic exit.
      preview.entities = preview.entities.filter(e => e.id === knight.id);
      path = routeToExit();
    }
    // Even an editor layout with no traversable exit must visibly finish retreat.
    path ||= [point(knight), exits[0]];
    const from = point(knight), to = point(path.at(-1));
    Object.assign(knight, to); state.retreat.to = to;
    emit(state, events, { type: 'move', actorId: knight.id, from, to, path, retreating: true, cause });
    state.retreat.completed = true;
    knight.status = 'retreated';
    emit(state, events, { type: 'retreat', actorId: knight.id, from: state.retreat.from, to: point(knight), cause, completed: state.retreat.completed });
    finish(state, events, finishReason);
  }
  // Explicit editor command: preserve casualties and the army, evacuate survivors.
  function completeStageForTest(state) {
    if(!state||state.phase==='ended'||state.finale||!state.stageId||!active(find(state,'knight')))
      return {state,events:[],error:'ended'};
    const next=clone(state),events=[];
    for(const resident of civilians(next)){
      resident.status='escaped';resident.houseId=null;resident.sheltered=false;next.rescued++;
      emit(next,events,{type:'save',actorId:resident.id,to:point(resident)});
    }
    withdrawKnight(next,events,'civilians-safe',next.stageId==='outskirts'?'finale-ready':'escaped');
    return {state:next,events,error:null};
  }
  function maybeFinish(state, events) {
    if (state.phase === 'ended') return;
    const wizard=find(state,'wizard');
    if(interception(state)&&!state.finale&&wizard?.status==='fallen'&&wizard.hp<=0)finish(state,events,'wizard-fallen');
    else if (!active(find(state, 'knight'))) finish(state, events, 'overrun');
    else if(state.finale)return;
    else if (!civilians(state).length) {
      if(state.deferFinale&&state.stageId==='outskirts')withdrawKnight(state,events,state.rescued?'survivors-safe':'residents-lost','finale-ready');
      else if (state.rescued && state.stageId==='outskirts') {
        if(!state.finaleReady){state.finaleReady=true;emit(state,events,{type:'finale-ready',actorId:'knight',to:point(find(state,'knight'))});}
        if(state.role==='wizard')performLastCharge(state,events);
      }else if (state.rescued || state.stageId && state.stageId !== 'outskirts') withdrawKnight(state, events,state.rescued?undefined:'residents-lost');
      else finish(state, events, 'overrun');
    }
  }
  function rollDie(state) {
    // The seed travels with the round: replay and validation resolve the same throw.
    state.randomSeed = (Math.imul(state.randomSeed >>> 0, 1664525) + 1013904223) >>> 0;
    return 1 + Math.floor(state.randomSeed / 4294967296 * 6);
  }
  function clearShelter(state, events) {
    for (const resident of civilians(state)) {
      if (!resident.sheltered) continue;
      resident.sheltered = false;
      emit(state, events, { type: 'shelter-end', actorId: resident.id, to: point(resident), cause: 'turn' });
    }
  }
  function firstInterception(state, actorId, path) {
    const resident=find(state,actorId);
    if(!interception(state)||!active(resident)||!['civilian','knight'].includes(resident.team)||!Array.isArray(path)||path.length<2)return null;
    const aspect=validAspect(state.fieldAspect), scale=metricScale(aspect), hits=[];
    for(const spirit of state.entities.filter(e=>active(e)&&e.kind==='minion'&&e.reactionReady)){
      let travelled=0;
      for(let i=1;i<path.length;i++){
        const origin=path[i-1],b=path[i],fullLength=distance(origin,b,aspect);
        let protectedFraction=0;
        const house=resident.houseId&&findTarget(state,resident.houseId);
        if(active(house)&&distance(origin,house,aspect)<separation(state,resident,house)){
          const vx=(b.x-origin.x)*aspect/scale,vy=(b.y-origin.y)/scale,ox=(origin.x-house.x)*aspect/scale,oy=(origin.y-house.y)/scale;
          const A=vx*vx+vy*vy,B=2*(ox*vx+oy*vy),C=ox*ox+oy*oy-separation(state,resident,house)**2;
          protectedFraction=A?Math.max(0,Math.min(1,(-B+Math.sqrt(Math.max(0,B*B-4*A*C)))/(2*A))):1;
          if(protectedFraction>=1){travelled+=fullLength;continue;}
        }
        const a={x:origin.x+(b.x-origin.x)*protectedFraction,y:origin.y+(b.y-origin.y)*protectedFraction},dx=(b.x-a.x)*aspect/scale,dy=(b.y-a.y)/scale;
        const ax=(a.x-spirit.x)*aspect/scale,ay=(a.y-spirit.y)/scale,A=dx*dx+dy*dy,B=2*(ax*dx+ay*dy),C=ax*ax+ay*ay-rules.interceptRadius**2;
        if(A<1e-12)continue;
        const disc=B*B-4*A*C, t=C<=1e-8?0:disc>=0?(-B-Math.sqrt(disc))/(2*A):Infinity;
        if(t>=-1e-8&&t<=1+1e-8){
          const q=Math.max(0,Math.min(1,t)),whole=protectedFraction+(1-protectedFraction)*q;hits.push({interceptorId:spirit.id,at:{x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q},segment:i,t:whole,travel:travelled+fullLength*whole});break;
        }
        travelled+=fullLength;
      }
    }
    hits.sort((a,b)=>a.travel-b.travel||a.interceptorId.localeCompare(b.interceptorId));
    const hit=hits[0];if(!hit)return null;
    const knight=find(state,'knight');
    hit.protectedBy=protects(state,knight,resident,hit.at)?knight.id:null;
    hit.targetId=hit.protectedBy||resident.id;hit.sheltered=!hit.protectedBy&&resident.sheltered;
    hit.damage=damageOf(state,find(state,hit.interceptorId));const target=find(state,hit.targetId);hit.lethal=!state.practice&&!hit.sheltered&&target.hp+(mounted(target)?target.mount.hp:0)<=hit.damage;
    return hit;
  }
  // Preview every charged spirit, without consuming random rolls or the live shield.
  // A single shared guard does not make the remainder of a route safe.
  function interceptionPreview(state, actorId, path) {
    const first=firstInterception(state,actorId,path);
    if(!first)return null;
    const shadow=clone(state),resident=find(shadow,actorId),contacts=[];
    let remaining=path.map(point),hit=first,unsafe=false;
    while(hit){
      contacts.push({...hit});
      const target=find(shadow,hit.targetId);
      if(!hit.protectedBy||hit.lethal)unsafe=true;
      if(hit.protectedBy){target.guard=false;target.guardTargetId=null;}
      applyDamage(shadow,target,hit.damage,[],find(shadow,hit.interceptorId));
      find(shadow,hit.interceptorId).reactionReady=false;
      if(target.hp===0)break;
      if(distance(resident,hit.at,shadow.fieldAspect)>1e-8)resident.houseId=null;
      Object.assign(resident,hit.at);if(hit.targetId===resident.id)resident.sheltered=false;
      remaining=[hit.at,...remaining.slice(hit.segment)];
      hit=firstInterception(shadow,actorId,remaining);
    }
    return {...first,contacts,unsafe};
  }
  function moveWithInterception(state,actor,action,events){
    let path=(action.path||[point(actor),{x:action.x,y:action.y}]).map(point);
    let reaction=firstInterception(state,actor.id,path);
    const move=route=>{
      if(route.length<2||distance(route[0],route.at(-1),state.fieldAspect)<1e-8&&route.length===2)return;
      const from=point(actor);actor.houseId=null;Object.assign(actor,route.at(-1));emit(state,events,{type:'move',actorId:actor.id,from,to:point(actor),path:route,dash:action.type==='dash'});
    };
    while(reaction&&active(actor)&&state.phase!=='ended'){
      move([...path.slice(0,reaction.segment),reaction.at]);
      const spirit=find(state,reaction.interceptorId);spirit.reactionReady=false;
      emit(state,events,{type:'intercept',actorId:spirit.id,targetId:actor.id,from:point(spirit),to:point(actor),protectedBy:reaction.protectedBy});
      dealAttack(state,{type:'strike',targetId:actor.id,reaction:true},events,spirit);
      maybeFinish(state,events);
      path=[reaction.at,...path.slice(reaction.segment)];
      reaction=active(actor)&&state.phase!=='ended'?firstInterception(state,actor.id,path):null;
    }
    if(active(actor)&&state.phase!=='ended')move(path);
    if(active(actor)&&actor.team==='civilian'&&actor.x<=exitAt(state)&&!state.practice){actor.status='escaped';state.rescued++;emit(state,events,{type:'save',actorId:actor.id,to:point(actor)});}
    actor.slowed=false;
  }
  function applyDamage(state,target,amount,events,actor,minimumHp=0) {
    if(state.practice)return 0;
    let remaining=Math.max(0,amount);
    if(mounted(target)&&remaining){
      const fromHp=target.mount.hp,absorbed=Math.min(fromHp,remaining);
      target.mount.hp-=absorbed;remaining-=absorbed;
      emit(state,events,{type:'mount-hit',actorId:actor.id,targetId:target.id,to:point(target),amount:absorbed,damage:absorbed,fromHp,toHp:target.mount.hp});
      if(!target.mount.hp){target.mount.status='fallen';target.movesLeft=Math.min(target.movesLeft??1,1);emit(state,events,{type:'mount-fall',actorId:actor.id,targetId:target.id,to:point(target)});}
    }
    if(remaining){const before=target.hp;target.hp=Math.max(minimumHp,target.hp-remaining);const dealt=minimumHp?before-target.hp:remaining;if(dealt>0)emit(state,events,{type:'hit',actorId:actor.id,targetId:target.id,to:point(target),amount:dealt,damage:dealt,...(minimumHp?{forcedRetreat:true}:{})});}
    return remaining;
  }
  function raiseSpirit(state,events,actor,corpse,at,automatic=false){
    do{state.summons++;}while(find(state,'summoned-'+state.summons));
    if(corpse)corpse.raised=true;
    const wizard=find(state,'wizard'),minion=entity('summoned-'+state.summons,'minion','wizard',at.x,at.y,upgraded(state,wizard,'sturdy')?3:2);
    Object.assign(minion,summonBody(state));
    if(interception(state)&&!automatic){minion.movesLeft=0;minion.actionsLeft=0;minion.reactionReady=false;}
    state.entities.push(minion);
    emit(state,events,{type:'summon',actorId:actor.id,targetId:minion.id,...(corpse?{corpseId:corpse.id}:{}),automatic,from:point(actor),to:point(minion)});
    return minion;
  }
  function autoRaise(state,events,actor,corpse){
    if(state.practice||actor.team!=='wizard'||!isRaisable(corpse)||!upgraded(state,find(state,'wizard'),'auto-raise'))return;
    const at=resurrectionPoint(state,corpse);if(!at)return;
    raiseSpirit(state,events,actor,corpse,at,true);
  }
  function ignite(state,target,actor,events){
    if(target.kind==='knight')return;
    target.fireKind='hellfire';
    target.burning={sourceId:actor.id};
    emit(state,events,{type:'burn-start',actorId:actor.id,targetId:target.id,to:point(target)});
  }
  function tickBurning(state,events){
    if(state.practice||state.phase==='ended'||state.lastBurnTurn===state.turn)return;
    state.lastBurnTurn=state.turn;
    for(const target of [...(state.houses||[]),...state.entities]){
      if(state.phase==='ended')break;
      if(target.kind==='knight'){delete target.burning;continue;}
      if(!active(target)||!target.burning)continue;
      const source=find(state,target.burning.sourceId)||find(state,'wizard');
      dealAttack(state,{type:'burn-tick',targetId:target.id,burnTick:true},events,source);
    }
    maybeFinish(state,events);
  }
  function rescueResident(state,events,actor,resident){
    resident.escapeShield=false;resident.houseId=null;delete resident.burning;
    emit(state,events,{type:'rescue-shield',actorId:'knight',targetId:resident.id,from:point(find(state,'knight')),to:point(resident)});
    const from=point(resident),to={x:fieldBounds(state).left-12,y:resident.y};
    Object.assign(resident,to);resident.status='escaped';state.rescued++;
    emit(state,events,{type:'resident-escape',actorId:resident.id,from,to});
  }
  function dealAttack(state,action,events,actor) {
      const intended = findTarget(state, action.targetId), knight = find(state, 'knight');
      if (structure(intended)) {
        const amount = action.burnTick?1:action.burn?2:action.amount??damageOf(state,actor);
        emit(state, events, { type: action.type, burn:!!action.burn, actorId: actor.id, targetId: intended.id, intendedTargetId: intended.id, from: point(actor), to: point(intended), amount, damage: amount });
        intended.hp = state.practice ? intended.maxHp : Math.max(0, intended.hp - amount);
        if(action.burn&&intended.hp)ignite(state,intended,actor,events);
        emit(state, events, { type: 'hit', actorId: actor.id, targetId: intended.id, to: point(intended), amount, damage: amount });
        if (!intended.hp) {
          const resident = occupant(state, intended);
          const lethalFire=!!(action.burn||intended.burning);
          intended.fireKind=lethalFire?'hellfire':'ordinary';
          intended.status = 'ruined';intended.burned=intended.kind==='house'||lethalFire;delete intended.burning;
          if (resident) { resident.houseId = null; resident.sheltered = false; }
          emit(state, events, { type: 'house-destroyed', actorId: actor.id, targetId: intended.id, kind:intended.kind, burned:intended.burned,fireKind:intended.fireKind,residentId: resident?.id || null, to: point(intended) });
          // The burning ruin is visual after an ordinary collapse. Only a house
          // already set alight traps its occupant in the lethal fire.
          if(resident&&lethalFire&&resident.escapeShield){rescueResident(state,events,actor,resident);}else if(resident&&lethalFire){collectSoul(state,resident);resident.hp=0;resident.status='fallen';state.lost++;emit(state,events,{type:'fall',actorId:actor.id,targetId:resident.id,to:point(resident),kind:resident.kind});hope(state,events,-2,'villager-lost');autoRaise(state,events,actor,resident);}
        }
        return;
      }
      const blocked = !action.burnTick&&protects(state,knight,intended);
      const target = blocked ? knight : intended;
      const amount = action.burnTick?1:action.burn?2:action.amount??damageOf(state,actor);
      let disadvantage = null;
      if (!action.burnTick && target.team === 'civilian' && target.sheltered) {
        const rolls = [rollDie(state), rollDie(state)];
        disadvantage = { rolls, result: Math.min(...rolls), threshold: rules.hideHitThreshold };
        target.sheltered = false;
      }
      const missed = !!disadvantage && disadvantage.result < disadvantage.threshold;
      const wizardRetreat=!state.practice&&state.role==='knight'&&target.kind==='wizard'&&state.stageId&&!state.finale&&amount>=target.hp;
      const forcedRetreat=!state.practice&&target.kind==='knight'&&state.stageId&&!state.finale&&(state.stageId!=='outskirts'||state.deferFinale)&&state.combatHope>0&&amount>=target.hp+(mounted(target)?target.mount.hp:0);
      if(forcedRetreat&&!missed)hope(state,events,-1,'last-guard',{actorId:target.id});
      emit(state, events, { type: action.type, reaction: !!action.reaction, burn:!!action.burn, lastHopeGuard:forcedRetreat&&!missed, actorId: actor.id, targetId: target.id, intendedTargetId: intended.id, from: point(actor), to: point(target), amount: missed ? 0 : amount, damage: missed ? 0 : amount, missed, disadvantage });
      if (missed) {
        emit(state, events, { type: 'miss', actorId: actor.id, targetId: target.id, from: point(actor), to: point(target), disadvantage });
        return null;
      }
      if (blocked) {
        knight.guard = false;knight.guardTargetId=null;
        emit(state, events, { type: 'block', actorId: knight.id, targetId: intended.id, from: point(intended), to: point(knight), amount });
      }
      if(target.escapeShield&&target.team==='civilian'&&amount>=target.hp&&!state.practice){rescueResident(state,events,actor,target);return;}
      const previousHp=target.hp;
      if(state.practice)emit(state,events,{type:'hit',actorId:actor.id,targetId:target.id,to:point(target),amount,damage:amount});
      else applyDamage(state,target,amount,events,actor,forcedRetreat||wizardRetreat?1:0);
      lifeDrain(state,actor,target,previousHp,action,events);
      if(action.burn&&target.hp&&!forcedRetreat)ignite(state,target,actor,events);
      if(forcedRetreat)delete target.burning;
      if(wizardRetreat){target.status='retreated';emit(state,events,{type:'wizard-retreat',actorId:target.id,from:point(target),to:{x:104,y:target.y}});return;}
      if(forcedRetreat&&state.stageId!=='outskirts'){
        target.hp=1;withdrawKnight(state,events,'forced-back');return;
      }
      if(forcedRetreat&&state.stageId==='outskirts'){
        target.hp=1;
        for(const resident of civilians(state)){resident.status='retreated';resident.houseId=null;resident.sheltered=false;}
        withdrawKnight(state,events,'forced-back','finale-ready');return;
      }
      if (target.hp === 0) {
        collectSoul(state,target);
        target.status = 'fallen'; target.guard = false;
        if (target.team === 'civilian') state.lost++;
        emit(state, events, { type: 'fall', actorId: actor.id, targetId: target.id, to: point(target), kind: target.kind });
        if (target.team === 'civilian') hope(state, events, -2, 'villager-lost');
        else if (target.kind === 'knight') hope(state, events, -1, 'knight-toppled');
        autoRaise(state,events,actor,target);
      }
  }
  function perform(state, action, events, team) {
    const verdict = checkInternal(state, action, team);
    if (!verdict.ok) return verdict.error;
    const actor = find(state, action.actorId), houseBefore=actor.houseId;
    if(interception(state)){
      if(!state.practice&&!['last-charge','guard'].includes(action.type)){
        const exitStep=action.type==='move'&&actor.team==='civilian'&&actor.actionsLeft<=0&&actor.houseExitStep;
        if(exitStep)delete actor.houseExitStep;
        const bonusCast=action.type==='cast'&&actor.castsThisTurn===1&&upgraded(state,actor,'doublecast');
        const bonusStrike=action.type==='strike'&&actor.kind==='knight'&&actor.strikesThisTurn===1&&upgraded(state,actor,'double-strike');
        if(!bonusCast&&!bonusStrike&&!exitStep){if(actor.team==='civilian'||action.type!=='move')actor.actionsLeft--;else actor.movesLeft--;}
      }
    }else state.ap -= verdict.cost;
    if(action.type==='cast')actor.castsThisTurn=(actor.castsThisTurn||0)+1;
    if(action.type==='strike'&&actor.kind==='knight')actor.strikesThisTurn=(actor.strikesThisTurn||0)+1;
    if (verdict.hopeCost) hope(state, events, -verdict.hopeCost, 'skill', { actorId: actor.id, action: action.type });
    if(['burn','snare','rally','inspire','bombard','renewal'].includes(action.type)&&!state.practice){state.skillUses ||= {};const key=actor.id+':'+action.type;state.skillUses[key]=Number(state.skillUses[key]||0)+1;}
    if(action.type==='last-charge'){
      performLastCharge(state,events);return null;
    } else if(action.type==='renewal'){
      renewAllies(state,actor,events);
    } else if(areaRadius(state,actor,action.type)){
      const center=areaCenter(state,action),targets=areaTargets(state,action);
      emit(state,events,{type:'area-cast',spell:action.type,actorId:actor.id,from:point(actor),to:center,radius:areaRadius(state,actor,action.type),targetIds:targets.map(e=>e.id)});
      for(const target of targets){
        if(state.phase==='ended')break;
        if(action.type==='summon'){const at=isRaisable(target)&&resurrectionPoint(state,target);if(at)raiseSpirit(state,events,actor,target,at);}
        else if(active(target))dealAttack(state,{type:'area-impact',targetId:target.id,burn:action.type==='burn',...(action.type==='bombard'?{amount:3}:{})},events,actor);
      }
      emit(state,events,{type:'area-end',actorId:actor.id});
    } else if(action.type==='inspire'){
      actor.inspiring=true;
      emit(state,events,{type:'inspire',actorId:actor.id,targetIds:state.entities.filter(e=>defender(e)&&active(e)&&distance(actor,e,state.fieldAspect)<=rules.inspireRadius).map(e=>e.id),from:point(actor),to:point(actor),radius:rules.inspireRadius});
    } else if(action.type==='sweep'){
      const targets=state.entities.filter(e=>active(e)&&e.kind==='minion'&&distance(actor,e,state.fieldAspect)<=rules.sweepRadius+1e-8);
      emit(state,events,{type:'sweep',actorId:actor.id,targetIds:targets.map(e=>e.id),from:point(actor),to:point(actor),radius:rules.sweepRadius});
      for(const target of targets)dealAttack(state,{type:'area-impact',targetId:target.id,sweep:true},events,actor);
      emit(state,events,{type:'area-end',actorId:actor.id});
    } else if(action.type==='rally'){
      hope(state,events,2,'rally',{actorId:actor.id});
    } else if(action.type==='snare'){
      const target=findTarget(state,action.targetId);target.slowed=true;
      emit(state,events,{type:'cast',actorId:actor.id,targetId:target.id,from:point(actor),to:point(target),amount:0,damage:0,snare:true});
      emit(state,events,{type:'snare',actorId:actor.id,targetId:target.id,to:point(target)});
    } else if(action.type==='burn'){
      dealAttack(state,{...action,type:'cast',burn:true},events,actor);
    } else if (action.type === 'enter') {
      const house = findTarget(state, action.targetId), route = planEnter(state, actor.id, house.id);
      if (route.path.length > 1) {
        if (interception(state)) moveWithInterception(state, actor, route, events);
        else { const from=point(actor);Object.assign(actor,point(route));emit(state,events,{type:'move',actorId:actor.id,from,to:point(actor),path:route.path}); }
      }
      if (active(actor) && state.phase !== 'ended') {
        actor.houseId = house.id; actor.houseEnteredTurn=state.turn; delete actor.houseExitStep; actor.sheltered = false; Object.assign(actor, point(house));
        emit(state, events, { type: 'enter', actorId: actor.id, targetId: house.id, to: point(house) });
      }
    } else if (action.type === 'leave') {
      const route = planLeave(state, actor.id);
      if (interception(state)) moveWithInterception(state, actor, route, events);
      else { const from=point(actor);actor.houseId=null;Object.assign(actor,point(route));emit(state,events,{type:'move',actorId:actor.id,from,to:point(actor),path:route.path}); }
    } else if (action.type === 'hide') {
      actor.sheltered = true; if(interception(state))actor.hideUsed = true;
      emit(state, events, { type: 'hide', actorId: actor.id, to: point(actor) });
    } else if (action.type === 'move'||action.type==='dash') {
      if(interception(state))moveWithInterception(state,actor,action,events);
      else {const from = point(actor); actor.houseId = null; actor.x = action.x; actor.y = action.y;
      emit(state, events, { type: 'move', actorId: actor.id, from, to: point(actor), ...(action.path ? {path:action.path.map(point)} : {}) });}
      actor.slowed=false;
    } else if (action.type === 'guard') {
      const target=find(state,action.targetId);actor.guard=true;actor.guardUsedThisTurn=true;actor.guardTargetId=target.id;
      emit(state, events, { type: 'guard', actorId: actor.id, targetId:target.id, from:point(actor), to:point(target), radius: abilityRange(state,'guard',actor) });
    } else if (action.type === 'summon') {
      const corpse=state.necromancy&&!state.practice?find(state,action.targetId):null,p=corpse?resurrectionPoint(state,corpse):action;
      raiseSpirit(state,events,actor,corpse,p);
    } else {
      dealAttack(state,action,events,actor);
    }
    if(houseBefore&&!actor.houseId&&active(actor)){
      delete actor.houseEnteredTurn;actor.houseExitedTurn=state.turn;
      if(interception(state)&&shelterCover(state,actor)&&!state.practice)actor.houseExitStep=true;
    }
    maybeFinish(state, events);
    return null;
  }
  function performLastCharge(state,events){
    const knight=find(state,'knight'),wizard=find(state,'wizard');
    if(state.deferFinale&&!state.finale)return;
    hope(state,events,-rules.hopeReserve,'last-charge',{actorId:knight.id});
    if(state.finale&&mounted(knight))knight.mount.status='dismounted';
    const from=point(knight),stepBack={x:Math.max(fieldBounds(state).left,knight.x-3),y:knight.y};
    const to={x:Math.max(fieldBounds(state).left,wizard.x-5),y:wizard.y};
    knight.guard=false;knight.guardTargetId=null;Object.assign(knight,to);
    emit(state,events,{type:'last-charge',actorId:knight.id,targetId:wizard.id,from,stepBack,to,amount:2,damage:2});
    for(const spirit of state.entities.filter(e=>active(e)&&e.kind==='minion')){
      if(state.finale&&segmentDistance(spirit,from,to,state.fieldAspect)>bodyRadius(spirit)+bodyRadius(knight)+1)continue;
      spirit.hp=0;spirit.status='fallen';emit(state,events,{type:'fall',actorId:knight.id,targetId:spirit.id,to:point(spirit),kind:'minion',finale:true});
    }
    wizard.hp=Math.max(0,wizard.hp-2);if(!wizard.hp)wizard.status='fallen';
    emit(state,events,{type:'hit',actorId:knight.id,targetId:wizard.id,to:point(wizard),amount:2,damage:2,finale:true});
    state.finaleReady=false;state.finaleComplete=true;finish(state,events,'last-charge');
  }
  function act(state, action) {
    const verdict = check(state, action);
    if (!verdict.ok) return { state, events: [], error: verdict.error };
    const next = clone(state), events = [];
    if (action.type === 'deploy') {
      const spirit = find(next, next.deployment.shift());
      Object.assign(spirit, { x: action.x, y: action.y, status: 'active' });
      if (!next.deployment.length) delete next.deployment;
      emit(next, events, { type: 'summon', actorId: 'wizard', targetId: spirit.id, from: point(find(next, 'wizard')), to: point(spirit) });
      return { state: next, events, error: null };
    }
    perform(next, action, events, next.role);
    return { state: next, events, error: null };
  }
  function nearest(origin, entries, aspect) {
    return entries.slice().sort((a, b) => distance(origin, a, aspect) - distance(origin, b, aspect) || a.id.localeCompare(b.id))[0];
  }
  function threats(state) {
    if (!state || state.phase !== 'player') return [];
    // Run the same planner on a clone. Never reveal random rolls or a later plan
    // whose target depends on a shelter roll: that part of the turn is uncertain.
    const events = endTurn(state).events, result = [];
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      if (event.type !== 'intent') continue;
      const actor = find(event.state, event.actorId);
      const hit = events.slice(i + 1).find(e => e.type === 'intent' || ['strike', 'cast'].includes(e.type));
      const attack = ['strike', 'cast'].includes(event.action) && hit?.type === event.action ? hit : null;
      result.push({ actorId: actor.id, targetId: event.targetId, kind: event.action,
        from: point(actor), to: event.to || point(actor),
        intercepted: !!attack && attack.targetId !== attack.intendedTargetId,
        sheltered: !!attack?.disadvantage });
      if (attack?.disadvantage) break;
    }
    return result;
  }
  function moveToward(state, actor, target, stopAt) {
    const aspect = validAspect(state.fieldAspect), scale = metricScale(aspect);
    const length = distance(actor, target, aspect);
    if (length <= stopAt + .5) return null;
    const angle = Math.atan2(target.y - actor.y, (target.x - actor.x) * aspect);
    const maxStep = Math.min(moveRange(state,actor), length - stopAt);
    const options = [];
    [0, .24, -.24, .36, -.36, .5, -.5, .85, -.85, 1.2, -1.2].forEach(offset => {
      [maxStep, maxStep * .6].forEach(step => {
        const p = { x: actor.x + Math.cos(angle + offset) * step * scale / aspect, y: actor.y + Math.sin(angle + offset) * step * scale };
        if (!locationError(state, actor, p, true) && distance(p, target, aspect) < length - .4) options.push(p);
      });
    });
    options.sort((a, b) => distance(a, target, aspect) - distance(b, target, aspect));
    return options[0] ? { type: 'move', actorId: actor.id, x: options[0].x, y: options[0].y } : null;
  }
  function villageKnightStep(state, knight, target, stopAt = 0) {
    const bounds = fieldBounds(state), middle = (bounds.top + bounds.bottom) / 2;
    const halfLane = (bounds.bottom - bounds.top) * .2;
    // Hold the central approach instead of following a flank target along the rim.
    const flank = Math.abs(target.y - middle) > halfLane;
    const goal = { x: target.x, y: flank ? middle : target.y };
    const length = distance(knight, goal, state.fieldAspect), stop = flank ? 0 : stopAt;
    if (length <= stop + .5) return null;
    const requested = { x: goal.x + (knight.x - goal.x) * stop / length, y: goal.y + (knight.y - goal.y) * stop / length };
    // Unlike greedy forward steps, this route can first go sideways around a house.
    const route = planMove(state, knight.id, requested);
    return route ? { type: 'move', actorId: knight.id, ...route } : null;
  }
  function pursuitStep(state, actor, target, stopAt) {
    if(!actionAvailable(state,actor,'move'))return null;
    const length=distance(actor,target,state.fieldAspect);
    if(length<=stopAt+.5)return null;
    const goal={x:target.x+(actor.x-target.x)*stopAt/length,y:target.y+(actor.y-target.y)*stopAt/length};
    const route=planMove(state,actor.id,goal);
    return route?{type:'move',actorId:actor.id,...route}:null;
  }
  function supportedKnightAdvance(state, knight, target) {
    let stop=abilityRange(state,'strike',knight,target)-1;
    const support=state.entities.filter(e=>active(e)&&defender(e));
    if(support.length){
      const front=nearest(target,support,state.fieldAspect);
      // Follow the spearhead; with only archers, screen them without running
      // an entire move beyond their line. Close targets can still be struck.
      stop=Math.max(stop,distance(front,target,state.fieldAspect)+(front.kind==='spearman'?3:-12));
    }
    return pursuitStep(state,knight,target,stop);
  }
  function knightAction(state) {
    const knight = find(state, 'knight'), living = civilians(state), aspect = state.fieldAspect;
    if (!active(knight) || !living.length) return null;
    const minions = state.entities.filter(e => e.kind === 'minion' && active(e));
    const close = nearest(knight, minions.filter(e => distance(knight, e, aspect) <= rules.strikeRange), aspect);
    const affordable = type => hopeAffordable(state,type,knight);
    if (close && affordable('strike')) return { type: 'strike', actorId: knight.id, targetId: close.id };
    const danger = minions.filter(e => distance(e, nearest(e, living, aspect), aspect) < 35 && distance(knight, e, aspect) <= rules.moveRange + rules.strikeRange - .5);
    const threat = nearest(knight, danger, aspect);
    if (threat && state.ap === 2 && affordable('strike')) {
      const move = moveToward(state, knight, threat, rules.strikeRange - 1);
      if (move) return move;
    }
    const center = { x: living.reduce((sum, e) => sum + e.x, 0) / living.length + 5, y: living.reduce((sum, e) => sum + e.y, 0) / living.length };
    const protectedCount = living.filter(e => distance(knight, e, aspect) <= rules.guardRadius).length;
    if (!knight.guard && affordable('guard') && (protectedCount === living.length || state.ap === 1)) {const guard=guardAction(state,knight,living);if(guard)return guard;}
    if (distance(knight, center, aspect) > 2) {
      const move = moveToward(state, knight, center, 1);
      if (move) return move;
    }
    const departing=living.find(resident=>resident.houseId&&planLeave(state,resident.id));
    if(departing)return {type:'leave',actorId:departing.id};
    const exposed = living.filter(resident => !resident.houseId && !resident.sheltered && !protects(state,knight,resident));
    const pressured = exposed.find(resident => state.entities.some(enemy => enemy.team === 'wizard' && active(enemy) && distance(enemy, resident, aspect) <= (enemy.kind === 'wizard' ? rules.castRange : rules.strikeRange)));
    if (pressured) return { type: 'hide', actorId: pressured.id };
    return !knight.guard && affordable('guard') ? guardAction(state,knight,living) : null;
  }
  function guardAction(state,knight,residents){
    const enemies=state.entities.filter(e=>active(e)&&e.team==='wizard');
    const risk=resident=>Math.min(...enemies.map(enemy=>distance(enemy,resident,state.fieldAspect)-abilityRange(state,enemy.kind==='wizard'?'cast':'strike',enemy,resident)));
    for(const resident of [...residents].sort((a,b)=>risk(a)-risk(b)||a.hp-b.hp||a.id.localeCompare(b.id))){
      const action={type:'guard',actorId:knight.id,targetId:resident.id};if(checkInternal(state,action,'knight').ok)return action;
    }
    return null;
  }
  function wizardAction(state, acted) {
    const living = attackTargets(state), attackers = state.entities.filter(e => e.team === 'wizard' && active(e) && !acted.has(e.id)), aspect = state.fieldAspect;
    if (!living.length) return null;
    // The wizard acts once, then a servant. This makes the two threats legible
    // and prevents one nearby servant from consuming the entire enemy turn.
    const wizard = attackers.find(e => e.kind === 'wizard');
    if (wizard) {
      const target = nearest(wizard, living, aspect);
      if (distance(wizard, target, aspect) <= rules.castRange) return { type: 'cast', actorId: wizard.id, targetId: target.id };
      const move = moveToward(state, wizard, target, rules.castRange / 2);
      if (move) return move;
    }
    const attack = attackers.map(actor => ({ actor, target: nearest(actor, living, aspect) })).filter(pair => distance(pair.actor, pair.target, aspect) <= (pair.actor.kind === 'wizard' ? rules.castRange : rules.strikeRange));
    attack.sort((a, b) => (a.actor.kind === 'wizard') - (b.actor.kind === 'wizard') || distance(a.actor, a.target, aspect) - distance(b.actor, b.target, aspect));
    if (attack.length) return { type: attack[0].actor.kind === 'wizard' ? 'cast' : 'strike', actorId: attack[0].actor.id, targetId: attack[0].target.id };
    const movers = attackers.map(actor => ({ actor, target: nearest(actor, living, aspect) }));
    movers.sort((a, b) => distance(a.actor, a.target, aspect) - distance(b.actor, b.target, aspect));
    for (const pair of movers) {
      // Cut across the retreat instead of stopping just outside striking range
      // and forever following a resident who takes another step after us.
      const intercept = { x: Math.max(fieldBounds(state).left, pair.target.x - rules.escapeStep), y: pair.target.y };
      const move = pair.actor.kind === 'minion' ? moveToward(state, pair.actor, intercept, 0) || moveToward(state, pair.actor, pair.target, separation(state, pair.actor, pair.target)) : moveToward(state, pair.actor, pair.target, rules.castRange / 2);
      if (move) return move;
    }
    return null;
  }
  function flee(state, events) {
    for (const villager of civilians(state)) {
      if (villager.houseId) continue;
      const destination = { x: Math.max(fieldBounds(state).left, villager.x - rules.escapeStep), y: villager.y };
      const action = moveToward(state, villager, destination, 0);
      if (!action) continue;
      const from = point(villager); villager.x = action.x; villager.y = action.y;
      emit(state, events, { type: 'move', actorId: villager.id, from, to: point(villager), fleeing: true });
      if (villager.x <= exitAt(state)) {
        villager.status = 'escaped'; state.rescued++;
        emit(state, events, { type: 'save', actorId: villager.id, to: point(villager) });
      }
    }
  }
  function resetSide(state,team,events){
    for(const actor of state.entities.filter(e=>belongsTo(e,team))){delete actor.houseExitStep;if(actor.houseId&&!Number.isFinite(actor.houseEnteredTurn))actor.houseEnteredTurn=state.turn-1;actor.movesLeft=mounted(actor)?2:1;actor.actionsLeft=1;actor.castsThisTurn=0;actor.drainedThisTurn=0;actor.strikesThisTurn=0;actor.guardUsedThisTurn=false;if(actor.kind==='minion')actor.reactionReady=true;}
    if(team==='knight'){const knight=find(state,'knight');if(knight){knight.guard=false;knight.guardTargetId=null;knight.inspiring=false;}clearShelter(state,events);}
  }
  function defenderStep(state,troop,opponents,living,press=false) {
    if(!actionAvailable(state,troop,'move'))return null;
    const aspect=state.fieldAspect,scale=metricScale(aspect),residents=living.filter(e=>!e.houseId);
    // Once the caster is alone, close for an attack rather than keep holding
    // the resident-to-enemy line. Ranged troops stop at firing distance.
    if(press&&opponents.length===1&&opponents[0].kind==='wizard'){
      const enemy=opponents[0],type=troop.kind==='archer'?'shoot':'strike';
      return pursuitStep(state,troop,enemy,abilityRange(state,type,troop,enemy)-1);
    }
    if(troop.kind==='archer'){
      const melee=opponents.filter(e=>e.kind==='minion'),close=nearest(troop,melee,aspect);
      if(close&&distance(troop,close,aspect)<abilityRange(state,'strike',close,troop)+6){
        const start=Math.min(...melee.map(e=>distance(troop,e,aspect))),angle=Math.atan2(troop.y-close.y,(troop.x-close.x)*aspect),candidates=[];
        // One modest retreat preserves a firing position. No teleport or extra
        // action, and no alternating sideways shuffle for an equivalent spot.
        for(const offset of[0,.3,-.3,.65,-.65,1,-1])for(const amount of[8,5]){
          const step=Math.min(amount,moveRange(state,troop)),p={x:troop.x+Math.cos(angle+offset)*step*scale/aspect,y:troop.y+Math.sin(angle+offset)*step*scale};
          if(locationError(state,troop,p,true))continue;
          const clearance=Math.min(...melee.map(e=>distance(p,e,aspect)));
          if(clearance>start+2&&distance(p,close,aspect)<=abilityRange(state,'shoot',troop))candidates.push({p,clearance});
        }
        candidates.sort((a,b)=>b.clearance-a.clearance);
        if(candidates.length)return {type:'move',actorId:troop.id,...candidates[0].p};
      }
      if(!actionAvailable(state,troop,'shoot'))return null;
      const target=opponents.filter(e=>e.kind==='minion'&&residents.some(r=>distance(e,r,aspect)<=rules.interceptRadius+moveRange(state,e))).sort((a,b)=>distance(troop,a,aspect)-distance(troop,b,aspect))[0];
      if(press){const enemy=target||nearest(troop,opponents,aspect);if(enemy&&distance(troop,enemy,aspect)>abilityRange(state,'shoot',troop))return pursuitStep(state,troop,enemy,abilityRange(state,'shoot',troop)-2);}
      if(!target)return null;
      const d=distance(troop,target,aspect),range=abilityRange(state,'shoot',troop);
      if(d<=range||d>range+8)return null;
      const step=Math.min(8,d-range+1),goal={x:troop.x+(target.x-troop.x)*step/d,y:troop.y+(target.y-troop.y)*step/d};
      return moveToward(state,troop,goal,0);
    }
    const risks=[];
    for(const target of opponents)for(const resident of residents){
      const d=distance(target,resident,aspect),reach=abilityRange(state,target.kind==='wizard'?'cast':'strike',target,resident);
      if(d>reach+moveRange(state,target))continue;
      risks.push({target,resident,d,urgency:d-reach});
    }
    risks.sort((a,b)=>a.urgency-b.urgency||distance(troop,a.resident,aspect)-distance(troop,b.resident,aspect));
    for(const {target,resident,d}of risks){
      const fromResident=separation(state,troop,resident)+1,fromEnemy=separation(state,troop,target)+1;
      if(d<=fromResident+fromEnemy)continue;
      const hold=Math.max(fromResident,Math.min(14,d*.45,d-fromEnemy));
      const goal={x:resident.x+(target.x-resident.x)*hold/d,y:resident.y+(target.y-resident.y)*hold/d};
      const along=((troop.x-resident.x)*(target.x-resident.x)*aspect*aspect+(troop.y-resident.y)*(target.y-resident.y))/(d*d*scale*scale);
      if(along>0&&along<1&&distance(troop,resident,aspect)<=hold+4&&segmentDistance(troop,resident,target,aspect)<=bodyRadius(troop)+1)return null;
      if(distance(troop,goal,aspect)<2)continue;
      const step=moveToward(state,troop,goal,0);if(step)return step;
    }
    if(press){const enemy=nearest(troop,opponents,aspect);if(enemy)return pursuitStep(state,troop,enemy,abilityRange(state,'strike',troop,enemy)-1);}
    return null;
  }
  function tacticalAction(state,team){
    const living=civilians(state),aspect=state.fieldAspect;
    const legal=action=>action&&checkInternal(state,action,team).ok?action:null;
    const move=(actor,target,stop=0)=>actionAvailable(state,actor,'move')?legal(actor.kind==='knight'&&state.stageId==='village'?villageKnightStep(state,actor,target,stop):moveToward(state,actor,target,stop)||(actor.kind==='knight'?pursuitStep(state,actor,target,stop):null)):null;
    if(!living.length)return null;
    if(team==='wizard'){
      for(const actor of state.entities.filter(e=>active(e)&&e.team==='wizard')){
        const resident=nearest(actor,attackTargets(state),aspect);
        if(actor.kind==='wizard'){
          for(const house of (state.houses||[]).filter(h=>occupant(state,h))){const burn=legal({type:'burn',actorId:actor.id,targetId:house.id});if(burn)return burn;}
          for(const target of state.entities.filter(e=>active(e)&&e.team!=='wizard'&&!e.houseId&&e.hp>=2)){const fire=legal({type:'burn',actorId:actor.id,targetId:target.id});if(fire)return fire;}
          const knight=find(state,'knight');
          const vulnerable=living.filter(r=>!r.houseId&&!protects(state,knight,r)).sort((a,b)=>a.x-b.x);
          for(const target of vulnerable){const cast=legal({type:'cast',actorId:actor.id,targetId:target.id});if(cast)return cast;}
          for(const target of state.entities.filter(e=>active(e)&&defender(e)).sort((a,b)=>distance(actor,a,aspect)-distance(actor,b,aspect))){const cast=legal({type:'cast',actorId:actor.id,targetId:target.id});if(cast)return cast;}
          const exposed=living.find(r=>!r.houseId&&!r.slowed&&r.x<35);
          if(exposed){const snare=legal({type:'snare',actorId:actor.id,targetId:exposed.id});if(snare)return snare;}
          const cast=legal({type:'cast',actorId:actor.id,targetId:resident.id});if(cast)return cast;
          if(actionAvailable(state,actor,'summon')&&state.entities.filter(e=>active(e)&&e.kind==='minion').length<2){
            if(state.necromancy){for(const corpse of state.entities.filter(isRaisable)){const summon=legal({type:'summon',actorId:actor.id,targetId:corpse.id});if(summon)return summon;}}
            else for(const offset of [-8,8,0]){const summon=legal({type:'summon',actorId:actor.id,x:Math.max(fieldBounds(state).left,actor.x-8),y:Math.max(fieldBounds(state).top,Math.min(fieldBounds(state).bottom,resident.y+offset))});if(summon)return summon;}
          }
          const step=move(actor,resident,rules.castRange*.7);if(step)return step;
        }else{
          for(const target of attackTargets(state)){const hit=legal({type:'strike',actorId:actor.id,targetId:target.id});if(hit)return hit;}
          for(const target of state.entities.filter(e=>active(e)&&defender(e))){const hit=legal({type:'strike',actorId:actor.id,targetId:target.id});if(hit)return hit;}
          const houseTarget=nearest(actor,(state.houses||[]).filter(h=>active(h)&&occupant(state,h)),aspect);
          if(houseTarget){const hit=legal({type:'strike',actorId:actor.id,targetId:houseTarget.id});if(hit)return hit;}
          if(resident.kind==='house'){const step=move(actor,resident,bodyRadius(resident)+rules.strikeRange-.5);if(step)return step;continue;}
          const ahead={x:Math.max(fieldBounds(state).left,resident.x-4),y:resident.y};
          const step=move(actor,ahead)||move(actor,resident,separation(state,actor,resident));if(step)return step;
          // Break a barricade only when the normal pursuit has no legal step.
          // A decoration outside that blocked corridor is never an AI target.
          const blocking=(state.houses||[]).filter(h=>active(h)&&h.kind==='barricade'&&segmentDistance(h,actor,resident,aspect)<separation(state,actor,h));
          for(const barrier of blocking.sort((a,b)=>distance(actor,a,aspect)-distance(actor,b,aspect))){
            const hit=legal({type:'strike',actorId:actor.id,targetId:barrier.id});if(hit)return hit;
            const approach=move(actor,barrier,bodyRadius(barrier)+rules.strikeRange-.5);if(approach)return approach;
          }
        }
      }
    }else{
      const knight=find(state,'knight'), spirits=state.entities.filter(e=>active(e)&&e.kind==='minion');
      const enemies=[...spirits,find(state,'wizard')].filter(active);
      // Consider the gaps between targets too: aiming at a lone token can miss
      // a cluster whose members all fit in the same circle.
      const aimPoints=enemies.map(point);
      enemies.forEach((a,i)=>enemies.slice(i+1).forEach(b=>{
        const middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};aimPoints.push(middle);
        const scale=metricScale(aspect),dx=(b.x-a.x)*aspect/scale,dy=(b.y-a.y)/scale,d=Math.hypot(dx,dy),radius=rules.bombardRadius;
        if(d>1e-8&&d<=radius*2){
          const offset=Math.sqrt(Math.max(0,radius*radius-d*d/4));
          for(const sign of [-1,1])aimPoints.push({x:middle.x-sign*dy/d*offset*scale/aspect,y:middle.y+sign*dx/d*offset*scale});
        }
      }));
      const salvos=aimPoints.map(at=>({type:'bombard',actorId:knight.id,...at}))
        .map(action=>({action,count:areaTargets(state,action).length})).filter(shot=>shot.count>=2)
        .sort((a,b)=>b.count-a.count);
      for(const shot of salvos){const action=legal(shot.action);if(action)return action;}
      if(spirits.filter(e=>distance(knight,e,aspect)<=rules.sweepRadius+1e-8).length>=2){const sweep=legal({type:'sweep',actorId:knight.id});if(sweep)return sweep;}
      const readyAllies=state.entities.filter(e=>active(e)&&defender(e)&&actionAvailable(state,e,e.kind==='archer'?'shoot':'strike'));
      const inspiredAt=at=>readyAllies.filter(e=>distance(at,e,aspect)<=rules.inspireRadius+1e-8);
      const canUseBoost=readyAllies.some(e=>enemies.some(enemy=>checkInternal(state,{type:e.kind==='archer'?'shoot':'strike',actorId:e.id,targetId:enemy.id},'knight').ok));
      if(canUseBoost&&hopeAffordable(state,'inspire',knight)&&actionAvailable(state,knight,'inspire')&&!knight.inspiring){
        const nearby=inspiredAt(knight);
        if(nearby.length>=3){const inspire=legal({type:'inspire',actorId:knight.id});if(inspire)return inspire;}
        // A short, legal adjustment may bring a third ally under the banner.
        if(readyAllies.length>=3&&actionAvailable(state,knight,'move')){
          const center={x:readyAllies.reduce((n,e)=>n+e.x,0)/readyAllies.length,y:readyAllies.reduce((n,e)=>n+e.y,0)/readyAllies.length};
          const route=planMove(state,knight.id,center);
          if(route&&inspiredAt(route).length>=3&&inspiredAt(route).length>nearby.length){const step=legal({type:'move',actorId:knight.id,...route});if(step)return step;}
        }
        if(nearby.length>=2){const inspire=legal({type:'inspire',actorId:knight.id});if(inspire)return inspire;}
      }
      if(state.entities.some(e=>e.team==='civilian'&&isRaisable(e))||spirits.some(e=>living.some(r=>distance(e,r,aspect)<rules.minionMoveRange))){const renewed=legal({type:'renewal',actorId:knight.id});if(renewed)return renewed;}
      // Each defender uses only its own step and attack; the knight retains his
      // complete turn. Spirits threatening civilians take precedence over the wizard.
      const opponents=state.entities.filter(e=>active(e)&&e.team==='wizard'),press=pressingAttack(state)||state.knightStalledRounds>0;
      for(const troop of state.entities.filter(e=>active(e)&&defender(e))){
        const targets=[...opponents].sort((a,b)=>(a.kind==='wizard')-(b.kind==='wizard')||a.hp-b.hp||distance(troop,a,aspect)-distance(troop,b,aspect));
        const type=troop.kind==='archer'?'shoot':'strike';
        for(const target of targets){const hit=legal({type,actorId:troop.id,targetId:target.id});if(hit)return hit;}
        const step=defenderStep(state,troop,opponents,living,press);if(step){const action=legal(step);if(action)return action;}
      }
      if(state.combatHope<=2&&!(press&&opponents.length===1&&opponents[0].kind==='wizard')){const rally=legal({type:'rally',actorId:knight.id});if(rally)return rally;}
      for(const spirit of spirits.filter(e=>living.some(r=>distance(e,r,aspect)<=rules.interceptRadius+rules.residentRange)).sort((a,b)=>a.hp-b.hp)){const hit=legal({type:'strike',actorId:knight.id,targetId:spirit.id});if(hit)return hit;}
      const wizard=find(state,'wizard');
      const exposedToPursuit=p=>active(wizard)&&distance(wizard,p,aspect)<=abilityRange(state,'cast',wizard)+moveRange(state,wizard)||spirits.some(e=>distance(e,p,aspect)<=rules.interceptRadius+moveRange(state,e));
      for(const resident of living){
        if(resident.houseId||!actionAvailable(state,resident,'enter'))continue;
        const route=planMove(state,resident.id,{x:fieldBounds(state).left,y:resident.y});
        if(route&&route.x<=exitAt(state))continue;
        const destination=route||resident;
        if(!exposedToPursuit(destination)&&!exposedToPursuit(resident))continue;
        // Once the resident has checked the surroundings and left, do not send
        // them straight back inside just because a distant caster could pursue.
        if(resident.houseExitedTurn!=null&&!shelterDanger(state,destination)&&!shelterDanger(state,resident))continue;
        const shelters=(state.houses||[]).filter(h=>active(h)&&h.kind==='house'&&!h.burning).sort((a,b)=>distance(resident,a,aspect)-distance(resident,b,aspect));
        for(const house of shelters){
          // Frightened residents seek cover; they do not read the wizard's upgrades.
          const enter=legal({type:'enter',actorId:resident.id,targetId:house.id});if(!enter)continue;
          const entry=planEnter(state,resident.id,house.id),risk=interceptionPreview(state,resident.id,entry.path);
          if(!risk||!risk.unsafe)return enter;
        }
        // One deliberate pause in the open per battle; never replace an immediate
        // escape or a reachable safe house with repeated crouching every turn.
        const immediateThreat=active(wizard)&&distance(wizard,resident,aspect)<=abilityRange(state,'cast',wizard)||spirits.some(e=>distance(e,resident,aspect)<=rules.interceptRadius+3);
        if(immediateThreat&&!resident.hideUsed&&!resident.sheltered){const hide=legal({type:'hide',actorId:resident.id});if(hide)return hide;}
      }
      // Take an already-open escape before the knight pursues another spirit.
      // Residents whose path is intercepted wait for him to clear or cover it.
      if(state.stageId)for(const resident of [...living].sort((a,b)=>b.y-a.y)){
        if(resident.houseId||!actionAvailable(state,resident,'move'))continue;
        const route=planMove(state,resident.id,{x:fieldBounds(state).left,y:resident.y});
        const step=route&&legal({type:'move',actorId:resident.id,...route});
        if(step){
          const risk=interceptionPreview(state,resident.id,route.path);
          if(!risk||!risk.unsafe){
            const wizard=find(state,'wizard');
            if(living.length===1&&!knight.guard&&!actionAvailable(state,knight,'guard')&&step.x>exitAt(state)&&active(wizard)&&distance(wizard,step,aspect)<=abilityRange(state,'cast',wizard)+moveRange(state,wizard)){
              const hide=legal({type:'hide',actorId:resident.id});if(hide)return hide;
            }
            return step;
          }
        }
      }
      if(press&&opponents.length===1&&opponents[0].kind==='wizard'){
        const target=opponents[0],hit=legal({type:'strike',actorId:knight.id,targetId:target.id});
        if(hit)return hit;
        // Pursuit follows the actual target, even off the village's central lane.
        const advance=legal(state.knightStalledRounds>0?pursuitStep(state,knight,target,abilityRange(state,'strike',knight,target)-1):supportedKnightAdvance(state,knight,target));
        if(advance)return advance;
      }
      // A clear escape still needs cover against the wizard's next move-and-cast.
      // Do not spend the sole action on an unrelated spirit while the last
      // resident can otherwise be killed before reaching the edge.
      if(state.stageId&&living.length===1&&!knight.guard){
        const resident=living[0],wizard=find(state,'wizard');
        const route=!resident.houseId&&actionAvailable(state,resident,'move')&&planMove(state,resident.id,{x:fieldBounds(state).left,y:resident.y});
        const destination=route||resident;
        if(!resident.houseId&&active(wizard)&&distance(wizard,destination,aspect)<=abilityRange(state,'cast',wizard)+moveRange(state,wizard)){
          if(distance(knight,destination,aspect)>abilityRange(state,'guard',knight)){
            const cover=move(knight,destination,Math.max(separation(state,knight,resident),abilityRange(state,'guard',knight)-3));if(cover)return cover;
          }
          const guard=legal({type:'guard',actorId:knight.id,targetId:resident.id});if(guard)return guard;
        }
      }
      for(const spirit of spirits){const hit=legal({type:'strike',actorId:knight.id,targetId:spirit.id});if(hit)return hit;}
      const threatening=spirits.filter(e=>living.some(r=>distance(e,r,aspect)<=rules.interceptRadius+rules.residentRange));
      if(threatening.length&&actionAvailable(state,knight,'strike')){const step=move(knight,nearest(knight,threatening,aspect),rules.strikeRange-1);if(step)return step;}
      if(threatening.length&&state.combatHope>=3){const target=nearest(knight,threatening,aspect),route=planMove(state,knight.id,{x:target.x-5,y:target.y},null,'dash');const dash=route&&legal({type:'dash',actorId:knight.id,...route});if(dash)return dash;}
      if(press){
        const target=nearest(knight,opponents,aspect);
        if(target){const hit=legal({type:'strike',actorId:knight.id,targetId:target.id});if(hit)return hit;const advance=legal(state.knightStalledRounds>0?pursuitStep(state,knight,target,abilityRange(state,'strike',knight,target)-1):supportedKnightAdvance(state,knight,target));if(advance)return advance;}
      }
      if(!knight.guard){const guard=guardAction(state,knight,living);if(guard)return guard;}
      for(const resident of living){
        if(!actionAvailable(state,resident,'move'))continue;
        if(resident.houseId){
          const leave=legal({type:'leave',actorId:resident.id});
          if(leave){
            const route=planLeave(state,resident.id),risk=interceptionPreview(state,resident.id,route.path),covered=shelterCover(state,route);
            const waited=state.turn-(resident.houseEnteredTurn??state.turn-1);
            if(findTarget(state,resident.houseId)?.burning||waited>=(covered?1:2)&&!risk?.unsafe&&!shelterDanger(state,route))return leave;
          }
          continue;
        }
        const options=[0,-8,8].map(dy=>{
          const destination={x:fieldBounds(state).left,y:Math.max(fieldBounds(state).top,Math.min(fieldBounds(state).bottom,resident.y+dy))};
          const step=planMove(state,resident.id,destination);if(!step)return null;
          const action=legal({type:'move',actorId:resident.id,...step});if(!action)return null;
          const risk=interceptionPreview(state,resident.id,step.path);
          return {action,risk};
        }).filter(Boolean);
        const safe=options.find(o=>!o.risk)||options.find(o=>!o.risk.unsafe);
        if(safe){
          if(state.stageId&&living.length===1&&!knight.guard&&safe.action.x>exitAt(state)){
            const wizard=find(state,'wizard');
            if(active(wizard)&&distance(wizard,safe.action,aspect)<=abilityRange(state,'cast',wizard)+moveRange(state,wizard)){
              const hide=legal({type:'hide',actorId:resident.id});if(hide)return hide;
            }
          }
          return safe.action;
        }
        for(const house of state.houses||[]){const enter=legal({type:'enter',actorId:resident.id,targetId:house.id});if(enter){const route=planEnter(state,resident.id,house.id),risk=interceptionPreview(state,resident.id,route.path);if(!risk||!risk.unsafe)return enter;}}
        const hide=legal({type:'hide',actorId:resident.id});if(hide)return hide;
      }
      const center={x:Math.min(fieldBounds(state).right,living.reduce((sum,e)=>sum+e.x,0)/living.length+4),y:state.stageId==='village'?(fieldBounds(state).top+fieldBounds(state).bottom)/2:living.reduce((sum,e)=>sum+e.y,0)/living.length};
      return move(knight,center,2);
    }
    return null;
  }
  function runOpponentTurn(state,events,team){
    const startEvent=events.length;
    resetSide(state,team,events);emit(state,events,{type:'turn',team,turn:state.turn});
    for(let i=0;i<32&&state.phase!=='ended';i++){
      const action=tacticalAction(state,team);if(!action)break;
      const target=action.targetId&&findTarget(state,action.targetId);
      emit(state,events,{type:'intent',actorId:action.actorId,targetId:action.targetId||null,action:action.type,to:target?point(target):action.x==null?null:{x:action.x,y:action.y}});
      if(perform(state,action,events,team))break;
    }
    if(team==='knight'){
      const progressed=events.slice(startEvent).some(e=>e.type==='move'&&(e.actorId==='knight'||find(state,e.actorId)?.team==='civilian')||e.type==='strike'&&e.actorId==='knight'||['save','leave'].includes(e.type));
      state.knightStalledRounds=progressed?0:(state.knightStalledRounds||0)+1;
    }
  }
  function begin(state){
    if(!state?.meadow?.openingPending)return {state,events:[],error:null};
    const next=clone(state),events=[];delete next.meadow.openingPending;
    runOpponentTurn(next,events,'knight');
    if(next.phase!=='ended')emit(next,events,{type:'turn',team:'wizard',turn:next.turn});
    return {state:next,events,error:null};
  }
  function tacticalEndTurn(state){
    const next=clone(state),events=[],opponent=next.role==='knight'?'wizard':'knight';
    if(next.practice){resetSide(next,'knight',events);resetSide(next,'wizard',events);next.turn++;next.combatHope=6;emit(next,events,{type:'turn',team:next.role,turn:next.turn});return {state:next,events,error:null};}
    // Knight always opens the meadow. Wizard's end completes that round;
    // regenerate once, then let the knight begin the next one.
    if(next.meadow&&next.role==='wizard'){
      tickBurning(next,events);if(next.phase==='ended')return {state:next,events,error:null};
      hope(next,events,hopeRegen(next),'residents',{sourceIds:civilians(next).map(e=>e.id)});
      next.turn++;
      runOpponentTurn(next,events,opponent);
      if(next.phase!=='ended'){resetSide(next,next.role,events);emit(next,events,{type:'turn',team:next.role,turn:next.turn});}
      return {state:next,events,error:null};
    }
    runOpponentTurn(next,events,opponent);
    tickBurning(next,events);
    if(next.phase!=='ended'){
      hope(next,events,hopeRegen(next),'residents',{sourceIds:civilians(next).map(e=>e.id)});
      if(!next.meadow&&next.turn>=rules.maxTurns)finish(next,events,'nightfall');
      else{next.turn++;resetSide(next,next.role,events);emit(next,events,{type:'turn',team:next.role,turn:next.turn});}
    }
    return {state:next,events,error:null};
  }
  function endTurn(state) {
    if (!state || state.phase !== 'player') return { state, events: [], error: 'ended' };
    if(state.finale)return {state,events:[],error:'finale-scripted'};
    if(state.deployment){
      state=clone(state);
      state.entities=state.entities.filter(e=>!state.deployment.includes(e.id));
      delete state.deployment;
    }
    if(interception(state))return tacticalEndTurn(state);
    const next = clone(state), events = [], opponent = next.role === 'knight' ? 'wizard' : 'knight';
    // Explicit opt-in from the standalone test page only: no AI, exits or finale.
    if (next.practice) {
      next.turn++; next.ap = rules.actions; next.combatHope = 6;
      next.entities.forEach(entity => { entity.guard = false; entity.sheltered = false; });
      emit(next, events, { type: 'turn', team: next.role, turn: next.turn });
      return { state: next, events, error: null };
    }
    // Guard lasts through one opposing turn, including the last turn of this round.
    const opponentKnight = find(next, 'knight');
    if (opponent === 'knight') { opponentKnight.guardUsedThisTurn=false;opponentKnight.guard = false; clearShelter(next, events); }
    next.ap = rules.actions;
    emit(next, events, { type: 'turn', team: opponent, turn: next.turn });
    const acted = new Set();
    for (let step = 0; step < rules.actions && next.phase === 'player' && next.ap > 0; step++) {
      const action = opponent === 'knight' ? knightAction(next) : wizardAction(next, acted);
      if (!action) break;
      acted.add(action.actorId);
      const target = action.targetId && findTarget(next, action.targetId);
      emit(next, events, { type: 'intent', actorId: action.actorId, targetId: action.targetId || null, action: action.type, to: target ? point(target) : action.x == null ? null : { x: action.x, y: action.y } });
      if (perform(next, action, events, opponent)) break;
    }
    if (next.phase !== 'ended') {
      flee(next, events); tickBurning(next, events); maybeFinish(next, events);
      if (next.phase !== 'ended') hope(next, events, hopeRegen(next), 'residents', { sourceIds: civilians(next).map(resident => resident.id) });
      if (next.phase !== 'ended' && next.turn >= rules.maxTurns) finish(next, events, 'nightfall');
      if (next.phase !== 'ended') {
        next.turn++; next.ap = rules.actions;
        if (next.role === 'knight') { find(next,'knight').guardUsedThisTurn=false;find(next, 'knight').guard = false; clearShelter(next, events); }
        emit(next, events, { type: 'turn', team: next.role, turn: next.turn });
      }
    }
    return { state: next, events, error: null };
  }
  w.ZargotaToyBattleCore = { finaleFormation, areaRadius, areaCenter, areaTargets, completeStageForTest, startingSpiritCount, playerDefeated, placeInheritedOverflow, fieldBounds, exitAt, create, begin, act, endTurn, check, controlled, distance, metricScale, resolveMove, planMove, threats, hopeCost, hopeRequired, hopeAffordable, hopeMax, hopeRegen, protects, mounted, damageOf, rules, interception, interceptionPreview, actionAvailable, moveRange, planEnter, planLeave, findTarget, occupant, availableSkills, skillUsed, skillCharges, abilityRange, campaignCarry, finaleEscape, arrivalSides, arrivalDirections, prepareArrivals, isRaisable, soulCount };
})(typeof window !== 'undefined' ? window : globalThis);
