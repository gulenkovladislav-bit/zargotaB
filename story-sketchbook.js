(function (w) {
  'use strict';
  const INK_TO_TURN = 150;
  function isLecture(config) {
    return !!config?.pages?.[0]?.includes('/lin-in/textbook-01/') && !!config.entries?.length;
  }
  function availablePageCount(config, run) {
    const locked = config.pages.findIndex((_, i) => {
      const gate = config.pageUnlocks?.[i];
      return gate && ((gate.book && !run?.bookChoices?.[gate.book]?.finished) ||
        (gate.flag && !run?.flags?.[gate.flag]) || (gate.scene && !run?.visitedScenes?.[gate.scene]));
    });
    return locked < 0 ? config.pages.length : locked;
  }
  function drawChoice(ink, paths) {
    ink.save();
    ink.strokeStyle = '#20170f'; ink.lineWidth = 1.8;
    ink.lineCap = 'round'; ink.lineJoin = 'round';
    paths.forEach(path => ink.stroke(new Path2D(path)));
    ink.restore();
  }

  function showDeskPage(token, book, progress) {
    const index = progress.deskPage ?? (progress.finished ? book.pages.length - 1 : -1);
    const image = token?.querySelector('img');
    if (!image || !book.pages[index]) return;
    image.src = book.pages[index];
    token.querySelector('.zg-desk-book-ink')?.remove();
    const choice = book.entries[index]?.choices?.find(c => c.id === progress[index]);
    const marks = progress.freeInk?.pages?.[index];
    if (!marks?.length && !choice?.strokes?.length) return;
    const overlay = document.createElement('canvas');
    overlay.className = 'zg-desk-book-ink';
    overlay.width = 1200; overlay.height = 675;
    overlay.style.scale = image.style.scale;
    overlay.setAttribute('aria-hidden','true');
    const ink = overlay.getContext('2d');
    if (choice?.strokes?.length) drawChoice(ink, choice.strokes);
    if (marks?.length) w.ZargotaBookInk.render(ink, marks);
    image.after(overlay);
  }

  function open(layer, cover, config, reduced, hooks = {}) {
    const reader = document.createElement('section');
    reader.className = 'zg-sketch-reader';
    reader.hidden = true;
    const uk = w.ZargotaI18n?.getLocale() === 'uk';
    const local = (o, key) => (uk ? o?.[key + 'Uk'] : o?.[key]) || o?.[key] || '';
    const bookTitle = local(config, 'title') || 'Альбом № 1';
    reader.setAttribute('aria-label', bookTitle);
    const stage = document.createElement('div');
    stage.className = 'zg-sketch-stage';
    const nav = document.createElement('div');
    nav.className = 'zg-sketch-nav';
    const counter = document.createElement('output');
    const buttons = [-1, 1].map(direction => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = direction < 0 ? '‹' : '›';
      button.setAttribute('aria-label', direction < 0 ? (uk ? 'Попередній розворот' : 'Предыдущий разворот') : (uk ? 'Наступний розворот' : 'Следующий разворот'));
      button.onclick = event => { event.stopPropagation(); turn(direction); };
      return button;
    });
    const title = document.createElement('span');
    title.textContent = bookTitle;
    nav.append(title, buttons[0], counter, buttons[1]);
    const lecture = isLecture(config);
    reader.append(stage);
    if (!lecture) reader.append(nav);
    layer.append(reader);
    let index = 0, passage = 0, locked = true, stopped = false, shown = false;
    const progress = hooks.progress || {};
    function load(src) {
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      img.src = src;
      return img;
    }
    const pages = config.pages.slice(0, availablePageCount(config, hooks.run)).map(load);
    const openingIndex = config.pageUnlocks && pages.length > (progress.seenPageCount ?? config.initialPages)
      ? pages.length - 1 : 0;
    const surfaces = new Map();
    const inkState = lecture && w.ZargotaBookInk ? (progress.freeInk ||= { pages: {} }) : null;
    let inkTools = null, drawing = false, quillHeld = false, inkSpent = 0;
    let returnedQuill = false;
    const inkHint = document.createElement('p');
    inkHint.className = 'zg-ink-hint';
    inkHint.setAttribute('role', 'status');
    inkHint.hidden = true;
    if (lecture) reader.classList.add('is-lecture-book');
    function updateInkHint() {
      let text = '';
      if (drawing && quillHeld && inkSpent < INK_TO_TURN) {
        text = uk ? 'Вмочи перо в чорнило й додай портрету кілька власних штрихів.' : 'Обмакни перо в чернила и добавь портрету несколько своих штрихов.';
      } else if (drawing && quillHeld) {
        text = uk
          ? 'Домалюй портрет на свій смак. Щоб продовжити, поклади перо на місце біля чорнильниці.'
          : 'Дорисуй портрет по-своему. Чтобы продолжить, положи перо на место рядом с чернильницей.';
      } else if (drawing && inkSpent < INK_TO_TURN && returnedQuill) {
        text = uk ? 'Ще кілька штрихів. Візьми перо, щоб завершити малюнок.' : 'Ещё несколько штрихов. Возьми перо, чтобы закончить рисунок.';
      } else if (drawing && inkSpent < INK_TO_TURN) {
        text = uk
          ? 'Візьми перо праворуч і вмочи в чорнило. Додай до портрета кілька власних штрихів.'
          : 'Возьми перо справа и обмакни в чернила. Добавь портрету пару своих штрихов.';
      } else if (quillHeld && passage === config.entries?.[index]?.passages?.length - 1 && !config.entries[index].passages.some(beat => beat.allowInk)) {
        text = uk ? 'Щоб перегорнути сторінку, поклади перо біля чорнильниці.' : 'Чтобы перевернуть страницу, положи перо рядом с чернильницей.';
      }
      inkHint.hidden = !text;
      if (inkHint.textContent !== text) inkHint.textContent = text;
    }
    function setDrawing(value) {
      drawing = value;
      reader.classList.toggle('is-ink-writing', value);
      updateInkHint();
      hooks.onWritingChange?.(drawing && quillHeld);
    }
    function setInkPage() {
      const paper = printedSurface(index), strokes = inkState.pages[index] ||= [];
      inkSpent = w.ZargotaBookInk.inkSpent(strokes);
      if (inkTools) {
        inkTools.setPage(paper, strokes);
        return;
      }
      inkTools = w.ZargotaBookInk.open({
        host: reader, stage, image: paper, strokes, hint: inkHint,
        state: inkState, uk, sound: hooks.audioContext,
        canWrite: () => drawing && !locked && !stopped,
        onHeldChange(held) {
          quillHeld = held;
          hooks.onWritingChange?.(drawing && held);
          if (!held && drawing) returnedQuill = true;
          updateInkHint();
          hooks.onAnswersChanged?.();
        },
        onInkSpent(amount) {
          const wasReady = inkSpent >= INK_TO_TURN;
          inkSpent += amount;
          if (!wasReady && inkSpent >= INK_TO_TURN) {
            updateInkHint();
            hooks.onAnswersChanged?.();
          }
        }
      });
    }
    function startDrawing() {
      if (drawing || stopped || locked) return;
      setDrawing(true);
      hooks.onAnswersChanged?.();
    }
    function finishLecture() {
      if (locked || stopped) return;
      locked = true;
      hooks.onFinishLecture?.();
    }
    function pageSurface(i) {
      const original = printedSurface(i), marks = inkState?.pages[i];
      if (!marks?.length) return original;
      const sheet = document.createElement('canvas');
      sheet.width = sheet.naturalWidth = original.naturalWidth;
      sheet.height = sheet.naturalHeight = original.naturalHeight;
      const ctx = sheet.getContext('2d');
      ctx.drawImage(original,0,0);ctx.scale(sheet.width/1200,sheet.height/675);
      w.ZargotaBookInk.render(ctx,marks);
      return sheet;
    }
    function printedSurface(i) {
      const choice = config.entries?.[i]?.choices?.find(c => c.id === progress[i]);
      if (!choice?.strokes?.length) return pages[i];
      if (surfaces.has(i)) return surfaces.get(i);
      const sheet = document.createElement('canvas');
      sheet.width = pages[i].naturalWidth; sheet.height = pages[i].naturalHeight;
      // Expose source dimensions to the same page-curl renderer as an image.
      sheet.naturalWidth = sheet.width; sheet.naturalHeight = sheet.height;
      const pen = sheet.getContext('2d');
      pen.drawImage(pages[i], 0, 0);
      pen.scale(sheet.width / 1200, sheet.height / 675);
      drawChoice(pen, choice.strokes);
      surfaces.set(i, sheet);
      return sheet;
    }
    const albumPath = 'assets/stories/objects/lin-in/album-01/';
    const floral = !!config.insideCover || config.pages[0].endsWith(albumPath + 'spread-01.png');
    const lining = floral ? load(config.insideCover || albumPath + 'inside-cover.webp') : null;
    const ready = Promise.all(pages.map(img => img.decode()));
    const halfOpen = !lecture && !floral && config.halfOpen ? load(config.halfOpen) : null;
    const materials = Promise.all([cover, lining, halfOpen].filter(Boolean).map(img => img.decode()));
    // Start all decodes during pickup. Handle failures even if the reader is closed early.
    const loaded = Promise.allSettled([ready, materials]);
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 612;
    let W = 1024, H = 612;
    canvas.style.cssText = 'width:100%;height:100%;object-fit:contain';
    const ctx = canvas.getContext('2d');
    let raf = 0, coverFade = null;
    const ease = t => t * t * (3 - 2 * t);
    function animate(ms, draw, finish) {
      const start = performance.now();
      function tick(now) {
        if (stopped) return;
        const t = reduced ? 1 : Math.min(1, (now - start) / ms);
        draw(ease(t));
        if (t < 1) raf = requestAnimationFrame(tick);
        else finish();
      }
      tick(start);
    }
    function half(image, side) {
      const w = image.naturalWidth / 2;
      ctx.drawImage(image, side * w, 0, w, image.naturalHeight, side * W/2, 0, W/2, H);
    }
    // Map narrow strips around the binding. Each strip picks its printed face
    // from its local angle, including during the curl through the vertical.
    function leaf(t, direction, front, back, board = false) {
      const flex = Math.sin(Math.PI * t);
      const edge = board ? 450 : W/2;
      const y = board ? 26 : 0, h = H - 2 * y;
      function point(u) {
        const angle = Math.PI * t + flex * u * (board ? .035 : .48);
        const lift = Math.sin(angle) * u;
        return {x:W/2 + direction * u * edge * Math.cos(angle), y:y - lift * 26,
          h:h + lift * 43, back:Math.cos(angle) < 0};
      }
      const count = 80;
      let a = point(0);
      for (let i = 0; i < count; i++) {
        const u = i / count, b = point((i + 1) / count);
        const img = a.back ? back : front;
        const sign = a.back ? -direction : direction;
        const sourceWidth = img.naturalWidth * (board ? 1 : .5);
        const sx = (board ? (sign > 0 ? 0 : 1) : .5) * img.naturalWidth +
          sign * sourceWidth * (sign > 0 ? u : (i+1)/count);
        ctx.drawImage(img, Math.max(0,sx), 0, sourceWidth/count, img.naturalHeight,
          Math.min(a.x,b.x), a.y, Math.abs(b.x-a.x)+.45, a.h);
        a = b;
      }
    }
    function controls() {
      counter.textContent = (index + 1) + ' / ' + pages.length;
      buttons[0].disabled = locked || index === 0;
      buttons[1].disabled = locked || index === pages.length - 1;
    }
    function notify() {
      const entry = config.entries?.[index];
      title.textContent = local(entry, 'title') || bookTitle;
      if (entry) hooks.onPage?.(entry.passages?.[passage] || {}, index, passage);
    }
    function settle(next) {
      index = next;
      if(config.pageUnlocks) progress.seenPageCount = Math.max(progress.seenPageCount || 0, index + 1);
      canvas.style.filter = '';
      if (inkState) setInkPage(); else stage.replaceChildren(pageSurface(index));
      locked = false;
      nav.style.visibility = '';
      controls();
      if (lecture) {
        const passages = config.entries[index].passages;
        hooks.onLecture(passages, beat => {
          passage = beat;
          if (drawing && beat !== passages.length - 1) setDrawing(false);
          else updateInkHint();
        });
      } else notify();
    }
    function turn(direction) {
      const next = index + direction;
      if (locked || stopped || (lecture && quillHeld) || !pages[next]) return;
      setDrawing(false);
      locked = true;
      passage = 0;
      returnedQuill = false;
      controls();
      hooks.onBusy?.(true);
      const old = pageSurface(index), incoming = pageSurface(next);
      stage.replaceChildren(canvas);
      animate(lecture ? 1600 : 680, t => {
        ctx.clearRect(0,0,W,H);
        half(old, direction > 0 ? 0 : 1);
        half(incoming, direction > 0 ? 1 : 0);
        canvas.style.filter = 'blur(' + (.65*Math.sin(Math.PI*t)) + 'px)';
        leaf(t,direction,old,incoming);
      }, () => { hooks.onBusy?.(false); settle(next); });
    }
    function nextReading() {
      if (!config.entries) return false;
      if (locked || stopped) return true;
      const passages = config.entries[index]?.passages || [];
      if (lecture) {
        if (passage < passages.length - 1) hooks.nextLecture?.();
        else if (index === pages.length - 1 && !drawing && !quillHeld && !config.entries[index].drawingChoice) finishLecture();
      } else if (passage < passages.length - 1) { passage++; notify(); }
      else if (!config.entries[index]?.choices?.length || progress[index]) turn(1);
      return true;
    }
    function backReading() {
      if (!config.entries) return false;
      if (locked || stopped || (drawing && quillHeld)) return true;
      if (lecture) hooks.backLecture?.();
      else if (passage > 0) { passage--; notify(); } else turn(-1);
      return true;
    }
    function appendAnswers(host) {
      if (!config.entries || !shown || stopped || locked) return;
      const entry = config.entries[index];
      const add = (label, fn) => {
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'is-choice'; b.textContent = label;
        b.onclick = e => { e.stopPropagation(); if (!locked && !stopped) fn(); };
        host.appendChild(b);
      };
      if (lecture) {
        if (passage !== entry.passages.length - 1) return;
        const drawable = inkState && entry.passages.some(p => p.allowInk);
        if (drawable && inkSpent < INK_TO_TURN) {
          if (!drawing) {
            add(local(entry.drawingChoice, 'label') || (uk ? 'Розмалювати' : 'Разрисовать'), startDrawing);
            if (entry.drawingChoice && !quillHeld && index === pages.length - 1)
              add(local(entry.drawingChoice, 'skipLabel'), finishLecture);
          }
        } else if (!quillHeld && index < pages.length - 1) {
          add(uk ? 'Перегорнути сторінку' : 'Перевернуть страницу', () => turn(1));
        } else if (!quillHeld && drawable) {
          add(uk ? 'Закрити підручник' : 'Закрыть учебник', finishLecture);
        }
      } else if (passage < (entry?.passages?.length || 0) - 1) {
        add(uk ? 'Читати далі' : 'Читать дальше', nextReading);
      } else if (!progress[index] && entry?.choices?.length) {
        entry.choices.forEach(choice => add(local(choice, 'label'), () => {
          progress[index] = choice.id;
          surfaces.delete(index);
          stage.replaceChildren(pageSurface(index));
          notify();
        }));
      } else if (!config.pageUnlocks && index < pages.length - 1) {
        add(uk ? 'Перегорнути сторінку' : 'Перелистнуть страницу', () => turn(1));
      }
    }
    async function show() {
      if (shown || stopped) return;
      shown = true;
      const [pageLoad, textureLoad] = await loaded;
      if (pageLoad.status !== 'fulfilled' || stopped) return;
      if (!floral) {
        W = canvas.width = Math.min(1920, pages[openingIndex].naturalWidth);
        H = canvas.height = Math.round(W * pages[openingIndex].naturalHeight / pages[openingIndex].naturalWidth);
      }
      reader.hidden = false;
      nav.style.visibility = 'hidden';
      controls();
      if (lecture || reduced || !ctx || textureLoad.status !== 'fulfilled') {
        settle(openingIndex);
        if (lecture && !reduced) {
          // Let the full-resolution print appear under the pickup sprite in the same frame.
          cover.style.zIndex = '1';
          coverFade = cover.animate([{opacity:1},{opacity:0}],{duration:240,easing:'ease-in-out'});
        }
        cover.style.opacity = '0';
        return;
      }
      if (!lining) {
        cover.style.opacity = '0';
        for (const img of [halfOpen,pages[openingIndex]].filter(Boolean)) {
          stage.append(img);
          const fade = img.animate([{opacity:0},{opacity:1}],{duration:380});
          try { await fade.finished; } catch {}
          if (stopped) return;
          stage.replaceChildren(img);
        }
        settle(openingIndex);
        return;
      }
      stage.replaceChildren(canvas);
      // Match the picked-up cover's screen rectangle, then settle the binding at centre.
      const rect = cover.getBoundingClientRect(), screen = canvas.getBoundingClientRect();
      const scale = Math.min(screen.width/W,screen.height/H);
      const cx = screen.left+screen.width/2, cy = screen.top+screen.height/2;
      const startX = (rect.left+rect.width/2-cx)/scale + W/2;
      const startY = (rect.top+rect.height/2-cy)/scale + H/2;
      // The inventory icon can be square. Match the pixels painted by object-fit:contain
      // inside the lift, then rotate the board with a single scale for both axes.
      const coverStyle = getComputedStyle(cover);
      const matrix = new DOMMatrixReadOnly(coverStyle.transform);
      const tilt = Math.atan2(matrix.b, matrix.a);
      const fit = Math.min(parseFloat(coverStyle.width)/cover.naturalWidth,
        parseFloat(coverStyle.height)/cover.naturalHeight);
      const height = H - 52, width = height * cover.naturalWidth/cover.naturalHeight;
      const pickupScale = fit * cover.naturalHeight / (scale * height);
      cover.style.opacity = '0';
      animate(1410,t => {
        ctx.clearRect(0,0,W,H);
        ctx.save();
        ctx.translate(startX*(1-t)+737*t,startY*(1-t)+306*t);
        const boardScale = pickupScale*(1-t)+t;
        ctx.scale(boardScale, boardScale);
        ctx.translate(-737,-306);
        const board = Math.min(1,t/.78), paper = Math.max(0,(t-.24)/.76);
        if (board < .5) {
          const projected = Math.cos(board * Math.PI);
          const binding = W/2;
          // Start the page stack inside the oblique cover; its edges emerge as it opens.
          ctx.save();
          ctx.translate(737,306);
          ctx.scale(1 - .55 * projected,1 - .38 * projected);
          ctx.translate(-737,-306);
          half(pages[openingIndex],1);
          if (paper > 0) leaf(paper,1,pages[openingIndex],pages[openingIndex]);
          ctx.restore();
          ctx.translate(binding,306);
          ctx.scale(projected,1);
          ctx.translate(225,0);
          ctx.rotate(tilt * projected);
          ctx.drawImage(cover,-width/2,-height/2,width,height);
        } else {
          half(pages[openingIndex],1);
          leaf(board,1,lining,lining,true);
          leaf(paper,1,pages[openingIndex],pages[openingIndex]);
        }
        ctx.restore();
        canvas.style.filter = 'blur(' + (.48*Math.sin(Math.PI*t)) + 'px)';
      }, () => settle(openingIndex));
    }
    function dispose() {
      stopped = true;
      coverFade?.cancel?.();
      inkTools?.(); inkTools = null;
      cancelAnimationFrame(raf);
      reader.getAnimations({subtree:true}).forEach(a => a.cancel());
      reader.remove();
      cover.style.opacity = '';
      cover.style.zIndex = '';
    }
    const api = {show,dispose,appendAnswers,nextReading,backReading};
    if (lecture) {
      api.pickupBounds = () => {
        const hidden = reader.hidden, visibility = reader.style.visibility;
        reader.style.visibility = 'hidden';
        reader.hidden = false;
        const bounds = stage.getBoundingClientRect();
        reader.hidden = hidden;
        reader.style.visibility = visibility;
        return bounds;
      };
      api.placeOnDesk = token => {
        progress.deskPage = index;
        showDeskPage(token, config, progress);
      };
      api.returnSurface = () => reader.hidden || stopped ? null : pageSurface(index);
    }
    return api;
  }
  w.ZargotaStorySketchbook = {open,isLecture,showDeskPage,availablePageCount};
})(window);
