// Real battle engine and UI event handlers in a small DOM: input order, first-round completion and cleanup.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
function harness(reduced = true, role = 'wizard', lang = 'uk', setup = null, practice = false, ruleset = 'classic', houses = false, meadow = false, dialogue = null, boardOptions = {}) {
  const timers = new Map(), frames = new Map(), listeners = new Map(), sounds = [], draws = []; let next = 1, stopCount = 0, completed = null, now = 0;
  let document;
  const fieldRect = { left: 0, top: 0, width: 1600, height: 1000 };
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.dataset = {}; this.style = { setProperty(key, value) { this[key] = String(value); }, getPropertyValue(key) { return this[key] ?? ''; }, removeProperty(key) { const value = this[key] ?? ''; delete this[key]; return value; } }; this.className = ''; this.events = {}; this.disabled = false; this.hidden = false; this.offsetWidth = 42; this.textContent = ''; this.namespaceURI = 'http://www.w3.org/2000/svg'; this.isConnected = true;
      this.classList = { contains: c => this.className.split(' ').includes(c), add: (...cs) => { this.className = [...new Set([...this.className.split(' ').filter(Boolean), ...cs])].join(' '); }, remove: (...cs) => { this.className = this.className.split(' ').filter(c => !cs.includes(c)).join(' '); }, toggle: (c, force) => this.classList[(force ?? !this.classList.contains(c)) ? 'add' : 'remove'](c) };
    }
    get offsetWidth() { if(parseFloat(this.style?.width))return parseFloat(this.style.width);return this.classList?.contains('zg-toy-house') ? 130 : this._offsetWidth || 42; }
    set offsetWidth(value) { this._offsetWidth=value; }
    append(...els) { for (const e of els) { e.parent = this; this.children.push(e); } }
    replaceChildren(...els) { this.children = []; this.append(...els); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(e => e !== this); this.isConnected = false; }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = String(v); } getAttribute(k) { return this.attributes[k] ?? null; } removeAttribute(k) { delete this.attributes[k]; }
    set tabIndex(v) { this.setAttribute('tabindex', v); } get tabIndex() { return Number(this.getAttribute('tabindex')); }
    all() { return this.children.flatMap(e => [e, ...e.all()]); } contains(el) { return el === this || this.all().includes(el); }
    matches(s) { if (s.startsWith('.')) return this.classList.contains(s.slice(1)); if (s === '[tabindex="0"]') return this.tabIndex === 0 && this.getAttribute('tabindex') !== null; return s === this.tag; }
    querySelectorAll(s) { return this.all().filter(e => s.split(',').some(k => e.matches(k))); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    closest(s) { return s.split(',').some(k => this.matches(k)) ? this : this.parent?.closest(s) || null; }
    addEventListener(k, f) { (this.events[k] ||= []).push(f); } removeEventListener(k, f) { this.events[k] = (this.events[k] || []).filter(x => x !== f); }
    dispatch(k, data = {}) { const e = { target: this, stopPropagation() {}, preventDefault() {}, ...data }; for (const f of this.events[k] || []) f(e); }
    click(options = {}) { if (!this.disabled) this.onclick?.({ target: this, stopPropagation() {}, preventDefault() {}, ...options }); }
    focus() { document.activeElement = this; } getClientRects() { return [this.getBoundingClientRect()]; }
    getBoundingClientRect() { if(this.classList.contains('zg-toy-stage-field')){const width=parseFloat(this.style.width)||fieldRect.width,height=parseFloat(this.style.height)||fieldRect.height;return {width,height,left:fieldRect.left+(fieldRect.width-width)/2,top:fieldRect.top+(fieldRect.height-height)/2};}if(this.classList.contains('zg-toy-stage-surface'))return {...fieldRect};return {left:0,top:0,width:1600,height:1000}; }
    getContext() { return { setTransform() {}, clearRect() {}, beginPath() {}, arc(x, y, radius) { draws.push({ x, y, radius, color: this.fillStyle }); }, fill() {} }; }
  }
  document = { activeElement: null, hidden: false, addEventListener: (k, f) => listeners.set('document:' + k, f), removeEventListener: k => listeners.delete('document:' + k), createElement: tag => new Element(tag), createElementNS: (ns, tag) => new Element(tag) };
  const w = { matchMedia: () => ({ matches: reduced }), addEventListener: (k, f) => listeners.set(k, f), removeEventListener: k => listeners.delete(k), ZargotaToyAudio: { open: () => ({ play: cue => sounds.push(cue), unlock() {}, setMuted() {}, stop() { stopCount++; } }) } };
  if(dialogue)w.ZargotaCardEvents={dialogue:dialogue.render};
  const context = { performance:{now:()=>now}, window: w, document, console, setTimeout(f, ms) { const id = next++; timers.set(id, { fn: f, at: now + ms }); return id; }, clearTimeout: id => timers.delete(id), requestAnimationFrame: f => { const id = next++; frames.set(id, f); return id; }, cancelAnimationFrame: id => frames.delete(id) };
  vm.createContext(context); for (const file of ['story-toy-layouts.js', 'story-toy-battle-core.js', 'story-toy-aim-geometry.js', ...(boardOptions.testScripts || []), 'story-toy-stage.js']) vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  if (setup) { const create = w.ZargotaToyBattleCore.create; w.ZargotaToyBattleCore.create = (...args) => { const state = create(...args); setup(state); return state; }; }
  const host = new Element('div'); let lastState; const originalAct = w.ZargotaToyBattleCore.act, originalEnd = w.ZargotaToyBattleCore.endTurn;
  const originalBegin=w.ZargotaToyBattleCore.begin;
  w.ZargotaToyBattleCore.begin=state=>{const result=originalBegin(state);lastState=result.state;return result;};
  w.ZargotaToyBattleCore.act = (state, action) => { const result = originalAct(state, action); lastState = result.state; return result; };
  w.ZargotaToyBattleCore.endTurn = state => { const result = originalEnd(state); lastState = result.state; return result; };
  const stop = w.ZargotaToyStage.openBoard({ ...boardOptions, parent: host, project:dialogue?.project, openingDialogueId:dialogue?.entryId, role, lang, sound: true, seed: 1, practice, ruleset, houses, meadow, onComplete: receipt => { completed = receipt; } });
  async function advance(ms) { const end = now + ms; while (now < end) { now = Math.min(end, now + 16); for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); } const pending = [...frames]; frames.clear(); for (const [, fn] of pending) fn(now); await settle(); } }
  function setFieldSize(width, height) { Object.assign(fieldRect, { width, height }); listeners.get('resize')?.(); }
  return { host, stop, timers, frames, listeners, sounds, draws, document, advance, setFieldSize, get stopped() { return stopCount; }, get result() { return completed; }, get state() { return lastState; }, byClass: cls => host.querySelector('.' + cls), action: type => host.all().find(e => e.dataset.action === type), token: id => host.all().find(e => e.dataset.entity === id) };
}
async function settle() { for (let i = 0; i < 220; i++) await Promise.resolve(); }
if(require.main===module)(async () => {
  {
    const h=harness(true,'knight','ru',state=>{
      state.entities=state.entities.filter(e=>['knight','mother','minion','minion2','other'].includes(e.id));
      const set=(id,props)=>Object.assign(state.entities.find(e=>e.id===id),props);
      set('mother',{x:40,y:50});set('minion',{x:47,y:44});set('minion2',{x:47,y:56});
      set('knight',{x:40,y:65,guard:true,guardTargetId:'mother'});set('other',{x:20,y:20});
    },false,'interception');
    h.token('mother').click();h.action('move').click();
    h.byClass('zg-toy-stage-field').dispatch('pointermove',{clientX:720,clientY:500});await h.advance(16);
    assert.match(h.byClass('zg-toy-route-warning').textContent,/несколько духов/);
    assert(h.token('minion').classList.contains('is-intercept-threat'));assert(h.token('minion2').classList.contains('is-intercept-threat'));
    h.byClass('zg-toy-stage-field').dispatch('pointerleave');
    assert(!h.token('minion').classList.contains('is-intercept-threat'));assert(!h.token('minion2').classList.contains('is-intercept-threat'));
    h.stop();await settle();
  }


  {
    const h=harness(true,'knight','uk',null,false,'interception');
    assert.equal(h.byClass('zg-toy-stage-plan-number'),null);
    assert.match(h.token('villager').getAttribute('aria-label'),/^Житель/);
    assert(!h.host.all().some(e=>/мешкан/i.test(e.textContent)));
    h.action('move').click();const board=h.byClass('zg-toy-stage-field');
    board.dispatch('click',{clientX:688,clientY:500});await settle();
    assert.equal(h.token('knight').dataset.actionSpent,'false','a remaining ability keeps the hero active');
    h.action('guard').click();h.token('mother').click();await settle();assert.equal(h.token('knight').dataset.actionSpent,'false','guard preserves the main attack');
    h.token('mother').click();h.action('hide').click();await settle();assert.equal(h.token('mother').dataset.actionSpent,'true');
    h.token('knight').click();assert.equal(h.token('knight').dataset.actionSpent,'false','main attack is still available after guarding');
    h.byClass('zg-toy-stage-end-turn').click();await settle();
    assert.equal(h.token('knight').dataset.actionSpent,'false','next turn restores token color');
    assert.equal(h.byClass('zg-toy-stage-plan-number'),null);h.stop();await settle();
  }

  {
    const h=harness(true,'wizard','ru',null,true),board=h.byClass('zg-toy-stage-field');
    h.action('move').click();
    board.dispatch('pointermove',{clientX:1200.7,clientY:550.8});await h.advance(16);
    const aim=h.byClass('zg-toy-stage-aim'),end={x:Number(aim.dataset.reachableX),y:Number(aim.dataset.reachableY)};
    assert.equal(aim.dataset.valid,'true');
    board.dispatch('click',{clientX:1200,clientY:550});await settle();
    const wizard=h.state.entities.find(e=>e.id==='wizard');
    assert(Math.abs(wizard.x*16-end.x)<1e-6);assert(Math.abs(wizard.y*10-end.y)<1e-6,'rounded click commits the subpixel preview');
    h.stop();await settle();
  }
  {
    const h=harness(false,'knight','ru',state=>{
      state.entities=state.entities.filter(e=>['knight','mother','minion','other'].includes(e.id));
      const set=(id,props)=>Object.assign(state.entities.find(e=>e.id===id),props);
      set('mother',{x:40,y:50,bodyRadius:1});set('minion',{x:47,y:44,bodyRadius:1});
      set('knight',{x:40,y:65,bodyRadius:1,guard:true,guardTargetId:'mother'});set('other',{x:20,y:20,bodyRadius:1});
    },false,'interception');await h.advance(3000);
    h.token('minion').click();assert(h.action('strike').disabled,'enemy spirit attack is inspectable');assert(h.byClass('zg-toy-passive-card'));
    h.token('mother').click();assert(!h.action('move').disabled);assert(!h.action('hide').disabled);
    h.action('move').click();const board=h.byClass('zg-toy-stage-field');
    board.dispatch('pointermove',{clientX:720,clientY:500});await h.advance(16);
    assert.equal(h.byClass('zg-toy-route-warning').hidden,false);
    assert.match(h.byClass('zg-toy-route-warning').textContent,/рыцарь/i);
    assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid,'true','dangerous move remains legal');
    board.dispatch('click',{clientX:720,clientY:500});await h.advance(5000);
    assert.equal(h.state.entities.find(e=>e.id==='mother').x,45);
    assert.equal(h.state.entities.find(e=>e.id==='knight').hp,4);
    assert(h.action('move').disabled&&h.action('hide').disabled,'civilian spends one personal choice');
    assert.equal(h.byClass('zg-toy-route-warning').hidden,true);
    h.token('knight').click();assert(!h.action('move').disabled,'other units retain actions');
    h.stop();await settle();assert.equal(h.frames.size,0);
  }

  {
    const h=harness(false,'knight','ru',state=>{const enemy=state.entities.find(e=>e.id==='minion');enemy.x=50;enemy.y=50;});
    await h.advance(3000);
    const hp=h.token('minion').querySelector('.zg-toy-token-health');
    assert.equal(hp.dataset.team,'wizard');assert.equal(hp.querySelectorAll('.zg-toy-heart').length,2);
    h.action('strike').click();h.token('minion').click();await h.advance(550);
    assert.equal(hp.dataset.breaking,'true','heart destruction starts with contact, not a later UI refresh');
    assert.equal(hp.querySelectorAll('.zg-toy-heart-frame').length,6,'each lost heart crossfades the three approved frames');
    assert.equal(hp.querySelectorAll('.zg-toy-heart-piece').length,20,'each heart has two independent halves and eight independent fragments');
    await h.advance(210);
    const splitPieces=hp.querySelectorAll('.zg-toy-heart-piece').slice(0,2);
    assert.notEqual(splitPieces[0].style.transform,splitPieces[1].style.transform,'the halves open separately rather than sliding as one picture');
    assert.equal(h.sounds.filter(c=>c==='heart-split').length,1,'one fracture cue per contact, including a two-heart loss');
    const piecesBefore=hp.querySelectorAll('.zg-toy-heart-piece').map(n=>n.style.transform);
    const before=hp.querySelectorAll('.zg-toy-heart-frame').map(n=>n.style.opacity);
    h.document.hidden=true;h.listeners.get('document:visibilitychange')();await h.advance(500);
    assert.deepEqual(hp.querySelectorAll('.zg-toy-heart-frame').map(n=>n.style.opacity),before);
    assert.deepEqual(hp.querySelectorAll('.zg-toy-heart-piece').map(n=>n.style.transform),piecesBefore,'hidden-page pause freezes fragment movement');
    h.document.hidden=false;h.listeners.get('document:visibilitychange')();await h.advance(1200);
    assert.equal(hp.querySelectorAll('.zg-toy-heart').length,0);assert.equal(h.state.entities.find(e=>e.id==='minion').hp,0);
    assert.equal(h.sounds.filter(c=>c==='heart-split').length,1);
    assert.equal(h.sounds.filter(c=>c==='heart-scatter').length,1,'scattering has one quiet tail and no render-triggered replay');
    h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
  }
  {
    const h=harness(false,'wizard','ru',state=>{state.entities.find(e=>e.id==='wizard').x=65;});await h.advance(3000);
    const hp=h.token('knight').querySelector('.zg-toy-token-health');assert.equal(hp.dataset.team,'knight');
    h.action('cast').click();h.token('knight').click();await h.advance(750);
    assert.equal(hp.dataset.breaking,'true');await h.advance(1100);
    assert.equal(hp.querySelectorAll('.zg-toy-heart').length,4,'one hit removes exactly one red heart');
    h.stop();await settle();
  }
  {
    const h=harness(false,'wizard','ru',state=>{state.entities.find(e=>e.id==='wizard').x=65;},true);await h.advance(3000);
    h.action('cast').click();h.token('knight').click();await h.advance(750);
    assert.equal(h.token('knight').querySelector('.zg-toy-token-health').dataset.breaking,'true','unlimited testing still previews health loss');
    await h.advance(1100);assert.equal(h.token('knight').querySelectorAll('.zg-toy-heart').length,5,'practice restores the preview without changing health');
    h.stop();await settle();
  }
  {
    const h=harness(false,'wizard','uk',state=>{
      state.entities.forEach(e=>{e.x=20;e.y=20;});
      Object.assign(state.entities.find(e=>e.id==='wizard'),{x:50,y:50});
      Object.assign(state.entities.find(e=>e.id==='knight'),{x:47.8,y:47.4});
    },true);await h.advance(3000);h.action('move').click();
    const board=h.byClass('zg-toy-stage-field'),aim=h.byClass('zg-toy-stage-aim');
    for(let i=0;i<36;i++){
      const x=800+Math.cos(i*Math.PI/18)*130,y=500+Math.sin(i*Math.PI/18)*130;
      board.dispatch('pointermove',{clientX:x,clientY:y});await h.advance(16);
      assert(Number.isFinite(Number(aim.dataset.reachableX))&&Number.isFinite(Number(aim.dataset.reachableY)),'orbiting keeps a finite reachable destination');
      assert(h.host.querySelectorAll('.zg-toy-aim-footprints').some(n=>n.style.display!=='none'),'movement preview retains visible footprints');
    }
    board.dispatch('pointermove',{clientX:800,clientY:350});await h.advance(16);
    const end={x:Number(aim.dataset.reachableX),y:Number(aim.dataset.reachableY)};
    board.dispatch('click',{clientX:800,clientY:350});await h.advance(300);
    const movingX=parseFloat(h.token('wizard').style.left);assert(Math.abs(movingX-50)>.01,'walking follows a detour rather than clipping through the neighbour');
    await h.advance(2200);
    assert(Math.abs(parseFloat(h.token('wizard').style.left)*16-end.x)<1e-6);assert(Math.abs(parseFloat(h.token('wizard').style.top)*10-end.y)<1e-6);
    h.stop();await settle();assert.equal(h.frames.size,0);
  }

  {
    const h = harness(false, 'wizard', 'uk', null, true); await h.advance(3000);
    assert(h.draws.length > 0 && h.draws.every(p => ['#b58bce', '#dec1ed', '#9770b5'].includes(p.color)), 'opening summons are violet too');
    h.draws.length = 0;
    const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim'), marker = h.byClass('zg-toy-stage-destination');
    h.action('summon').click();
    board.dispatch('pointermove', {clientX:1120, clientY:600}); await h.advance(16);
    assert.equal(aim.dataset.mode, 'summon'); assert.equal(aim.dataset.valid, 'true'); assert.equal(aim.style.display, '');
    assert.equal(h.byClass('zg-toy-stage-range').hidden, true, 'summon shares cast targeting instead of a full range disc');
    assert.equal(marker.hidden, false); assert.equal(marker.dataset.valid, 'true'); assert.equal(marker.style.width, '42px');
    assert(h.host.querySelectorAll('.zg-toy-aim-dust').some(n => n.parent.style.display !== 'none'));
    board.dispatch('pointermove', {clientX:300, clientY:600}); await h.advance(16);
    assert.equal(aim.dataset.valid, 'false'); assert.equal(marker.dataset.valid, 'false');
    board.dispatch('click', {clientX:300, clientY:600}); await settle();
    assert.equal(h.state.summons, 0); assert.equal(h.state.ap, 2);
    board.dispatch('pointermove', {target:h.token('minion'),clientX:992,clientY:290}); await h.advance(16);
    assert.equal(marker.dataset.valid, 'false'); h.token('minion').click(); await settle();
    assert.equal(h.state.summons, 0); assert.equal(h.byClass('zg-toy-stage').dataset.mode, 'summon', 'occupied click cannot select the spirit or cancel summoning');
    board.dispatch('pointerleave'); assert.equal(marker.hidden, true);
    board.dispatch('pointermove', {clientX:1120,clientY:600}); await h.advance(16);
    board.dispatch('click', {clientX:1120,clientY:600}); await h.advance(1000);
    assert.equal(h.state.summons, 1);
    const spirit = h.state.entities.find(e => e.id === 'summoned-1'); assert.equal(spirit.x, 70); assert.equal(spirit.y, 60);
    assert(h.draws.length > 0 && h.draws.every(p => ['#b58bce', '#dec1ed', '#9770b5'].includes(p.color)), 'summon flight and appearance share the violet palette');
    assert.equal(marker.hidden, true); h.stop(); await settle(); assert.equal(h.frames.size, 0);
  }

  {
    const h = harness(false, 'knight'); await h.advance(5000); h.action('move').click();
    const board = h.byClass('zg-toy-stage-field');
    for (let i = 0; i < 200; i++) board.dispatch('pointermove', { clientX: 800 + i/4, clientY: 400 });
    assert.equal(h.frames.size, 1, 'high-rate pointer input queues at most one draw');
    await h.advance(16); const latest = h.byClass('zg-toy-stage-aim').dataset.endX;
    assert.equal(h.frames.size, 0, 'the first frame reaches the latest pointer, with no trailing interpolation');
    await h.advance(300); assert.equal(h.byClass('zg-toy-stage-aim').dataset.endX, latest);
    board.dispatch('pointermove', { clientX: 750, clientY: 550 });
    h.stop(); await settle(); assert.equal(h.frames.size, 0); assert.equal(h.listeners.size, 0);
  }
  {
    const h = harness(false, 'wizard', 'uk', state => { state.entities.find(e => e.id === 'wizard').x = 65; });
    await h.advance(5000); h.action('cast').click(); h.token('knight').dispatch('focus');
    const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
    const pool = [...aim.all()]; const count = pool.length;
    for (let i = 0; i < 200; i++) board.dispatch('pointermove', {target: h.token('knight'), clientX: 720, clientY: 500 + i*.01});
    assert.equal(h.frames.size, 1); await h.advance(16);
    assert.equal(h.frames.size, 0, 'spell particles use no persistent JavaScript frame loop');
    assert.equal(aim.all().length, count); assert(aim.all().every((e,i) => e === pool[i]), 'pointer updates preserve particle phase and pooled nodes');
    const dust = aim.querySelectorAll('.zg-toy-aim-dust');
    assert(dust.length > 0 && dust.length <= 48, 'cast has a bounded particle pool');
    assert.equal(h.byClass('zg-toy-aim-swirl'), null, 'cast is not three rigid rotating clusters');
    assert(new Set(dust.map(node => node.style.animationDelay)).size > 4, 'individual motes keep distinct animation phases');
    board.dispatch('pointermove',{clientX:1100,clientY:600});await h.advance(16);
    const marker=h.byClass('zg-toy-stage-destination');
    assert(!marker.hidden);assert.equal(marker.dataset.mode,'cast');assert.equal(marker.dataset.valid,'true');
    board.dispatch('pointermove',{clientX:200,clientY:700});await h.advance(16);
    assert.equal(marker.dataset.valid,'false','empty space beyond cast range has an explicit invalid marker');
    assert(dust.some(n=>n.parent.style.display!=='none'&&n.dataset.invalid==='true'));
    assert(dust.some(n=>n.parent.style.display!=='none'&&n.dataset.invalid==='false'));
    board.dispatch('pointermove',{target:h.token('knight'),clientX:720,clientY:500});await h.advance(16);
    assert(marker.hidden,'hovering an actual target uses the token rim, not a second overlapping marker');
    board.dispatch('pointermove', {clientX: 750, clientY: 510}); board.dispatch('pointerleave');
    assert.equal(h.frames.size, 0); assert.equal(aim.style.display, 'none');
    board.dispatch('pointermove', {clientX: 750, clientY: 510}); h.action('move').click();
    await h.advance(16); assert.equal(aim.style.display, 'none', 'mode change cannot revive stale spell preview');
    h.document.hidden = true; h.listeners.get('document:visibilitychange')(); assert(h.byClass('zg-toy-stage').classList.contains('is-paused'));
    h.stop(); await settle(); assert.equal(h.frames.size, 0); assert.equal(h.listeners.size, 0);
  }
  {
    const h = harness(true, 'knight', 'ru', state => {
      state.entities.forEach(e => { e.x = 20; e.y = 20; });
      Object.assign(state.entities.find(e => e.id === 'knight'), {x: 45, y: 50});
      Object.assign(state.entities.find(e => e.id === 'minion'), {x: 55, y: 50});
    }, true);
    const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
    h.action('move').click();
    board.dispatch('pointermove', {target: h.token('minion'), clientX: 880, clientY: 500}); await h.advance(16);
    assert.equal(aim.dataset.valid, 'true');
    assert.equal(aim.dataset.endX, aim.dataset.reachableX, 'approach preview ends exactly at the committed stopping point');
    assert(h.host.querySelectorAll('.zg-toy-aim-footprints').filter(n => n.style.display !== 'none').every(n => n.dataset.invalid !== 'true'), 'approach within movement range never shows a false red tail inside the neighbouring figure');
    const stopX = Number(aim.dataset.endX); h.token('minion').click(); await settle();
    assert(Math.abs(h.state.entities.find(e => e.id === 'knight').x * 16 - stopX) < 1e-6);
    // Depart diagonally toward the touching neighbour: projected tangent is
    // displayed and committed identically, rather than displaying a red wall.
    h.action('move').click();
    board.dispatch('pointermove', {clientX: 900, clientY: 350}); await h.advance(16);
    assert.equal(aim.dataset.valid, 'true');
    const endX = Number(aim.dataset.reachableX), endY = Number(aim.dataset.reachableY);
    assert.equal(aim.dataset.endX, aim.dataset.reachableX); assert.equal(aim.dataset.endY, aim.dataset.reachableY);
    assert(h.host.querySelectorAll('.zg-toy-aim-footprints').filter(n => n.style.display !== 'none').every(n => n.dataset.invalid !== 'true'));
    board.dispatch('click', {clientX:900,clientY:350}); await settle();
    const actor = h.state.entities.find(e => e.id === 'knight');
    assert(Math.abs(actor.x * 16 - endX) < 1e-6); assert(Math.abs(actor.y * 10 - endY) < 1e-6);
    h.stop(); await settle();
  }
  {
    const h = harness(true, 'knight', 'ru'), board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
    h.action('move').click();
    board.dispatch('pointermove', { clientX: 800, clientY: 500 }); await h.advance(16);
    assert.equal(h.byClass('zg-toy-stage-range').hidden, true, 'movement has no range disc');
    assert.equal(aim.dataset.valid, 'true'); assert.equal(aim.style.display, '');
    assert.equal(h.byClass('zg-toy-aim-pointer'),null,'destination uses a footprint, not the removed pointer');
    assert(h.host.all().some(e => e.className === 'zg-toy-aim-footprints' && e.style.display === ''), 'movement shows paired footprints');
    assert.equal(h.byClass('zg-toy-aim-swirl'), null);
    assert.equal(h.byClass('zg-toy-aim-tip'), null, 'movement ends in footprints with no arrow');
    board.dispatch('pointermove', { clientX: 1500, clientY: 500 }); await h.advance(16);
    assert.equal(aim.dataset.capped, 'true'); assert.equal(aim.dataset.valid, 'true','a far click still commits the reachable portion');
    assert.equal(Number(aim.dataset.endX), Number(aim.dataset.reachableX), 'footprints end at the actual reachable destination');
    const feet = h.host.querySelectorAll('.zg-toy-aim-footprints').filter(node => node.style.display !== 'none');
    assert(feet.every(node => node.dataset.invalid !== 'true'), 'a legal capped step has no contradictory red tail');
    assert(feet.some(node => node.dataset.invalid !== 'true'), 'reachable route keeps its normal color');
    assert.equal(h.byClass('zg-toy-aim-limit'), null, 'no contradictory range bar is laid over the footprints');
    assert(feet.length>0,'a capped route still shows footsteps');
    board.dispatch('pointermove', { target: h.token('mother'), clientX: 528, clientY: 500 }); await h.advance(16);
    assert.equal(aim.dataset.valid, 'true'); assert.equal(aim.dataset.capped, 'true', 'aiming at another token previews an approach to its edge');
    h.byClass('zg-toy-stage').dispatch('keydown', { key: 'ArrowRight' });
    assert.equal(aim.dataset.valid, 'true'); assert.equal(h.byClass('zg-toy-stage-destination').hidden, true, 'keyboard uses the same footprint route');
    h.listeners.get('resize')(); assert(!aim.getAttribute('viewBox').includes('NaN'));
    h.byClass('zg-toy-stage').dispatch('keydown', { key: 'Escape' }); assert.equal(aim.style.display, 'none');
    h.action('move').click(); board.dispatch('pointermove', { clientX: 1500, clientY: 500 }); await h.advance(16);
    const endX = Number(aim.dataset.reachableX), endY = Number(aim.dataset.reachableY);
    board.dispatch('click', { clientX: 1500, clientY: 500 }); await settle();
    assert(h.state,'a far click commits the displayed reachable portion');
    assert.equal(h.state.ap,1);
    const knight = h.state.entities.find(e => e.id === 'knight');
    assert(Math.abs(knight.x * 16 - endX) < 1e-6); assert(Math.abs(knight.y * 10 - endY) < 1e-6);
    h.stop(); assert.equal(h.listeners.size, 0);
  }
  {
    const h = harness(true, 'knight', 'ru', state => { const enemy = state.entities.find(e => e.id === 'minion'); enemy.x = 45; enemy.y = 56.1; });
    h.action('strike').click(); h.token('minion').dispatch('focus');
    const aim = h.byClass('zg-toy-stage-aim');
    assert.equal(aim.dataset.valid, 'true');
    assert.equal(aim.style.display, '', 'an adjacent valid attack does not lose its indicator');
    assert(!h.byClass('zg-toy-aim-swing').getAttribute('transform').includes('NaN'));
    assert.equal(h.byClass('zg-toy-aim-cut'), null, 'the attack preview has no claw marks');
    h.stop();
  }
  {
    const h = harness(true, 'knight', 'uk', state => {
      state.entities.forEach(entity => { entity.x = 20; entity.y = 20; });
      Object.assign(state.entities.find(entity => entity.id === 'knight'), {x: 50, y: 50});
    });
    h.action('strike').click();
    const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim'), swing = h.byClass('zg-toy-aim-swing');
    const rotations = new Set(), scales = new Set();
    for (const [dx, dy] of [[1, 0], [0, -1], [210, 210], [-80, 80]]) {
      board.dispatch('pointermove', {clientX: 800 + dx, clientY: 500 + dy}); await h.advance(16);
      assert.equal(aim.style.display, '', 'free aiming remains visible even with the cursor inside the attacker');
      assert.equal(swing.style.display, '');
      assert.equal(aim.dataset.aimState, 'free', 'empty ground is a neutral direction rather than a rejected target');
      const transform = swing.getAttribute('transform');
      assert(!/NaN|Infinity/.test(transform));
      rotations.add(transform.match(/rotate\(([^)]+)\)/)?.[1]);
      scales.add(transform.match(/scale\(([^)]+)\)/)?.[1]);
      assert.equal(h.byClass('zg-toy-stage-range').hidden, true);
    }
    assert.equal(rotations.size, 4, 'the crescent follows direction in every quadrant');
    assert.equal(scales.size, 1, 'bringing the cursor close cannot squash or shrink the crescent');
    assert.equal(h.state, undefined, 'aiming alone never spends actions or changes combat state');
    board.dispatch('pointerleave'); assert.equal(aim.style.display, 'none');
    h.stop();
  }
  for (const mode of ['strike', 'cast']) {
    const h = harness(true, mode === 'cast' ? 'wizard' : 'knight', 'uk', state => {
      state.entities.find(e => e.id === 'minion').x = 50;
      state.entities.find(e => e.id === 'minion').y = 50;
      state.entities.find(e => e.id === 'wizard').x = 65;
    });
    h.action(mode).click(); const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
    const target = h.token(mode === 'cast' ? 'knight' : 'minion'); target.dispatch('focus');
    assert.equal(h.byClass('zg-toy-stage-range').hidden, true);
    assert.equal(aim.style.display, ''); assert.equal(aim.dataset.valid, 'true');
    assert.equal(aim.dataset.mode, mode); assert.equal(h.byClass('zg-toy-stage-forecast-lines'), null);
    assert(target.classList.contains('is-aim-valid'), 'the hovered legal target gets the bright attack rim');
    assert.equal(h.byClass('zg-toy-aim-tip'), null, 'neither melee nor spell has an arrowhead');
    assert.equal(h.byClass('zg-toy-aim-swirl'), null, 'neither action creates orbiting particle rings');
    assert.equal(h.byClass('zg-toy-aim-swing').style.display, mode === 'strike' ? '' : 'none');
    assert.equal(h.byClass('zg-toy-aim-line'), null, 'no connecting line under the particles');
    target.click(); await settle(); assert.equal(h.state.ap, 1); assert.equal(aim.style.display, 'none', 'preview clears after action');
    assert(!target.classList.contains('is-aim-valid'), 'target preview clears when the attack is committed');
    h.stop();
  }
  {
    const h = harness(true, 'knight', 'uk', state => { Object.assign(state.entities.find(e => e.id === 'minion'), {x: 50, y: 50}); });
    h.action('strike').click(); h.token('minion').dispatch('focus');
    assert(h.token('minion').classList.contains('is-aim-valid'));
    h.token('minion2').dispatch('focus');
    assert(!h.token('minion').classList.contains('is-aim-valid'), 'only the current target stays outlined');
    assert(h.token('minion2').classList.contains('is-aim-invalid'), 'a distant target cannot look hittable');
    h.byClass('zg-toy-stage-field').dispatch('pointerleave');
    assert(!h.token('minion2').classList.contains('is-aim-invalid'), 'leaving the field clears target feedback');
    h.token('minion').dispatch('focus'); h.token('knight').dispatch('focus');
    assert(!h.token('minion').classList.contains('is-aim-valid'), 'focusing the attacker clears the previous target');
    h.token('minion').dispatch('focus'); h.token('minion').dispatch('blur');
    assert(!h.token('minion').classList.contains('is-aim-valid'), 'tabbing away from a target clears its rim');
    h.token('minion').dispatch('focus'); h.action('move').click();
    assert(!h.token('minion').classList.contains('is-aim-valid'), 'switching ability clears the old attack rim');
    h.stop();
  }
  {
    const h = harness(false, 'knight', 'uk', state=>{state.entities.find(e=>e.id==='mother').x=38;}, true); await h.advance(5000);
    const badge = (id, kind) => h.token(id).all().find(node => node.classList.contains('zg-toy-token-status') && node.dataset.kind === kind);
    assert(badge('knight', 'guard').hidden); assert(badge('mother', 'hide').hidden);
    h.action('guard').click();
    assert.equal(h.action('guard').getAttribute('aria-pressed'),'true','guard waits for a specific resident');
    assert.equal(h.state,undefined,'selecting guard does not spend it');
    h.token('mother').dispatch('focus');assert(h.token('mother').classList.contains('is-aim-valid'));
    h.token('mother').click();assert(h.action('guard').classList.contains('is-activating'));
    await h.advance(700);
    h.document.hidden=true;h.listeners.get('document:visibilitychange')();await h.advance(700);
    assert(h.action('guard').classList.contains('is-activating'),'directed protection pauses with its scene');
    h.document.hidden=false;h.listeners.get('document:visibilitychange')();await h.advance(1800);
    assert(!h.action('guard').classList.contains('is-activating'));
    assert(!badge('knight','guard').hidden);assert(!badge('mother','protected').hidden);
    assert(badge('villager','protected').hidden,'other residents do not inherit the selected shield');
    h.token('mother').click();h.action('hide').click();await h.advance(900);
    assert(!badge('mother','hide').hidden);assert(!badge('mother','protected').hidden);
    h.byClass('zg-toy-stage-end-turn').click();await h.advance(500);
    assert(badge('mother','hide').hidden);assert(badge('knight','guard').hidden);assert(badge('mother','protected').hidden);
    h.token('knight').click();h.action('guard').click();h.token('mother').click();
    h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);
  }
  {
    const h = harness(true, 'knight', 'ru', state => { state.entities.find(e => e.id === 'wizard').x = 52; });
    assert.equal(h.byClass('zg-toy-stage-goal').textContent, 'Спаси жителей от волшебника');
    assert.equal(h.byClass('zg-toy-stage-forecast'),null,'future-turn overlay is removed');
    assert.equal(h.byClass('zg-toy-stage-forecast'),null,'future-turn overlay is removed');
    h.action('guard').click(); h.token('mother').click(); await settle();
    assert.equal(h.byClass('zg-toy-stage-forecast'),null,'future-turn overlay is removed');
    h.stop();
  }
  {
    const h = harness(); assert.equal(h.host.querySelectorAll('.zg-toy-stage-token').length, 7); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 3);
    for (const [id, file] of [['villager', 'villager'], ['other', 'villager'], ['mother', 'mother'], ['minion', 'spirit'], ['minion2', 'spirit']]) {
      const src = h.token(id).querySelector('img').src;
      assert.equal(src, 'assets/stories/esteros/toy-stage-v4/' + file + '.png');
      assert(fs.existsSync(src), 'dedicated full-resolution figure asset exists: ' + id);
      h.token(id).click(); assert.equal(h.byClass('zg-toy-stage-selected').querySelector('img').src, src, 'large portrait uses the same dedicated figure image');
    }
    h.token('wizard').click();
    const portrait = h.byClass('zg-toy-stage-selected').querySelector('img');
    assert(portrait.src.endsWith('/wizard.png')); assert.equal(h.byClass('zg-toy-stage-skills').querySelectorAll('svg').length, 0, 'abilities use painted assets rather than line-art app icons');
    for (const type of ['move', 'cast', 'summon']) { assert(h.action(type).querySelector('img').src.endsWith('/skill-' + type + '.png')); assert(fs.existsSync(h.action(type).querySelector('img').src)); }
    h.token('minion').click(); assert.notEqual(h.byClass('zg-toy-stage-selected').querySelector('img'), portrait, 'selection shows the actual figure portrait'); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Дух мерця'); assert.equal(h.byClass('zg-toy-stage-unit-caption').textContent, 'Твоя фігурка'); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 2); assert(h.action('strike')); assert(!h.action('cast'));
    h.token('knight').click(); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Лицар'); assert(h.action('guard').disabled); assert.equal(h.byClass('zg-toy-stage-end-turn').textContent, 'Завершити свій хід'); h.byClass('zg-toy-stage').dispatch('keydown', { key: '3' }); assert.equal(h.state, undefined, 'inspecting an opponent cannot invoke its guard by keyboard'); h.token('mother').click(); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 1); assert(h.action('hide').disabled, 'the wizard cannot command civilian shelter'); h.token('wizard').click(); assert.equal(h.byClass('zg-toy-stage-unit-caption').textContent, 'Твоя фігурка'); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 3);
    h.action('move').click(); assert.equal(h.action('move').getAttribute('aria-pressed'), 'true'); assert.equal(h.action('move').querySelector('.zg-toy-stage-skill-state'), null, 'the selected card is identified by its frame without an extra badge'); h.byClass('zg-toy-stage-field').dispatch('click', { clientX: 79 * 16, clientY: 50 * 10 }); await settle(); assert.equal(h.state, undefined, 'a zero-length move never spends an action');
    h.byClass('zg-toy-stage-field').dispatch('click', { clientX: 70 * 16, clientY: 50 * 10 }); await settle(); assert.equal(h.state.ap, 1); assert.equal(h.token('wizard').style.left, '70%'); assert.equal(h.sounds.filter(c => c === 'step').length, 1, 'reduced-motion move has one semantic step sound');
    h.action('cast').click(); h.token('knight').click(); await settle(); assert.equal(h.state.ap, 0); assert.equal(h.state.entities.find(e => e.id === 'knight').hp, 4); assert.equal(h.token('knight').querySelector('.zg-toy-token-health').textContent, '4/5', 'event.state snapshots render actual hit points'); assert(h.action('cast').disabled);
    h.byClass('zg-toy-stage-end-turn').click(); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Чарівник', 'the character name never becomes a turn-status heading'); await settle(); assert.equal(h.state.turn, 2); assert.equal(h.state.ap, 2); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 3);
    h.stop(); h.stop(); assert.equal(h.host.children.length, 0); assert.equal(h.stopped, 1); assert.equal(h.listeners.size, 0); assert.equal(h.frames.size, 0); assert.equal(h.timers.size, 0);
  }
  {
    const h = harness(); for (let i = 0; i < 6 && !h.byClass('zg-toy-stage-outcome'); i++) { h.byClass('zg-toy-stage-end-turn').click(); await settle(); }
    assert(h.byClass('zg-toy-stage-outcome')); assert.equal(h.state.phase, 'ended'); assert.equal(h.result, null, 'round completion waits for the explicit story continuation');
    h.byClass('zg-toy-stage-retry').click(); await settle(); assert.equal(h.byClass('zg-toy-stage-outcome'), null); assert.equal(h.host.querySelectorAll('.zg-toy-stage-token').length, 7);
    for (let i = 0; i < 6 && !h.byClass('zg-toy-stage-outcome'); i++) { h.byClass('zg-toy-stage-end-turn').click(); await settle(); }
    h.byClass('zg-toy-stage-outcome').querySelector('button').click(); await settle(); assert.equal(h.result.role, 'wizard'); assert.equal(h.result.saved, 3); assert.equal(h.result.hope, 1); assert.equal(h.host.children.length, 0); assert.equal(h.stopped, 1);
  }
  {
    const h = harness(false), field = h.byClass('zg-toy-stage-field'), panel = h.byClass('zg-toy-stage'); await h.advance(2700);
    h.action('move').click(); field.dispatch('click', { clientX: 70 * 16, clientY: 50 * 10 });
    assert.equal(h.token('wizard').style.left, '79%', 'walking starts at the previous location, not its result snapshot');
    await h.advance(400);
    const movingX = parseFloat(h.token('wizard').style.left); assert(movingX < 79 && movingX > 70); assert(h.token('wizard').classList.contains('is-walking'));
    assert(h.sounds.includes('step')); assert(h.byClass('zg-toy-stage-footprint'), 'a planted step leaves a short-lived cloth print');
    h.token('knight').click(); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Лицар'); assert.equal(parseFloat(h.token('wizard').style.left), movingX, 'inspection cannot rewind or finish an in-progress move');
    assert(h.action('guard').disabled); panel.dispatch('keydown', { key: '3' }); assert.equal(h.state.ap, 1, 'inspection cannot invoke enemy actions during movement');
    h.document.hidden = true; await h.advance(350); assert.equal(parseFloat(h.token('wizard').style.left), movingX, 'hidden motion does not jump forward'); h.document.hidden = false;
    await h.advance(1700); assert.equal(h.token('wizard').style.left, '70%'); assert(!h.token('wizard').classList.contains('is-walking')); assert.equal(h.sounds.filter(c => c === 'step').length, 4, 'one sound per physical landing, including arrival');
    assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Лицар', 'completed movement preserves an inspected enemy'); assert(h.action('guard').disabled); panel.dispatch('keydown', { key: '1' }); assert.equal(panel.dataset.mode, '');
    h.draws.length = 0; h.token('wizard').click(); h.action('cast').click(); h.token('knight').click(); await h.advance(140);
    assert(h.token('wizard').classList.contains('is-casting'), 'the caster winds up before releasing its particles');
    assert(!h.sounds.includes('cast'), 'release sound does not play at the start of the windup');
    await h.advance(140);
    assert(h.draws.every(p => ['#b58bce', '#dec1ed'].includes(p.color)), 'wizard flight uses violet particles'); h.token('knight').click();
    const castSamples = h.draws.length; assert(h.draws.some(p => p.x > 850), 'the cast renders travelling particles beyond the target feedback'); h.document.hidden = true; h.listeners.get('document:visibilitychange')(); await h.advance(900);
    assert.equal(h.draws.length, castSamples, 'hidden casting freezes rendered particles, not only the surrounding delay'); assert.equal(h.token('knight').querySelector('.zg-toy-token-health').textContent, '5/5', 'hidden cast cannot silently finish');
    h.document.hidden = false; h.listeners.get('document:visibilitychange')(); await h.advance(1300); assert.equal(h.token('knight').querySelector('.zg-toy-token-health').textContent, '4/5');
    assert(h.draws.every(p => ['#b58bce', '#dec1ed'].includes(p.color)), 'impact keeps the caster palette while the knight is inspected');
    h.byClass('zg-toy-stage-end-turn').click(); assert.equal(h.byClass('zg-toy-stage-end-turn').textContent, 'Хід супротивника'); h.token('wizard').click(); assert(h.action('cast').disabled); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Чарівник');
    h.stop(); await settle(); assert.equal(h.frames.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.host.children.length, 0);
  }
  {
    const h = harness(false, 'knight', 'ru'), field = h.byClass('zg-toy-stage-field'); await h.advance(2700);
    h.action('move').click(); field.dispatch('click', { clientX: 57 * 16, clientY: 36 * 10 }); await h.advance(1750);
    assert.equal(h.state.ap, 1); h.action('strike').click(); assert(h.token('minion').classList.contains('is-targetable'), 'reachable spirits are visibly marked before the knight attacks'); h.token('minion').click();
    await h.advance(110); assert(h.sounds.includes('windup')); assert(!h.sounds.includes('strike'), 'impact does not play at the start of windup');
    await h.advance(40); assert(!h.sounds.includes('strike')); const pull = h.token('knight').style.transform.match(/translate\(([-.\d]+)px,([-.\d]+)px\)/); assert(Number(pull[1]) < 0 && Number(pull[2]) > 0, 'windup pulls opposite the actual target direction');
    await h.advance(210); assert.equal(h.sounds.filter(c => c === 'strike').length, 1); assert(h.token('minion').classList.contains('is-recoiling'), 'target reacts at contact, not after recovery');
    const contact = h.byClass('zg-toy-effect-anchor'), victim = h.token('minion');
    const contactX = parseFloat(contact.style.left) * 16, contactY = parseFloat(contact.style.top) * 10;
    const victimX = parseFloat(victim.style.left) * 16, victimY = parseFloat(victim.style.top) * 10;
    assert(Math.abs(Math.hypot(contactX - victimX, contactY - victimY) - victim.offsetWidth * .42) < 1e-6, 'the rotated impact stays anchored on the struck rim');
    assert(contactX < victimX && contactY > victimY, 'the impact is on the side facing the attacker');
    assert.equal(contact.children[0].style.left, '0', 'rotation uses a local origin instead of moving the impact away from contact');
    await h.advance(32);
    const recoil = h.token('minion').style.transform.match(/translate\(([-.\d]+)px,([-.\d]+)px\)/);
    assert(Number(recoil[1]) > 0 && Number(recoil[2]) < 0, 'the target recoils away from the actual attack direction');
    await h.advance(1300); assert.equal(h.sounds.filter(c => c === 'hurt').length, 1, 'semantic hit does not replay a delayed reaction'); assert.equal(h.token('knight').style.transform, ''); assert(Math.abs(parseFloat(h.token('knight').style.left) - 57) < 1e-8); assert.equal(h.token('minion').dataset.status, 'fallen');
    h.stop(); await settle(); assert.equal(h.frames.size, 0); assert.equal(h.timers.size, 0);
  }
  {
    const h = harness(false, 'knight', 'ru'); await h.advance(2700); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Рыцарь'); assert.equal(h.action('guard').querySelector('.zg-toy-stage-skill-caption').textContent, 'Прикрыть'); assert(h.action('guard').querySelector('img').src.endsWith('/skill-guard.png')); h.action('guard').click(); h.token('mother').click(); assert(h.frames.size > 0); h.stop(); await settle(); assert.equal(h.result, null); assert.equal(h.host.children.length, 0); assert.equal(h.listeners.size, 0); assert.equal(h.frames.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.stopped, 1, 'closing midway through an effect cannot continue the round or leak audio');
  }
  {
    const h = harness(false, 'knight', 'ru');
    assert(h.token('minion').hidden && h.token('minion2').hidden, 'spirits are absent before the wizard calls them');
    assert(h.action('strike').disabled); h.byClass('zg-toy-stage').dispatch('keydown', { key: '2' }); h.byClass('zg-toy-stage-end-turn').click();
    assert.equal(h.state, undefined, 'opening cannot spend an action or skip a turn');
    await h.advance(900); assert(h.token('minion').hidden); assert(h.sounds.includes('summon'));
    h.document.hidden = true; await h.advance(1500); assert(h.token('minion').hidden, 'opening pauses on a hidden page');
    h.document.hidden = false; await h.advance(350); assert(!h.token('minion').hidden && h.token('minion2').hidden, 'first spirit materializes before the second');
    h.token('wizard').click(); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Волшебник'); assert(h.action('cast').disabled);
    await h.advance(1500); assert(!h.token('minion2').hidden); assert(!h.byClass('zg-toy-stage-end-turn').disabled); assert.equal(h.state, undefined, 'opening is presentation only; initial action pool is intact');
    h.token('knight').click(); h.action('strike').click();
    assert(h.byClass('zg-toy-stage-hint').textContent.includes('Сначала подойди'));
    h.token('minion').click(); assert.equal(h.state.ap, 2); assert(h.byClass('zg-toy-stage-hint').textContent.includes('Цель слишком далеко'));
    h.token('wizard').click(); assert(h.byClass('zg-toy-stage-hint').textContent.includes('Волшебника он не атакует'));
    h.token('mother').click(); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Жительница', 'friendly inspection exits targeting without an invalid attack');
    assert(h.action('hide')); assert(!h.action('hide').disabled); assert.equal(h.host.querySelectorAll('.zg-toy-stage-skill').length, 1);
    h.action('hide').click(); await h.advance(900); assert.equal(h.state.ap, 1); assert(h.state.entities.find(e => e.id === 'mother').sheltered); assert(h.token('mother').classList.contains('is-sheltered')); assert(h.action('hide').disabled);
    h.byClass('zg-toy-stage').dispatch('keydown', { key: '1' }); assert.equal(h.state.ap, 1, 'shelter cannot be stacked'); h.stop(); await settle(); assert.equal(h.frames.size, 0);
  }
  {
    const h = harness(false, 'knight'); await h.advance(600); h.stop(); await h.advance(2500);
    assert.equal(h.host.children.length, 0); assert.equal(h.frames.size, 0); assert.equal(h.stopped, 1, 'closing during the opening cancels every summon');
  }
  {
    const h = harness(false, 'wizard', 'ru', state => { state.entities.find(e => e.id === 'wizard').x = 52; state.entities.find(e => e.id === 'mother').sheltered = true; state.randomSeed = 1; });
    await h.advance(2700); h.action('cast').click(); h.token('mother').click(); await h.advance(800);
    assert(h.byClass('zg-toy-stage-miss'), 'a disadvantaged miss is visibly distinct from damage'); assert.equal(h.byClass('zg-toy-stage-miss').textContent, 'Мимо');
    assert(!h.token('mother').classList.contains('is-hit')); assert(!h.sounds.includes('hurt'));
    await h.advance(700); assert.equal(h.state.entities.find(e => e.id === 'mother').hp, 1); assert(!h.token('mother').classList.contains('is-sheltered')); assert.equal(h.state.ap, 1); h.stop(); await settle();
  }
  {
    const h = harness(true,'knight','ru',state=>{state.combatHope=1;});
    assert.equal(h.byClass('zg-toy-stage-hope-count').textContent,'1/6');
    assert(!h.action('strike').disabled,'basic strike remains available at the last hope');
    assert.equal(h.action('strike').querySelector('.zg-toy-stat-hope'),null,'basic strike has no hope cost');
    assert(h.action('guard').disabled,'the last hope cannot be spent on guard');
    assert.match(h.action('guard').title,/нужно 2/);
    h.byClass('zg-toy-stage').dispatch('keydown',{key:'3'});assert.equal(h.state,undefined);
    assert.equal(h.action('move').querySelector('.zg-toy-stat-hope'),null);
    h.action('strike').click();assert.equal(h.byClass('zg-toy-stage').dataset.mode,'strike');
    h.stop();await settle();
  }
  {
    const h = harness(false, 'knight', 'ru', state => { state.combatHope = 0; }); await h.advance(2700);
    h.byClass('zg-toy-stage-end-turn').click();
    for (let i = 0; i < 100 && !h.byClass('zg-toy-hope-mote'); i++) await h.advance(100);
    assert(h.byClass('zg-toy-hope-mote'), 'round regeneration travels from the remaining residents to the hope meter');
    const mote = h.byClass('zg-toy-hope-mote'), oldX = mote.style.left; h.document.hidden = true; await h.advance(1000); assert.equal(mote.style.left, oldX, 'regeneration pauses with the hidden scene');
    h.document.hidden = false; await h.advance(1600); assert.equal(h.state.combatHope, 3); assert.equal(h.byClass('zg-toy-stage-hope-count').textContent, '3/6'); assert.equal(h.byClass('zg-toy-hope-mote'), null);
    h.stop(); await settle();
  }
  {
    const h = harness(false, 'wizard', 'ru', state => { for (const unit of state.entities.filter(e => e.team === 'civilian')) unit.x = 18; }); await h.advance(2700);
    h.byClass('zg-toy-stage-end-turn').click();
    for (let i = 0; i < 140 && h.byClass('zg-toy-stage-end-turn').textContent !== 'Отступление…'; i++) await h.advance(100);
    assert.equal(h.byClass('zg-toy-stage-end-turn').textContent, 'Отступление…'); assert.equal(h.byClass('zg-toy-stage-hope-count').textContent, '1/6'); assert.equal(h.byClass('zg-toy-stage-hope-regen').textContent, '+0 от жителей за раунд');
    const knightX = parseFloat(h.token('knight').style.left); await h.advance(500); assert(parseFloat(h.token('knight').style.left) < knightX, 'the knight actually walks toward the village after the last resident leaves');
    for (let i = 0; i < 100 && !h.byClass('zg-toy-stage-outcome'); i++) await h.advance(100);
    assert(h.byClass('zg-toy-stage-outcome')); assert.equal(h.token('knight').dataset.status, 'retreated'); assert.equal(h.state.outcome.knightFallen, false); assert.equal(h.state.combatHope, 1);
    assert.equal(h.byClass('zg-toy-stage-outcome').querySelector('strong').textContent, 'Рыцарь отступил'); h.stop(); await settle();
  }
  {
    const h = harness(true, 'knight', 'ru', state => { for (const unit of state.entities.filter(e => e.team === 'civilian')) unit.x = 18; });
    h.byClass('zg-toy-stage-end-turn').click(); await settle();
    assert(h.state.outcome.knightRetreated); assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Рыцарь', 'the player knight keeps his own name after retreat');
    assert(h.byClass('zg-toy-stage-selected').querySelector('img').src.endsWith('/knight.png'));
    assert.equal(h.byClass('zg-toy-stage-unit-caption').textContent, 'Отступил');
    assert.equal(h.byClass('zg-toy-stage-unit-stats').querySelector('.zg-toy-stat-health').querySelector('.zg-toy-stat-value').textContent, '5/5');
    assert(h.action('strike').disabled); h.stop(); await settle();
  }
  {
    const h = harness(true, 'knight', 'ru', state => {
      const unit = id => state.entities.find(e => e.id === id);
      unit('wizard').x = 65; unit('minion').x = 50; unit('minion').y = 50;
    }, true);
    await settle();
    for (let i = 0; i < 4; i++) {
      h.token('knight').click(); h.action('strike').click(); h.token('minion').click(); await settle();
      assert.equal(h.state.ap, 2); assert.equal(h.state.combatHope, 6);
      h.token('wizard').click(); assert(!h.action('cast').disabled, 'both sides can be selected in practice');
      h.action('cast').click(); h.token('knight').click(); await settle();
      assert.equal(h.state.entities.find(e => e.id === 'knight').hp, 5);
    }
    assert.equal(h.byClass('zg-toy-stage-skill-cost').textContent, '∞');
    assert.equal(h.byClass('zg-toy-stage-forecast'),null);
    h.token('villager').click(); h.action('hide').click(); await settle();
    assert(!h.action('hide').disabled, 'repeat hiding for animation review');
    h.stop(); await settle(); assert.equal(h.listeners.size, 0);
  }
  {
    const h = harness(true, 'knight', 'ru', null, true);
    h.action('strike').click(); h.token('minion').click();
    assert(h.byClass('zg-toy-click-impact').classList.contains('is-rejected'), 'rejected attacks acknowledge the clicked target'); await settle();
    assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Рыцарь', 'an invalid practice attack keeps the attacking figure selected');
    assert.equal(h.action('strike').getAttribute('aria-pressed'), 'true', 'a distant target does not silently cancel the attack');
    assert(h.byClass('zg-toy-stage-hint').textContent.includes('Цель слишком далеко'));
    assert.equal(h.state.ap, 2);
    h.token('wizard').click(); await settle();
    assert(h.byClass('zg-toy-stage-hint').textContent.includes('Волшебника он не атакует'));
    assert.equal(h.action('strike').getAttribute('aria-pressed'), 'true');
    h.byClass('zg-toy-stage-field').dispatch('click', { clientX: 1000, clientY: 200 });
    assert.equal(h.byClass('zg-toy-click-impact').style.left, '62.5%', 'empty-target feedback stays at the clicked point'); await settle();
    assert(h.byClass('zg-toy-stage-hint').textContent.includes('нужна другая цель'), 'empty ground gives feedback instead of silently ignoring an attack');
    assert.equal(h.action('strike').getAttribute('aria-pressed'), 'true');
    assert.equal(h.state.ap, 2); assert.equal(h.state.combatHope, 6);
    assert(h.state.entities.every(e => e.hp === e.maxHp), 'invalid attacks never deal damage');
    h.stop(); await settle();
  }
  {
    const h = harness(true, 'knight', 'uk', state => {
      const spirit = state.entities.find(e => e.id === 'minion'); spirit.x = 50; spirit.y = 50;
    });
    h.action('strike').click();
    const board = h.byClass('zg-toy-stage-field');
    board.dispatch('pointermove', { clientX: 829, clientY: 500 }); await h.advance(16);
    assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid, 'true', 'preview finds a target just outside its visible token');
    board.dispatch('click', { clientX: 829, clientY: 500 }); await settle();
    assert.equal(h.state.entities.find(e => e.id === 'minion').hp, 0, 'the same near-token position commits the previewed attack');
    assert.equal(h.state.ap, 1); assert.equal(h.state.combatHope, 3);
    assert.equal(h.sounds.filter(cue => cue === 'strike').length, 1);
    h.stop(); await settle();
  }
  {
    const h = harness(true, 'wizard', 'uk'); h.action('cast').click();
    h.byClass('zg-toy-stage-field').dispatch('click', { clientX: 1000, clientY: 200 }); await settle();
    assert.equal(h.action('cast').getAttribute('aria-pressed'), 'true', 'empty casts keep targeting active');
    assert(h.byClass('zg-toy-stage-hint').textContent.includes('потрібна інша ціль'));
    assert.equal(h.state.ap, 2); assert(h.state.entities.every(e => e.hp === e.maxHp));
    assert(!h.sounds.includes('cast'), 'an invalid click does not pretend to cast a damaging spell');
    h.stop(); await settle();
  }
  for (const [width, height] of [[1600, 1000], [1200, 400], [400, 500]]) {
    const h = harness(true, 'knight', 'uk', state => {
      state.entities.forEach(entity => { entity.x = 20; entity.y = 20; });
      Object.assign(state.entities.find(e => e.id === 'knight'), {x: 40, y: 50});
      Object.assign(state.entities.find(e => e.id === 'minion'), {x: 60, y: 50});
    });
    h.token('knight').offsetWidth = 50; h.token('minion').offsetWidth = 38;
    h.setFieldSize(width, height); h.action('move').click();
    const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
    // Pointer lies off-centre inside the actual token; clicking it must use the same approach.
    board.dispatch('pointermove', {target: h.token('minion'), clientX: width * .6 - 10, clientY: height * .5 + 4}); await h.advance(16);
    const end = {x: Number(aim.dataset.reachableX), y: Number(aim.dataset.reachableY)};
    if(aim.dataset.valid==='false'){
      board.dispatch('click',{clientX:end.x,clientY:end.y});await settle();h.action('move').click();
      board.dispatch('pointermove',{target:h.token('minion'),clientX:width*.6-10,clientY:height*.5+4});await h.advance(16);
      end.x=Number(aim.dataset.reachableX);end.y=Number(aim.dataset.reachableY);
    }
    assert.equal(aim.dataset.valid, 'true'); assert.equal(h.byClass('zg-toy-aim-tip'), null);
    h.token('minion').click({clientX:width*.6-10,clientY:height*.5+4,detail:1}); await settle();
    assert.equal(h.byClass('zg-toy-stage-role').querySelector('strong').textContent, 'Лицар', 'clicking another figure in move mode approaches it instead of changing selection');
    let knight = h.state.entities.find(e => e.id === 'knight');
    assert(Math.abs(knight.x * width / 100 - end.x) < 1e-6); assert(Math.abs(knight.y * height / 100 - end.y) < 1e-6);
    // A long request may take a full step first; unlimited test is not needed to reach contact.
    let gap = Math.hypot(width*.6-knight.x*width/100,height*.5-knight.y*height/100);
    if (gap > 46.01) { h.action('move').click(); h.token('minion').click(); await settle(); knight = h.state.entities.find(e => e.id === 'knight'); gap = Math.hypot(width*.6-knight.x*width/100,height*.5-knight.y*height/100); }
    assert(Math.abs(gap - 46) < 1e-5, 'the visible rims stop with just the two-pixel gap at every aspect ratio');
    h.stop(); await settle();
  }
  {
    const h = harness(true, 'knight', 'uk', state => {
      state.entities.forEach(entity => { entity.x = 20; entity.y = 20; });
      Object.assign(state.entities.find(e => e.id === 'knight'), {x: 40, y: 50});
      Object.assign(state.entities.find(e => e.id === 'minion'), {x: 50, y: 50});
    });
    h.action('move').click(); h.token('minion').click(); await settle();
    const arrived = h.state.entities.find(e => e.id === 'knight').x;
    assert.equal(h.state.ap, 1);
    h.action('move').click(); h.token('minion').click(); await settle();
    assert.equal(h.state.ap, 1, 'repeated clicking at contact never wastes another action');
    assert.equal(h.state.entities.find(e => e.id === 'knight').x, arrived);
    h.byClass('zg-toy-stage').dispatch('keydown', {key: 'ArrowLeft'});
    h.byClass('zg-toy-stage').dispatch('keydown', {key: 'Enter', target: h.byClass('zg-toy-stage-field')}); await settle();
    assert(h.state.entities.find(e => e.id === 'knight').x < arrived, 'a touching figure can step away without getting stuck');
    h.stop(); await settle();
  }
  for (const [width, height] of [[1200, 400], [400, 500]]) {
    for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
      const h = harness(true, 'knight', 'uk', state => {
        state.entities.forEach(entity => { entity.x = 20; entity.y = 20; });
        const knight = state.entities.find(e => e.id === 'knight'); knight.x = 50; knight.y = 40;
      });
      h.setFieldSize(width, height); h.action('move').click();
      const board = h.byClass('zg-toy-stage-field'), aim = h.byClass('zg-toy-stage-aim');
      const start = { x: width / 2, y: height * .4 }, radius = 24 * height / 100 * Math.sqrt(width / height / 1.6);
      const pointer = multiplier => ({ clientX: start.x + Math.cos(angle) * radius * multiplier, clientY: start.y + Math.sin(angle) * radius * multiplier });
      board.dispatch('pointermove', pointer(1.2)); await h.advance(16);
      const drawnRadius = Math.hypot(Number(aim.dataset.reachableX) - start.x, Number(aim.dataset.reachableY) - start.y);
      assert(Math.abs(drawnRadius - radius) < 1e-6, `${width}x${height}, angle ${angle}: visible radius ${drawnRadius} must equal ${radius}`);
      assert.equal(aim.dataset.capped, 'true'); assert.equal(aim.dataset.valid, 'true','a far click still commits the reachable portion'); assert.equal(aim.dataset.error, '');
      board.dispatch('click', pointer(1.2)); await settle();
      assert.equal(h.state.ap, 1, 'a far click spends one action and reaches the previewed boundary in every direction');
      assert.equal(h.state.fieldAspect, width / height);
      const knight = h.state.entities.find(e => e.id === 'knight');
      assert(Math.abs(knight.x * width / 100 - pointer(1).clientX) < 1e-6);
      assert(Math.abs(knight.y * height / 100 - pointer(1).clientY) < 1e-6);
      h.stop(); await settle();
    }
  }
  {
    const h = harness(false, 'knight', 'uk', state => {
      state.entities.forEach(entity => { entity.x = 20; entity.y = 20; });
      const knight = state.entities.find(e => e.id === 'knight'); knight.x = 50; knight.y = 50;
    }, true);
    await h.advance(5000); h.setFieldSize(1200, 400); h.action('move').click();
    const board = h.byClass('zg-toy-stage-field');
    board.dispatch('click', { clientX: 660, clientY: 200 }); await h.advance(210);
    assert.equal(h.token('knight').dataset.moving, 'true');
    h.setFieldSize(400, 500); await h.advance(1700);
    assert(Math.abs(parseFloat(h.token('knight').style.left) - 55) < 1e-8);
    h.action('move').click(); board.dispatch('pointermove', { clientX: 295, clientY: 250 }); await h.advance(16);
    assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid, 'true', 'finishing an in-flight action must not restore the old field aspect');
    board.dispatch('click', { clientX: 295, clientY: 250 }); await h.advance(1700);
    assert.equal(h.state.fieldAspect, .8);
    assert(Math.abs(h.state.entities.find(e => e.id === 'knight').x - 73.75) < 1e-8, 'the next real move uses the resized field geometry');
    h.stop(); await settle(); assert.equal(h.frames.size, 0);
  }
  console.log('PASS meadow UI: real engine actions, invalid input, two actions, event snapshots, sounds once, opponent turn, outcome handoff, retry, and cancellation cleanup.');
})().catch(error => { console.error(error); process.exitCode = 1; });

module.exports={harness,settle};
