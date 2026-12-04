/* Local visual concept only. Loaded exclusively by preview-linin-paths.cjs. */
(() => {
  'use strict';
  const t = (ru, uk) => window.ZargotaI18n?.getLocale() === 'uk' ? uk : ru;
  const asset = key => 'images/ui/brush-v2/' + key + '.png';
  const bonuses = [
    [
      ['images/ui/stats/per.png','Восприятие','Сприйняття','Развитие характеристики. Точная прибавка ещё не открыта.','Розвиток характеристики. Точний приріст ще не відкрито.'],
      ['images/ui/mobile-skills/source-personal-v1.png','Личный навык','Особиста навичка','Возможность получить новую личную способность.','Можливість отримати нову особисту здібність.'],
      [asset('bonuses/charge'),'Заряд','Заряд','Возможность чаще применять способность.','Можливість частіше застосовувати здібність.']
    ],
    [
      [asset('bonuses/folio-slot'),'Место подготовки','Місце підготовки','Дополнительное место для подготовки фолианта. Это не новая книга.','Додаткове місце для підготовки фоліанта. Це не нова книга.'],
      [asset('bonuses/concentration'),'Концентрация','Концентрація','Возможное усиление способностей, требующих концентрации.','Можливе посилення здібностей, що потребують концентрації.'],
      ['images/ui/mobile-skills/source-traits-v2.png','Новая черта','Нова риса','Возможность обрести новую особенность героя.','Можливість набути нової особливості героя.']
    ],
    [
      ['images/ui/stats/cha.png','Харизма','Харизма','Развитие характеристики. Точная прибавка ещё не открыта.','Розвиток характеристики. Точний приріст ще не відкрито.'],
      ['images/ui/mobile-skills/source-mastery-v1.png','Мастерство','Майстерність','Возможность освоить новое мастерство.','Можливість опанувати нову майстерність.'],
      [asset('actions/reaction'),'Реакция','Реакція','Возможная способность, позволяющая действовать в ответ на событие.','Можлива здібність, що дозволяє діяти у відповідь на подію.']
    ]
  ];
  const el = (tag, cls, text) => {const n=document.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;};
  function mount(stage) {
    if(stage.dataset.bonusConcept)return;
    stage.dataset.bonusConcept='true';
    const dialog=stage.closest('dialog'),gallery=stage.querySelector('.zgml-path-gallery');
    const choices=[...gallery.querySelectorAll('.zgml-vision')];
    const photos=choices.map(b=>b.querySelector('img').getAttribute('src'));
    choices.forEach((button,i)=>{
      const marker=el('span','zgp-marker');marker.append(el('span','','?'));
      const label=el('span','zgp-veiled',t('Неизвестный путь','Невідомий шлях'));
      button.append(marker,label);
    });
    const focus=el('section','zgp-focus');focus.hidden=true;
    const painting=el('img','zgp-focus-art');painting.alt='';
    const back=el('button','zgp-back','‹ '+t('К видениям','До видінь'));back.type='button';
    const nav=el('nav','zgp-switch');nav.setAttribute('aria-label',t('Видения','Видіння'));
    const navButtons=choices.map((_,i)=>{const b=el('button','zgp-diamond');b.type='button';b.append(el('span','','?'));b.setAttribute('aria-label',t('Неизвестный путь ','Невідомий шлях ')+(i+1));b.onclick=()=>choices[i].click();nav.append(b);return b;});
    const gifts=el('section','zgp-gifts');
    const heading=el('h3','',t('Возможные приобретения','Можливі надбання'));
    const list=el('div','zgp-bonuses');
    const hint=el('p','zgp-hint');hint.setAttribute('aria-live','polite');
    const foot=el('small','zgp-uncertain',t('Будущее ещё не определено','Майбутнє ще не визначене'));
    gifts.append(heading,list,hint,foot);focus.append(painting,back,nav,gifts);stage.append(focus);
    let selected=-1;
    function render() {
      const next=choices.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      const opening=selected<0&&next>=0;
      selected=next;stage.classList.toggle('zgp-selected',next>=0);focus.hidden=next<0;gallery.inert=next>=0;
      if(next<0)return;
      painting.src=photos[next];
      navButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===next)));
      list.replaceChildren();hint.textContent=t('Коснитесь знака, чтобы узнать больше','Торкніться знака, щоб дізнатися більше');
      (bonuses[next%bonuses.length]).forEach(([src,ru,uk,descRu,descUk])=>{
        const b=el('button','zgp-bonus');b.type='button';b.setAttribute('aria-expanded','false');
        const img=el('img');img.src=src;img.alt='';
        b.append(img,el('span','',t(ru,uk)));
        b.onclick=()=>{
          const was=b.getAttribute('aria-expanded')==='true';
          for(const other of list.children)other.setAttribute('aria-expanded','false');
          b.setAttribute('aria-expanded',String(!was));
          hint.textContent=was?t('Коснитесь знака, чтобы узнать больше','Торкніться знака, щоб дізнатися більше'):t(descRu,descUk);
        };list.append(b);
      });
      if(opening)back.focus({preventScroll:true});
    }
    const collapse=()=>{const previous=selected;if(previous>=0){choices[previous].click();choices[previous].focus({preventScroll:true});}};
    back.onclick=collapse;
    gallery.addEventListener('click',event=>{if(event.target.closest('.zgml-vision'))render();});
    dialog.addEventListener('keydown',event=>{
      if(selected>=0&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();collapse();}
    },true);
  }
  const observer=new MutationObserver(()=>document.querySelectorAll('.zgml-path-stage[data-layout="crossroads"]').forEach(mount));
  observer.observe(document.body,{childList:true,subtree:true});
})();
