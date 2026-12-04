(function (w) {
  'use strict';
  // Pen strokes in a 24-unit writing line. The same paths reveal the ink and guide the nib.
  const strokes = {
    Д:[24,'M3 21 Q9 19 12 5 L21 4 Q18 12 17 21 M2 27 L3 21 Q13 20 22 21 L21 27'],
    Т:[23,'M2 7 Q4 2 12 4 Q18 6 23 3 M14 4 Q12 13 9 22'],
    к:[15,'M0 16 Q3 10 5 10 L3 22 M4 17 Q8 16 12 10 M7 16 Q11 24 15 18'],
    П:[23,'M2 22 Q5 14 5 5 Q13 2 22 4 M19 4 Q16 16 18 21 Q20 23 23 18'],
    р:[16,'M0 18 Q4 14 5 10 L2 29 Q4 18 8 13 Q15 6 14 15 Q13 22 6 21 Q11 25 16 18'],
    а:[15,'M0 18 Q5 9 11 11 Q13 14 8 20 Q1 25 2 19 Q4 12 11 11 L10 20 Q11 24 15 18'],
    в:[15,'M0 18 Q4 13 5 6 Q10 -1 10 6 Q10 11 4 15 Q13 7 13 14 Q13 19 6 19 Q9 25 15 18'],
    д:[16,'M0 18 Q4 10 11 12 Q13 14 7 20 Q1 24 2 18 Q4 12 11 12 L8 26 Q4 33 3 27 Q4 24 16 18'],
    Л:[21,'M0 22 Q5 25 9 15 L15 3 Q13 15 15 20 Q17 25 21 18'],
    о:[14,'M0 18 Q2 10 9 11 Q14 13 9 20 Q4 25 2 20 Q0 15 6 12 Q11 16 14 14'],
    ж:[21,'M0 12 Q7 12 7 17 L1 22 M7 17 L12 15 M13 10 L10 22 M12 16 Q17 15 19 10 M12 16 Q15 24 21 18'],
    ь:[14,'M0 18 Q3 14 5 10 L3 20 Q8 10 12 15 Q15 20 7 22 Q4 23 3 20'],
    Б:[22,'M21 4 Q14 3 6 5 L3 22 Q15 26 18 17 Q21 8 6 13'],
    е:[13,'M0 18 Q9 18 10 13 Q10 8 5 12 Q0 17 3 21 Q7 25 13 18'],
    х:[14,'M1 11 Q6 10 8 17 Q10 24 14 18 M13 11 L1 23'],
    н:[16,'M0 18 L5 11 L3 22 M4 17 L12 16 M14 10 L11 21 Q12 24 16 18'],
    я:[16,'M0 22 L8 17 Q2 18 4 14 Q6 10 13 11 L10 21 Q11 24 16 18']
  };
  function create(layer, art, config, run, context, home) {
    const uk=w.ZargotaI18n?.getLocale()==='uk', reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const key=config.dayKey, answers=run.quillAnswers || (run.quillAnswers={});
    const menu=document.createElement('div'), ns='http://www.w3.org/2000/svg';
    const ink=document.createElementNS(ns,'svg'), status=document.createElement('output');
    layer.classList.add('has-writing-quill');
    menu.className='zg-quill-questions';ink.classList.add('zg-quill-ink');ink.setAttribute('aria-hidden','true');
    status.className='zg-quill-status';status.setAttribute('aria-live','polite');layer.append(ink,menu,status);
    let raf=0, flight=null, shown=false, disposed=false;
    function word(q) {
      if(q.truth && config.questions.find(item=>item.id===q.id)?.answerAsYes)return uk?'Так':'Да';
      return q.truth?'Правда':uk?'Брехня':'Ложь';
    }
    function placeInk() {
      const world=layer.parentElement?.querySelector('[data-play-world]');
      const desk=world?.getBoundingClientRect(), viewport=layer.getBoundingClientRect();
      if(!desk?.width || !viewport.width)return;
      const book=Array.from(world.querySelectorAll('[data-token-id]')).find(el=>el.dataset.tokenId===config.writingBesideTokenId);
      const gap=desk.width*.014;
      const left=Math.max(desk.left+desk.width*.81,(book?.getBoundingClientRect().right??desk.left)+gap,viewport.left+gap);
      const right=Math.min(desk.right-desk.width*.02,viewport.right-gap);
      Object.assign(ink.style,{left:(left-viewport.left)+'px',top:(desk.top+desk.height*.44-viewport.top)+'px',
        width:Math.max(0,right-left)+'px',height:(desk.height*.085)+'px'});
    }
    const resizeObserver=new ResizeObserver(placeInk);
    resizeObserver.observe(layer);
    placeInk();
    function drawWord(value) {
      placeInk();
      let x=3;
      const glyphs=Array.from(value,ch=>{
        const [width,d]=strokes[ch],path=document.createElementNS(ns,'path');
        path.setAttribute('d',d);path.setAttribute('transform','translate('+x+' 0)');ink.append(path);x+=width;
        const length=path.getTotalLength();path.style.strokeDasharray=String(length);path.style.strokeDashoffset=String(length);
        return {path,length};
      });
      ink.setAttribute('viewBox','0 0 '+(x+3)+' 33');return glyphs;
    }
    function frame(box){return {width:box.width+'px',height:box.height+'px',transform:'translate('+box.x+'px,'+box.y+'px)'};}
    function glide(box,ms,done) {
      const style=getComputedStyle(art),from={width:style.width,height:style.height,transform:style.transform};
      const to=frame(box);Object.assign(art.style,to);
      if(reduced){done?.();return;}
      flight=art.animate([from,to],{duration:ms,easing:'ease-in-out'});flight.onfinish=()=>{flight=null;if(!disposed)done?.();};
    }
    function nibPosition(path,distance){
      const pos=path.getPointAtLength(distance).matrixTransform(path.getScreenCTM()),box=home();
      return {x:pos.x-box.width*.99,y:pos.y-box.height*.99,width:box.width,height:box.height};
    }
    const rasp=w.ZargotaBookInk?.createScratch(context);
    function finish(q){status.classList.add('is-ink-caption');status.textContent=word(q);glide(home(),600);}
    function ask(q){
      if(disposed||answers[key])return;
      answers[key]={id:q.id,truth:q.truth};menu.replaceChildren();
      const glyphs=drawWord(word(q));
      if(reduced){for(const g of glyphs)g.path.style.strokeDashoffset='0';finish(q);return;}
      const ctx=context();ctx?.resume().catch(()=>{});
      glide(nibPosition(glyphs[0].path,0),450,()=>{
        let start,previous=-1;
        function tick(now){
          start??=now;
          const elapsed=(now-start)/290,index=Math.min(Math.floor(elapsed),glyphs.length-1),g=glyphs[index];
          for(let i=previous;i<index;i++)if(i>=0)glyphs[i].path.style.strokeDashoffset='0';
          rasp?.move(Math.min(2,g.length/29));
          previous=index;const p=Math.min(1,elapsed-index);
          g.path.style.strokeDashoffset=String(g.length*(1-p));
          Object.assign(art.style,frame(nibPosition(g.path,p*g.length)));
          if(elapsed>=glyphs.length){rasp?.release();finish(q);return;}raf=requestAnimationFrame(tick);
        }raf=requestAnimationFrame(tick);
      });
    }
    function show(){
      if(shown||disposed)return;shown=true;
      if(answers[key]){const value=word(answers[key]);for(const g of drawWord(value))g.path.style.strokeDashoffset='0';status.textContent=(uk?'Сьогодні перо вже відповіло. ':'Сегодня перо уже ответило. ')+value;glide(home(),480);return;}
      for(const q of config.questions){const b=document.createElement('button');b.type='button';b.textContent=uk?q.labelUk:q.label;b.onclick=e=>{e.stopPropagation();ask(q);};menu.append(b);}
    }
    function dispose(){if(disposed)return;disposed=true;resizeObserver.disconnect();cancelAnimationFrame(raf);if(flight){const s=getComputedStyle(art),from={transform:s.transform,width:s.width,height:s.height};flight.cancel();Object.assign(art.style,from);}rasp?.dispose();menu.remove();status.remove();ink.remove();}
    return {show,dispose};
  }
  w.ZargotaStoryQuill={create};
})(window);
