const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
function harness() {
  class Node {
    constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.events = {}; this.style = { setProperty(k,v) { this[k] = v; } }; this.className = ''; this.textContent = ''; this.hidden = false; this.rect = { left:800, top:600, width:150, height:150, bottom:750 }; this.classList = { add: c => this.className += ' ' + c, remove: c => this.className = this.className.split(' ').filter(x => x !== c).join(' '), contains: c => this.className.split(' ').includes(c) }; }
    append(...nodes) { nodes.forEach(n => { n.parent = this; this.children.push(n); }); }
    remove() { this.parent.children = this.parent.children.filter(n => n !== this); }
    contains(n) { return n === this || this.children.some(c => c.contains(n)); }
    closest(s) { return this.classList.contains(s.slice(1)) ? this : this.parent?.closest(s); }
    querySelectorAll(s) { return this.children.flatMap(c => [...(c.classList.contains(s.slice(1)) ? [c] : []), ...c.querySelectorAll(s)]); }
    querySelector(s) { return this.querySelectorAll(s)[0]; }
    setAttribute(k,v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(k,f) { this.events[k] = f; } removeEventListener(k) { delete this.events[k]; }
    getBoundingClientRect() { return this.tag === 'aside' ? { width:292, height:130 } : this.rect; }
  }
  const panel = new Node('section'), shelf = new Node('div'), body = new Node('body'); shelf.className = 'zg-toy-stage-skills'; panel.append(shelf); body.append(panel); panel.dataset.selectedTeam = 'wizard';
  const events = {}, timers = new Map(); let id = 0, observer;
  const doc = { body, documentElement:{clientWidth:1000,clientHeight:800}, createElement: t => new Node(t), addEventListener: (k,f) => events['doc:'+k] = f, removeEventListener: k => delete events['doc:'+k] };
  const w = { addEventListener: (k,f) => events[k] = f, removeEventListener: k => delete events[k], MutationObserver: class { constructor(fn) { this.fn = fn; observer = this; } observe() {} disconnect() { this.stopped = true; } } };
  vm.runInNewContext(fs.readFileSync('story-toy-ability-popover.js','utf8'), { window:w, document:doc, setTimeout: f => { timers.set(++id,f); return id; }, clearTimeout: id => timers.delete(id) });
  function card(caption='Поджог', description='Поджигает домик до основания.') {
    const c = new Node('button'), title = new Node('span'), text = new Node('span'); c.className = 'zg-toy-stage-skill'; title.className = 'zg-toy-stage-skill-caption'; title.textContent = caption; text.className = 'zg-toy-stage-skill-tooltip'; text.textContent = description; c.append(title,text); c.setAttribute('title',description); shelf.append(c); return c;
  }
  return { panel, body, shelf, card, events, timers, w, get observer(){return observer;}, flush(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}} };
}

test('popover stays in the viewport at both edges and flips below when needed', () => {
  const h = harness(), place = h.w.ZargotaToyAbilityPopover.placement;
  for (const left of [-30,0,280,940]) {
    const p = place({left,top:620,bottom:750,width:150},292,130,{width:1000,height:800});
    assert(p.left >= 12 && p.left + 292 <= 988); assert.equal(p.top,476); assert.equal(p.below,false);
  }
  const p = place({left:200,top:12,bottom:100,width:150},292,130,{width:1000,height:800});
  assert.equal(p.top,114); assert.equal(p.below,true);
});

test('disabled and enemy abilities remain readable on hover without a duplicate native title', () => {
  const h = harness(), c = h.card(); c.disabled = true; c.setAttribute('aria-describedby','other-help');
  c.dataset.skillDescription='Поджигает домик до основания.'; c.dataset.skillStatus='Ход соперника.';
  const api = h.w.ZargotaToyAbilityPopover.attach(h.panel);
  assert.equal(c.getAttribute('title'),null); h.panel.events.pointerover({target:c,relatedTarget:null,pointerType:'mouse'}); h.flush();
  const popup = h.body.children.find(n => n.tag === 'aside');
  assert.equal(popup.hidden,false); assert.equal(popup.children[0].textContent,'Поджог'); assert.match(popup.children[1].textContent,/Поджигает/);
  assert.equal(popup.dataset.team,'wizard'); assert.equal(popup.dataset.unavailable,'true');
  assert.equal(popup.children[2].textContent,'Ход соперника.'); assert.equal(popup.children[2].hidden,false);
  assert.equal(c.getAttribute('aria-describedby'),'other-help '+popup.id);
  h.events['doc:scroll'](); assert.equal(popup.hidden,true); assert.equal(c.getAttribute('aria-describedby'),'other-help');
  api.destroy(); assert.equal(c.getAttribute('title'),'Поджигает домик до основания.'); assert(h.observer.stopped);
  assert.equal(Object.keys(h.panel.events).length,0); assert.equal(Object.keys(h.events).length,0); assert.equal(h.timers.size,0);
});

test('rerender cancels stale hover, fresh localized cards work on focus, and destroy is idempotent', () => {
  const h = harness(), c = h.card(), api = h.w.ZargotaToyAbilityPopover.attach(h.panel);
  h.panel.events.pointerover({target:c,relatedTarget:null,pointerType:'mouse'}); assert.equal(h.timers.size,1);
  c.remove(); h.observer.fn(); assert.equal(h.timers.size,0);
  const uk = h.card('Темна нитка','Одна дія · ціль у межах нитки'); h.observer.fn();
  h.panel.events.focusin({target:uk}); const popup = h.body.children.find(n => n.tag === 'aside');
  assert.equal(popup.hidden,false); assert.equal(popup.children[1].textContent,'Одна дія · ціль у межах нитки');
  h.panel.events.keydown({key:'Escape',preventDefault(){},stopPropagation(){}}); assert.equal(popup.hidden,true); assert.equal(uk.getAttribute('aria-describedby'),null);
  h.panel.events.pointerover({target:uk,relatedTarget:null,pointerType:'touch'}); assert.equal(h.timers.size,0);
  api.destroy(); api.destroy(); assert.equal(h.body.children.length,1); assert.equal(h.timers.size,0);
});

test('Escape dismisses a visible or pending tooltip before the board can close, but passes through otherwise', () => {
  const h=harness(),c=h.card(),api=h.w.ZargotaToyAbilityPopover.attach(h.panel);
  const press=()=>{const event={key:'Escape',prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};h.panel.events.keydown(event);return event;};
  assert.equal(press().stopped,false,'no tooltip leaves the board Escape handler available');
  h.panel.events.pointerover({target:c,relatedTarget:null,pointerType:'mouse'});
  const pending=press();assert(pending.prevented&&pending.stopped);assert.equal(h.timers.size,0);
  h.panel.events.focusin({target:c});const popup=h.body.children.find(n=>n.tag==='aside');assert.equal(popup.hidden,false);
  const shown=press();assert(shown.prevented&&shown.stopped);assert.equal(popup.hidden,true);assert.equal(c.getAttribute('aria-describedby'),null);
  assert.equal(press().stopped,false,'a second Escape is free to close the board');
  api.destroy();
});
