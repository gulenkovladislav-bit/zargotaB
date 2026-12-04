(function (w) {
  'use strict';
  let serial = 0;
  const selector = '.zg-toy-stage-skill';
  function placement(anchor, width, height, viewport) {
    const margin = 12, gap = 14;
    const left = Math.max(margin, Math.min(anchor.left + anchor.width / 2 - width / 2, viewport.width - width - margin));
    const above = anchor.top - height - gap;
    const below = anchor.bottom + gap;
    const top = above >= margin ? above : below + height <= viewport.height - margin ? below : Math.max(margin, Math.min(above, viewport.height - height - margin));
    return { left, top, below: top >= anchor.bottom, pin: Math.max(20, Math.min(width - 20, anchor.left + anchor.width / 2 - left)) };
  }
  function attach(panel) {
    const doc = panel.ownerDocument || document;
    const popup = doc.createElement('aside'), heading = doc.createElement('strong'), detail = doc.createElement('p'), status = doc.createElement('small');
    popup.className = 'zg-toy-ability-popover'; popup.id = 'zg-toy-ability-popover-' + (++serial);
    popup.setAttribute('role', 'tooltip'); popup.hidden = true;
    status.className = 'zg-toy-ability-popover-status'; status.hidden = true;
    popup.append(heading, detail, status); (doc.body || panel).append(popup);
    panel.classList.add('has-ability-popover');
    let anchor = null, pending = null, timer = 0, disposed = false;
    const titles = new Map();
    function cardOf(target) { const card = target?.closest?.(selector); return card && panel.contains(card) ? card : null; }
    function cancelPending() { clearTimeout(timer); timer = 0; pending = null; }
    function undescribe(card) {
      if (!card) return;
      const ids = (card.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== popup.id);
      if (ids.length) card.setAttribute('aria-describedby', ids.join(' ')); else card.removeAttribute('aria-describedby');
    }
    function hide() {
      cancelPending(); undescribe(anchor); anchor = null;
      popup.classList.remove('is-visible'); popup.hidden = true;
    }
    function refresh() {
      if (disposed) return;
      for (const card of titles.keys()) if (!panel.contains(card)) titles.delete(card);
      for (const card of panel.querySelectorAll(selector)) {
        const title = card.getAttribute('title');
        if (title !== null) { titles.set(card, title); card.removeAttribute('title'); }
      }
      if (anchor && !panel.contains(anchor)) hide();
      if (pending && !panel.contains(pending)) cancelPending();
    }
    function show(card) {
      cancelPending();
      if (disposed || !panel.contains(card)) return;
      const caption = card.querySelector('.zg-toy-stage-skill-caption')?.textContent?.trim() || '';
      const text = card.dataset.skillDescription || card.querySelector('.zg-toy-stage-skill-tooltip')?.textContent?.trim() || card.querySelector('.zg-toy-stage-skill-description')?.textContent?.trim() || titles.get(card) || '';
      if (!text || !caption) { hide(); return; }
      undescribe(anchor); anchor = card; refresh();
      heading.textContent = caption; detail.textContent = text;
      status.textContent = card.dataset.skillStatus || ''; status.hidden = !status.textContent || status.textContent === text;
      popup.dataset.team = panel.dataset.selectedTeam || panel.dataset.role || 'knight';
      popup.dataset.unavailable = String(card.disabled || card.getAttribute('aria-disabled') === 'true');
      const width = doc.documentElement?.clientWidth || w.innerWidth || 1024;
      const height = doc.documentElement?.clientHeight || w.innerHeight || 768;
      popup.style.maxWidth = Math.max(100, width - 24) + 'px';
      popup.style.maxHeight = Math.max(80, height - 24) + 'px';
      popup.hidden = false;
      const a = card.getBoundingClientRect(), p = popup.getBoundingClientRect();
      const pos = placement({ ...a, bottom: a.bottom ?? a.top + a.height, left: a.left, top: a.top, width: a.width }, p.width, p.height, { width, height });
      popup.style.left = pos.left + 'px'; popup.style.top = pos.top + 'px';
      popup.style.setProperty('--tip-pin', pos.pin + 'px'); popup.dataset.placement = pos.below ? 'below' : 'above';
      const ids = (card.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (!ids.includes(popup.id)) ids.push(popup.id); card.setAttribute('aria-describedby', ids.join(' '));
      popup.classList.add('is-visible');
    }
    function pointerOver(event) {
      if (event.pointerType === 'touch') return;
      const card = cardOf(event.target);
      if (!card || card === anchor || card === pending || card.contains(event.relatedTarget)) return;
      hide(); pending = card; refresh(); timer = setTimeout(() => show(card), 140);
    }
    function pointerOut(event) {
      const card = cardOf(event.target);
      if (card && !card.contains(event.relatedTarget)) hide();
    }
    function focusIn(event) { const card = cardOf(event.target); if (card) show(card); }
    function focusOut(event) { if (!cardOf(event.relatedTarget)) hide(); }
    function keyDown(event) {
      if (event.key !== 'Escape' || (popup.hidden && !pending)) return;
      event.preventDefault(); event.stopPropagation(); hide();
    }
    const bindings = [['pointerover', pointerOver], ['pointerout', pointerOut], ['focusin', focusIn], ['focusout', focusOut], ['pointerdown', hide], ['click', hide], ['keydown', keyDown]];
    for (const [type, fn] of bindings) panel.addEventListener(type, fn, true);
    w.addEventListener('resize', hide); doc.addEventListener('scroll', hide, true);
    const shelf = panel.querySelector('.zg-toy-stage-skills');
    const observer = w.MutationObserver && shelf ? new w.MutationObserver(refresh) : null;
    observer?.observe(shelf, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    refresh();
    return { hide, refresh, destroy() {
      if (disposed) return; hide(); disposed = true; observer?.disconnect();
      for (const [type, fn] of bindings) panel.removeEventListener(type, fn, true);
      w.removeEventListener('resize', hide); doc.removeEventListener('scroll', hide, true);
      for (const [card, title] of titles) if (panel.contains(card) && card.getAttribute('title') === null) card.setAttribute('title', title);
      titles.clear(); popup.remove(); panel.classList.remove('has-ability-popover');
    } };
  }
  w.ZargotaToyAbilityPopover = { attach, placement };
})(window);
