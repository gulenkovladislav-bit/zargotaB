(function(w){
"use strict";
const LINES=[
  {
    "id": "V3-01",
    "shot": "S01",
    "art": null,
    "block": 0,
    "speaker": "knight",
    "text": "Держитесь вместе. Идите.",
    "textUk": "Тримайтеся разом. Ідіть."
  },
  {
    "id": "V3-02",
    "shot": "S11",
    "art": "10",
    "block": 0,
    "speaker": "wizard",
    "text": "…",
    "textUk": "…"
  },
  {
    "id": "V3-03",
    "shot": "S13",
    "art": "04",
    "block": 1,
    "speaker": "wizard",
    "text": "Посмотри, что от тебя осталось. Ты едва стоишь. А всё равно отправил их дальше. Будто там будет лучше.",
    "textUk": "Подивися, що від тебе лишилося. Ти ледве стоїш. А все одно відправив їх далі. Наче там буде краще."
  },
  {
    "id": "V3-04",
    "shot": "S13",
    "art": "04",
    "block": 1,
    "speaker": "knight",
    "text": "Здесь они бы погибли.",
    "textUk": "Тут вони б загинули."
  },
  {
    "id": "V3-05",
    "shot": "S14",
    "art": "10",
    "block": 2,
    "speaker": "wizard",
    "text": "А там не погибнут? В другой деревне, на другой дороге… Ты просто не увидишь.",
    "textUk": "А там не загинуть? В іншому селі, на іншій дорозі… Ти просто не побачиш."
  },
  {
    "id": "V3-06",
    "shot": "S14",
    "art": "10",
    "block": 2,
    "speaker": "wizard",
    "text": "Им опять будет страшно. Опять будет нечего есть. Кто-нибудь уйдёт за помощью и не вернётся. А остальные будут ждать.",
    "textUk": "Їм знову буде страшно. Знову не буде чого їсти. Хтось піде по допомогу й не повернеться. А решта чекатимуть."
  },
  {
    "id": "V3-07",
    "shot": "S14",
    "art": "10",
    "block": 2,
    "speaker": "wizard",
    "text": "И ты хочешь, чтобы они всё равно надеялись. Чтобы снова поверили, что теперь всё будет хорошо.",
    "textUk": "І ти хочеш, щоб вони все одно сподівалися. Щоб знову повірили, що тепер усе буде добре."
  },
  {
    "id": "V3-08",
    "shot": "S14",
    "art": "10",
    "block": 2,
    "speaker": "wizard",
    "text": "Чтобы, когда это повторится, им было ещё больнее.",
    "textUk": "Щоб, коли це повториться, їм було ще болючіше."
  },
  {
    "id": "V3-09",
    "shot": "S15",
    "art": "06",
    "block": 3,
    "speaker": "knight",
    "text": "Ни я, ни ты не знаем, что будет завтра. Но ты уже решил, что ничего хорошего там быть не может.",
    "textUk": "Ні я, ні ти не знаємо, що буде завтра. Але ти вже вирішив, що нічого доброго там бути не може."
  },
  {
    "id": "V3-10",
    "shot": "S15",
    "art": "06",
    "block": 3,
    "speaker": "knight",
    "text": "Я не могу сделать так, чтобы они больше никогда не чувствовали боли. Не знали отчаяния, не тосковали по тем, кого потеряли.",
    "textUk": "Я не можу зробити так, щоб вони більше ніколи не відчували болю. Не знали відчаю, не тужили за тими, кого втратили."
  },
  {
    "id": "V3-11",
    "shot": "S15",
    "art": "06",
    "block": 3,
    "speaker": "knight",
    "text": "Но я не перестану бороться за то, чтобы у них был завтрашний день.",
    "textUk": "Але я не перестану боротися за те, щоб у них був завтрашній день."
  },
  {
    "id": "V3-12",
    "shot": "S15",
    "art": "06",
    "block": 3,
    "speaker": "knight",
    "text": "Ты смотришь на них и видишь всё, что они ещё потеряют. А я не знаю, что они ещё успеют найти.",
    "textUk": "Ти дивишся на них і бачиш усе, що вони ще втратять. А я не знаю, що вони ще встигнуть знайти."
  },
  {
    "id": "V3-13",
    "shot": "S16",
    "art": "07",
    "block": 4,
    "speaker": "knight",
    "text": "Может быть, впереди у них всего один хороший год. Месяц. День, когда можно проснуться и ничего не бояться. Когда все, кого ждёшь, вернутся домой.",
    "textUk": "Може, попереду в них лише один добрий рік. Місяць. День, коли можна прокинутися й нічого не боятися. Коли всі, на кого чекаєш, повернуться додому."
  },
  {
    "id": "V3-14",
    "shot": "S16",
    "art": "07",
    "block": 4,
    "speaker": "knight",
    "text": "Один такой день может значить больше, чем сотня лет, в которых ты только и делал, что боялся потерять.",
    "textUk": "Один такий день може важити більше, ніж сотня років, у які ти тільки й робив, що боявся втратити."
  },
  {
    "id": "V3-15",
    "shot": "S16",
    "art": "07",
    "block": 4,
    "speaker": "knight",
    "text": "Они заслуживают его. Даже если мы с тобой не знаем, наступит ли он.",
    "textUk": "Вони заслуговують на нього. Навіть якщо ми з тобою не знаємо, чи настане він."
  },
  {
    "id": "V3-16",
    "shot": "S17",
    "art": "11",
    "block": 5,
    "speaker": "wizard",
    "text": "Один день.",
    "textUk": "Один день."
  },
  {
    "id": "V3-17",
    "shot": "S17",
    "art": "11",
    "block": 5,
    "speaker": "wizard",
    "text": "А потом? Они успеют привыкнуть. Решат, что теперь можно не бояться. И всё начнётся снова.",
    "textUk": "А потім? Вони встигнуть звикнути. Вирішать, що тепер можна не боятися. І все почнеться знову."
  },
  {
    "id": "V3-18",
    "shot": "S17",
    "art": "11",
    "block": 5,
    "speaker": "wizard",
    "text": "Этот твой день никуда не денется. Они будут вспоминать его. Сравнивать с тем, что осталось. И им станет ещё хуже.",
    "textUk": "Цей твій день нікуди не дінеться. Вони згадуватимуть його. Порівнюватимуть із тим, що залишилося. І їм стане ще гірше."
  },
  {
    "id": "V3-19",
    "shot": "S18",
    "art": "04",
    "block": 6,
    "speaker": "knight",
    "text": "Боль, которую они пережили, уже случилась. Их смерть ничего в ней не исправит. Просто на этом всё закончится.",
    "textUk": "Біль, якого вони зазнали, вже був. Їхня смерть нічого в ньому не виправить. Просто на цьому все скінчиться."
  },
  {
    "id": "V3-20",
    "shot": "S19",
    "art": "11",
    "block": 6,
    "speaker": "wizard",
    "text": "Зато больше не будет новой.",
    "textUk": "Зате більше не буде нового."
  },
  {
    "id": "V3-21",
    "shot": "S19",
    "art": "11",
    "block": 6,
    "speaker": "wizard",
    "text": "Никого больше не придётся ждать. Некого будет хоронить. Нечего терять. Всё, чего они боялись, наконец закончится.",
    "textUk": "Нікого більше не доведеться чекати. Не буде кого ховати. Не буде чого втрачати. Усе, чого вони боялися, нарешті скінчиться."
  },
  {
    "id": "V3-22",
    "shot": "S20",
    "art": "06",
    "block": 7,
    "speaker": "knight",
    "text": "Да. Больше не будет.",
    "textUk": "Так. Більше не буде."
  },
  {
    "id": "V3-23",
    "shot": "S20",
    "art": "06",
    "block": 7,
    "speaker": "knight",
    "text": "Но и того дня, когда им могло стать хорошо, тоже не будет. Ты отнимешь его вместе со всем остальным.",
    "textUk": "Але й того дня, коли їм могло стати добре, теж не буде. Ти відбереш його разом з усім іншим."
  },
  {
    "id": "V3-24",
    "shot": "S20",
    "art": "06",
    "block": 7,
    "speaker": "knight",
    "text": "У них одна жизнь. Ты говоришь, что она принесёт им только боль. Может быть, ты прав насчёт завтрашнего дня. Может быть, и послезавтра им будет тяжело.",
    "textUk": "У них одне життя. Ти кажеш, що воно принесе їм тільки біль. Може, ти маєш рацію щодо завтрашнього дня. Може, і післязавтра їм буде тяжко."
  },
  {
    "id": "V3-25",
    "shot": "S21",
    "art": "07",
    "block": 8,
    "speaker": "knight",
    "text": "Но я не знаю, что ждёт их дальше. И пока не знаю — буду бороться.",
    "textUk": "Але я не знаю, що чекає на них далі. І поки не знаю — боротимуся."
  },
  {
    "id": "V3-26",
    "shot": "S21",
    "art": "07",
    "block": 8,
    "speaker": "knight",
    "text": "За тот день, когда кому-нибудь из них захочется жить. Когда он проснётся и впервые за долгое время будет ждать вечера без страха.",
    "textUk": "За той день, коли комусь із них захочеться жити. Коли він прокинеться й уперше за довгий час чекатиме вечора без страху."
  },
  {
    "id": "V3-27",
    "shot": "S21",
    "art": "07",
    "block": 8,
    "speaker": "knight",
    "text": "Потому что вечером придёт кто-то, кого он любит.",
    "textUk": "Бо ввечері прийде хтось, кого він любить."
  },
  {
    "id": "V3-28",
    "shot": "S21",
    "art": "07",
    "block": 8,
    "speaker": "knight",
    "text": "Пусть я ошибаюсь. Пусть этого дня придётся ждать дольше, чем я могу представить. Я всё равно хочу, чтобы у них была возможность до него дожить.",
    "textUk": "Нехай я помиляюся. Нехай на цей день доведеться чекати довше, ніж я можу уявити. Я все одно хочу, щоб у них була можливість до нього дожити."
  },
  {
    "id": "FINAL-HOPE",
    "shot": "S22",
    "art": null,
    "block": 9,
    "speaker": "knight",
    "text": "У меня всё ещё есть надежда.",
    "textUk": "У мене все ще є надія."
  },
  {
    "id": "FINAL-LIGHT",
    "shot": "S23",
    "art": null,
    "block": 9,
    "speaker": "wizard",
    "text": "Помню этот свет. Потом тебя уже не было рядом.",
    "textUk": "Пам’ятаю це світло. Потім тебе вже не було поруч."
  },
  {
    "id": "FINAL-QUOTE",
    "shot": "S24",
    "art": null,
    "block": 9,
    "speaker": "knight",
    "text": "«Куда бы ты ни шёл, знай, что остаётся за твоей спиной». Теперь я понимаю.",
    "textUk": "«Куди б ти не йшов, знай, що залишається за твоєю спиною». Тепер я розумію."
  }
];
const LOSS_PAGES=[{"id": "D02", "shot": "S11", "speaker": "wizard", "text": "…", "textUk": "…", "art": "10", "block": 0}, {"id": "D03", "shot": "S13", "speaker": "wizard", "text": "Посмотри на себя. Ты едва стоишь.", "textUk": "Подивися на себе. Ти ледве стоїш.", "art": "04", "block": 0}, {"id": "D04", "shot": "S13", "speaker": "knight", "text": "Я не смог их спасти.", "textUk": "Я не зміг їх урятувати.", "art": "04", "block": 0}, {"id": "D05", "shot": "S13", "speaker": "wizard", "text": "А ты? Ты-то куда пойдёшь?", "textUk": "А ти? Ти куди підеш?", "art": "04", "block": 0}, {"id": "D06", "shot": "S13", "speaker": "knight", "text": "Пока побуду здесь.", "textUk": "Поки побуду тут.", "art": "04", "block": 0}, {"id": "D07", "shot": "S14", "speaker": "wizard", "text": "Пока… А потом опять кто-нибудь не вернётся.", "textUk": "Поки… А потім знову хтось не повернеться.", "art": "10", "block": 0}, {"id": "D08", "shot": "S14", "speaker": "wizard", "text": "И те, кто его любит, будут ждать.", "textUk": "І ті, хто його любить, чекатимуть.", "art": "10", "block": 0}, {"id": "D09", "shot": "S14", "speaker": "knight", "text": "Я знаю.", "textUk": "Я знаю.", "art": "10", "block": 0}, {"id": "D10", "shot": "S14", "speaker": "wizard", "text": "Тогда зачем вообще надеяться?", "textUk": "Тоді навіщо взагалі сподіватися?", "art": "10", "block": 0}, {"id": "D11", "shot": "S14", "speaker": "wizard", "text": "Чтобы потом было ещё больнее?", "textUk": "Щоб потім було ще болючіше?", "art": "10", "block": 0}, {"id": "D12", "shot": "S15", "speaker": "wizard", "text": "А те, кто потеряет тебя? Что им тогда делать?", "textUk": "А ті, хто втратить тебе? Що їм тоді робити?", "art": "11", "block": 0}, {"id": "D13", "shot": "S16", "speaker": "knight", "text": "Я не знаю, как сделать, чтобы больше никому не было больно.", "textUk": "Я не знаю, як зробити, щоб більше нікому не було боляче.", "art": "06", "block": 0}, {"id": "D14", "shot": "S16", "speaker": "knight", "text": "Но я хочу, чтобы те, кто остался, жили дальше. И чтобы рядом с ними кто-нибудь был.", "textUk": "Але я хочу, щоб ті, хто залишився, жили далі. І щоб поруч із ними хтось був.", "art": "06", "block": 0}, {"id": "D15", "shot": "S16", "speaker": "wizard", "text": "Как будто тебя не было?", "textUk": "Наче тебе й не було?", "art": "06", "block": 0}, {"id": "D16", "shot": "S16", "speaker": "knight", "text": "Нет. Чтобы помнили, как мы были вместе. Не только как расстались.", "textUk": "Ні. Щоб пам’ятали, як ми були разом. Не лише як розсталися.", "art": "06", "block": 0}, {"id": "D17", "shot": "S17", "speaker": "wizard", "text": "Я бы не отпустил. Никого. Никогда.", "textUk": "Я б не відпустив. Нікого. Ніколи.", "art": "04", "block": 0}, {"id": "FINAL-HOPE", "shot": "S22", "art": null, "block": 9, "speaker": "knight", "text": "У меня всё ещё есть надежда.", "textUk": "У мене все ще є надія."}, {"id": "FINAL-LIGHT", "shot": "S23", "art": null, "block": 9, "speaker": "wizard", "text": "Помню этот свет. Потом тебя уже не было рядом.", "textUk": "Пам’ятаю це світло. Потім тебе вже не було поруч."}, {"id": "FINAL-QUOTE", "shot": "S24", "art": null, "block": 9, "speaker": "knight", "text": "«Куда бы ты ни шёл, знай, что остаётся за твоей спиной». Теперь я понимаю.", "textUk": "«Куди б ти не йшов, знай, що залишається за твоєю спиною». Тепер я розумію."}];
const BASE='assets/stories/esteros/toy-finale-film-v1/';
// Draft edit: five-second lead-in to the previously approved source 4:45 accent.
const IMPACT=5, LOOP_VOLUME=.24;
const RELEASE_MUSIC='assets/stories/audio/esteros/toy-meadow-v1/vengeance-instrumental.mp3', RELEASE_OFFSET=280;
// Pose changes share a locked camera: only the authored head changes between plates.
const CAMERAS=Object.freeze({
 impact:{from:'translate(-1.5%,1%) scale(1.03)',to:'translate(1.5%,-1%) scale(1.17)',focus:'57% 42%',kind:'impact-push'},
 S04:{from:'scale(1.02)',to:'scale(1.005)',focus:'54% 49%',kind:'pull-back'},
 S05:{from:'translateX(-.35%) scale(1.025)',to:'translateX(.35%) scale(1.025)',kind:'track-right'},
 S06:{from:'none',to:'none',kind:'locked-pose'},
 S07:{from:'none',to:'none',kind:'locked-pose'},
 S08:{from:'translateX(-.4%) scale(1.03)',to:'translateX(.4%) scale(1.03)',kind:'track-gap'},
 S09:{from:'none',to:'none',kind:'locked-pose'},
 S10:{from:'none',to:'none',kind:'locked-pose'},
 'S10-approach':{from:'scale(1)',to:'scale(1.018)',focus:'51% 52%',kind:'push-distant-wizard'},
 S11:{from:'scale(1)',to:'scale(1.018)',focus:'51% 52%',kind:'push-wizard'},
 S13:{from:'translate(-.25%,.15%) scale(1.025)',to:'translate(.25%,-.15%) scale(1.025)',kind:'diagonal-rise'},
 S14:{from:'translateY(.3%) scale(1.025)',to:'translateY(-.2%) scale(1.025)',focus:'50% 36%',kind:'rise-crown'},
 S15:{from:'none',to:'none',kind:'locked-face'},
 S16:{from:'none',to:'none',kind:'locked-answer'},
 S17:{from:'scale(1)',to:'scale(1.012)',focus:'59% 42%',kind:'last-push'}
});
// Registered pose plates: expose the new pose from beneath the original plate.
const POSE_REVEALS={S07:{from:'05',to:'03',ms:1250},S10:{from:'06',to:'07',ms:1450},S16:{from:'06',to:'07',ms:1450},S21:{from:'06',to:'07',ms:1450}};
function create({panel,board,project={},lang,sound=true,saved=true,review=false,testControls=false,skipIntro=false,role='wizard'}){
 const t=(ru,uk)=>lang==='uk'?uk:ru, pending=new Set(), abort=new AbortController();
 let musicDetached=false,skipDialogue=skipIntro,skipButton=null;
 let stopped=false,muted=!sound,ctx=null,gain=null,loopSource=null,releaseSource=null,loopAt=0,releaseAt=null,loopBuffer,releaseBuffer,current=null,closeDialogue=null;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
 const originalTransform=board?.style.transform||'',originalOrigin=board?.style.transformOrigin||'';
 const root=el('div','zg-final-film'),caption=el('div','zg-final-film-caption');
 caption.hidden=true;caption.setAttribute('aria-live','polite');panel.append(root,caption);panel.classList.add('has-finale-film');
 function sleep(ms,paint){if(stopped||skipDialogue){paint?.(1);return Promise.resolve();}return new Promise(resolve=>{
  let id,last=null,elapsed=0,done=false;
  const finish=()=>{if(done)return;done=true;cancelAnimationFrame(id);pending.delete(finish);resolve();};pending.add(finish);
  function tick(now){if(stopped){finish();return;}if(skipDialogue){paint?.(1);finish();return;}if(last!==null&&!document.hidden)elapsed+=Math.min(60,now-last);last=now;paint?.(Math.min(1,elapsed/ms));if(elapsed>=ms)finish();else id=requestAnimationFrame(tick);}id=requestAnimationFrame(tick);
 });}
 function visibility(){panel.classList.toggle('film-hidden',document.hidden);if(ctx){if(document.hidden)ctx.suspend().catch(()=>{});else ctx.resume().catch(()=>{});}}
 document.addEventListener('visibilitychange',visibility);
 function setMuted(value){muted=!!value;if(gain&&ctx){gain.gain.cancelScheduledValues(ctx.currentTime);gain.gain.setTargetAtTime(muted?0:LOOP_VOLUME,ctx.currentTime,.06);}}
 // A classic script can load bundled bytes from file://; fetch cannot.
 async function localAudio(){
  if(w.ZargotaToyFinaleAudioLocal)return w.ZargotaToyFinaleAudioLocal;
  return new Promise((resolve,reject)=>{
   const script=document.createElement('script');let timer;
   const finish=error=>{clearTimeout(timer);pending.delete(cancel);script.remove();error?reject(error):resolve(w.ZargotaToyFinaleAudioLocal);};
   const cancel=()=>finish(new Error('cancelled'));pending.add(cancel);
   script.onload=()=>finish(w.ZargotaToyFinaleAudioLocal?null:new Error('Audio package is empty'));
   script.onerror=()=>finish(new Error('Audio package could not load'));
   timer=setTimeout(()=>finish(new Error('Audio package timed out')),20000);
   script.src=BASE+'audio-local.js?v=2026-11-20-1';document.head.append(script);
  });
 }
 async function start(){
  const gate=el('div','zg-final-film-gate'),label=el('p',''),button=el('button','');gate.append(label,button);panel.append(gate);
  const waitForClick=()=>new Promise(resolve=>{const done=()=>{pending.delete(done);resolve();};pending.add(done);button.onclick=done;});
  try{while(!stopped){
   label.textContent='';label.hidden=true;button.hidden=true;button.disabled=true;
   try{
    const C=w.AudioContext||w.webkitAudioContext;if(C){ctx=new C();gain=ctx.createGain();gain.gain.value=muted?0:LOOP_VOLUME;gain.connect(ctx.destination);await ctx.resume();}
    const packed=ctx&&w.location?.protocol==='file:'?await localAudio():null;if(stopped)return false;
    const decode=async name=>{
     let bytes;
     if(packed){const binary=atob(packed[name===RELEASE_MUSIC?'release':'loop']);bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)).buffer;}
     else{const r=await fetch(name===RELEASE_MUSIC?name:BASE+name,{signal:abort.signal});if(!r.ok)throw new Error(name);bytes=await r.arrayBuffer();}
     return ctx.decodeAudioData(bytes);
    };
    const images=[...Array.from({length:11},(_,i)=>String(i+1).padStart(2,'0')),'impact-v2'].map(name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=()=>reject(new Error('Image '+name));im.src=BASE+name+'.png';}));
    await Promise.all([...images,ctx?decode('loop.wav').then(b=>loopBuffer=b):null,ctx?decode(RELEASE_MUSIC).then(b=>releaseBuffer=b):null]);if(stopped)return false;
   }catch(error){
    if(stopped)return false;console.warn('[toy-finale] Media preparation failed',error);
    await ctx?.close().catch(()=>{});ctx=null;gain=null;
    label.hidden=false;label.textContent=t('Не удалось загрузить финал. Можно повторить, сохранив пройденную игру.','Не вдалося завантажити фінал. Можна повторити, зберігши пройдену гру.');
    button.textContent=t('Повторить загрузку','Повторити завантаження');button.hidden=false;button.disabled=false;await waitForClick();continue;
   }
   // Selecting the ability already confirms the finale; media readiness is the only gate.
   if(stopped)return false;
   if(ctx){loopSource=ctx.createBufferSource();loopSource.buffer=loopBuffer;loopSource.loop=true;loopSource.connect(gain);loopAt=ctx.currentTime+.02;loopSource.start(loopAt);}
   panel.dataset.filmShot='residents';return true;
  }return false;}finally{gate.remove();}
 }
 function pulseHope(page){
  if(page.id!=='FINAL-HOPE')return;
  panel.classList.remove('is-last-hope-speaking');
  void panel.offsetWidth;panel.classList.add('is-last-hope-speaking');
 }
 function pagesFor(shot){return (saved?LINES:LOSS_PAGES).filter(x=>x.shot===shot);}
 async function lines(shot){
  const pages=pagesFor(shot);
  for(const page of pages){if(stopped||skipDialogue)return;
   panel.dataset.finaleSpeaker=page.speaker;pulseHope(page);
   const value=lang==='uk'?page.textUk:page.text;
   if(w.ZargotaCardEvents?.dialogue){
    panel.classList.add('is-auto-dialogue');
    closeDialogue=w.ZargotaCardEvents.dialogue(project,{id:'finale-film-'+(page.id||shot),kind:'dialogue',speaker:'esteros-toy-'+page.speaker,speakerName:page.speaker==='knight'?'Рыцарь':'Волшебник',speakerNameUk:page.speaker==='knight'?'Лицар':'Чарівник',showPortrait:false,text:page.text,textUk:page.textUk,textAnimation:'typewriter',textSpeed:36,slides:[],links:[]},panel,{lang,automatic:true},()=>{});
    await sleep(Math.max(180,value.length/36*1000)+Math.max(1800,value.split(/\s+/).length*320));
    panel.classList.add('is-finale-line-leaving');await sleep(220);closeDialogue?.();closeDialogue=null;
    panel.classList.remove('is-finale-line-leaving','is-auto-dialogue');continue;
   }
   caption.replaceChildren();const who=el('strong','',page.speaker==='knight'?t('Рыцарь','Лицар'):t('Волшебник','Чарівник')),text=el('p','');caption.append(who,text);caption.hidden=false;caption.dataset.speaker=page.speaker;
   await sleep(Math.max(180,value.length/36*1000),p=>text.textContent=value.slice(0,Math.ceil(value.length*p)));
   await sleep(Math.max(1800,value.split(/\s+/).length*320));caption.classList.add('leaving');await sleep(220);caption.hidden=true;caption.classList.remove('leaving');
  }
 }
 async function show(id,seconds=4,shot='',transition=600,hold=true){
  if(stopped)return;panel.dataset.filmShot=shot||id;
  const camera=CAMERAS[shot]||{from:'none',to:'none',kind:'locked'};
  const layer=el('div','zg-final-film-layer');layer.dataset.camera=camera.kind;layer.dataset.art=id;
  const pages=pagesFor(shot);
  const reading=pages.reduce((sum,p)=>{const v=lang==='uk'?p.textUk:p.text;return sum+Math.max(.18,v.length/36)+Math.max(1.8,v.split(/\s+/).length*.32)+.22;},0);
  layer.style.setProperty('--film-duration',(shot==='impact'?3.2:Math.max(18,(seconds+reading)*1.8))+'s');
  layer.style.setProperty('--film-from',camera.from);layer.style.setProperty('--film-to',camera.to);layer.style.setProperty('--film-focus',camera.focus||'50% 50%');
  const img=el('img','');img.src=BASE+id+'.png';img.alt=t('Кадр финала ','Кадр фіналу ')+id;layer.append(img);if(shot==='impact'){for(let i=0;i<28;i++){const mote=el('i','zg-film-impact-mote');mote.style.setProperty('--x',(6+(i*37)%88)+'%');mote.style.setProperty('--y',(12+(i*23)%76)+'%');mote.style.setProperty('--delay',(-i*.17)+'s');mote.style.setProperty('--size',(2+i%5)+'px');mote.style.setProperty('--drift',(-35+i%7*13)+'px');layer.append(mote);}}root.append(layer);const old=current;current=layer;
  const reveal=POSE_REVEALS[shot];
  if(old&&reveal?.from===old.dataset.art&&reveal.to===id){
   transition=reveal.ms;old.classList.add('camera-frozen');
   // Fully opaque lower plate prevents a dip in brightness or a glimpse of the board.
   // Both registered images remain still for the entire pose change.
   layer.dataset.transition='pose-reveal';layer.style.zIndex='0';layer.style.opacity='1';old.style.zIndex='1';
   await sleep(transition,p=>old.style.opacity=String(1-p*p*(3-2*p)));
  }else{
   layer.dataset.transition='dissolve';layer.classList.add('moving');
   await sleep(transition,p=>layer.style.opacity=String(p*p*(3-2*p)));
  }
  old?.remove();if(stopped)return;layer.classList.add('moving');
  if(!hold)return;
  if(!(review&&shot==='S11'))await lines(shot);if(stopped)return;
  // Minimum hold applies only to wordless shots; dialogue gets its own full reading time.
  if(!LINES.some(x=>x.shot===shot))await sleep(Math.max(600,seconds*1000-transition));else await sleep(350);
 }
 async function field(){caption.hidden=true;const old=current;current=null;if(old){await sleep(550,p=>old.style.opacity=String(1-p));old.remove();}panel.dataset.filmShot='tokens';}
 async function beforeWizard(){
  for(const [id,sec,shot] of [['01',4,'S04'],['02',5,'S05'],['05',4,'S06'],['03',3,'S07'],['08',4,'S08'],['06',3,'S09'],['07',3,'S10'],['09',4,'S10-approach']]){if(stopped)return;await show(id,sec,shot,650);}await field();if(board&&!w.matchMedia?.('(prefers-reduced-motion: reduce)').matches){board.style.transformOrigin='74% 52%';board.style.transform='scale(1.035)';}
 }
 async function reviewDialogue(){
  const key='zg-toy-finale-dialogue-v3',base=(saved?LINES:LOSS_PAGES).filter(p=>p.shot!=='S01');
  let edits={};try{edits=JSON.parse(w.localStorage.getItem(key)||'{}');if(!edits||Array.isArray(edits))edits={};}catch(_){}
  const nodes=base.map(p=>({id:'finale-review-'+p.id,kind:'dialogue',speaker:'esteros-toy-'+p.speaker,speakerName:p.speaker==='knight'?'Рыцарь':'Волшебник',speakerNameUk:p.speaker==='knight'?'Лицар':'Чарівник',showPortrait:false,text:p.text,textUk:p.textUk,...Object.fromEntries(Object.entries(edits[p.id]||{}).filter(([k,v])=>['text','textUk'].includes(k)&&typeof v==='string')),textAnimation:'typewriter',textSpeed:36,slides:[],links:[]}));
  const draft={...project,nodes},bar=el('div','zg-final-review-controls'),prev=el('button','',t('← Назад','← Назад')),next=el('button','',t('Далее →','Далі →')),count=el('span',''),status=el('span','zg-final-review-status',t('Нажми на текст, чтобы изменить. Сохранение — при выходе из поля.','Натисни на текст, щоб змінити. Збереження — після виходу з поля.')),exportButton=el('button','',t('Скачать текст','Завантажити текст'));
  bar.append(prev,count,next,exportButton,status);panel.append(bar);panel.classList.add('is-finale-review');
  let at=0,editingEnabled=true;
  const toggle=el('button','',t('Правка: вкл.','Правка: увімк.'));bar.append(toggle);
  exportButton.onclick=()=>{
   document.activeElement?.blur?.();
   const data={version:3,saved,lines:base.map((p,i)=>({...p,text:nodes[i].text,textUk:nodes[i].textUk}))};
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a','');a.href=url;a.download='finale-dialogue-v3.json';panel.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  try{while(!stopped&&at<base.length){
   prev.disabled=next.disabled=true;closeDialogue?.();closeDialogue=null;
   const page=base[at],node=nodes[at];panel.dataset.finaleSpeaker=page.speaker;
   if(page.art){if(current?.dataset.art!==page.art)await show(page.art,6,page.shot,600,false);}else await field();
   if(stopped)break;pulseHope(page);
   count.textContent=t('Блок ','Блок ')+(page.block||'—')+' · '+(at+1)+' / '+base.length;
   prev.disabled=at===0;next.disabled=false;next.textContent=at===base.length-1?t('К выпаду →','До випаду →'):t('Далее →','Далі →');
   const direction=await new Promise(resolve=>{
    const finish=value=>{pending.delete(cancel);resolve(value);};const cancel=()=>finish(0);pending.add(cancel);
    prev.onclick=()=>finish(-1);next.onclick=()=>finish(1);
    toggle.onclick=()=>{editingEnabled=!editingEnabled;toggle.textContent=editingEnabled?t('Правка: вкл.','Правка: увімк.'):t('Правка: выкл.','Правка: вимк.');finish(0);};
    closeDialogue=w.ZargotaCardEvents.dialogue(draft,node,panel,{lang,automatic:true,textEditing:{enabled:()=>editingEnabled,save(edit){
     if(!['text','textUk'].includes(edit.field)||typeof edit.value!=='string'||edit.nodeId!==node.id||node[edit.field]!==edit.expected)return false;
     const updated={...edits,[page.id]:{...edits[page.id],[edit.field]:edit.value}};
     try{w.localStorage.setItem(key,JSON.stringify(updated));edits=updated;status.textContent=t('Сохранено в этом браузере','Збережено в цьому браузері');return true;}
     catch(_){status.textContent=t('Не удалось сохранить. Скопируй текст перед выходом.','Не вдалося зберегти. Скопіюй текст перед виходом.');return false;}
    }}},()=>{});
   });
   closeDialogue?.();closeDialogue=null;at=Math.max(0,at+direction);
  }}finally{closeDialogue?.();closeDialogue=null;bar.remove();panel.classList.remove('is-finale-review');}
  if(board){board.style.transform=originalTransform;board.style.transformOrigin=originalOrigin;}if(!stopped)await field();
 }
 async function afterWizard(){
  if(stopped||skipIntro)return;
  if(review){await reviewDialogue();return;}
  if(testControls){skipButton=el('button','zg-toy-test-skip',t('Тест · К рывку','Тест · До ривка'));skipButton.type='button';skipButton.onclick=()=>{skipDialogue=true;skipButton.disabled=true;};panel.append(skipButton);}
  const seen=new Set();for(const page of (saved?LINES:LOSS_PAGES)){
   if(['S01'].includes(page.shot)||seen.has(page.shot))continue;seen.add(page.shot);
   if(stopped||skipDialogue)break;if(page.art)await show(page.art,6,page.shot);else{await field();await lines(page.shot);}
  }
  if(board){board.style.transform=originalTransform;board.style.transformOrigin=originalOrigin;}await field();skipButton?.remove();skipButton=null;
 }

 async function release(){
  if(stopped)return;
  if(ctx){const at=ctx.currentTime,d=loopBuffer.duration;releaseAt=skipDialogue?at+.02:loopAt+(Math.floor((at-loopAt)/d)+1)*d;skipDialogue=false;
   releaseSource=ctx.createBufferSource();releaseSource.buffer=releaseBuffer;releaseSource.connect(gain);releaseSource.start(releaseAt,RELEASE_OFFSET);loopSource.stop(releaseAt);
   // Both sources are scheduled on the same sample clock, not restarted by a render.
   await until(0);
  }else{skipDialogue=false;releaseAt=performance.now()/1000;silentElapsed=0;lastSilent=performance.now();}
 }
 let silentElapsed=0,lastSilent=performance.now();
 function time(){if(releaseAt===null)return -Infinity;if(ctx)return ctx.currentTime-releaseAt;const now=performance.now();if(!document.hidden)silentElapsed+=(now-lastSilent)/1000;lastSilent=now;return silentElapsed;}
 async function until(seconds){while(!stopped&&time()<seconds)await sleep(16);}
 function charge(paint,duration=.42){return new Promise(resolve=>{
  let id;const finish=()=>{cancelAnimationFrame(id);pending.delete(finish);resolve();};pending.add(finish);
  const tick=()=>{if(stopped){finish();return;}const p=Math.max(0,Math.min(1,(time()-(IMPACT-duration))/duration));paint(p);if(p>=1)finish();else id=requestAnimationFrame(tick);};tick();
 });}
 async function impact(){
  if(stopped)return;await show('impact-v2',2.7,'impact',160);if(stopped)return;await field();
 }
 async function ending(){
  if(stopped)return;panel.dataset.filmShot='ending';
  const black=el('div','zg-final-film-black');root.append(black);
  await sleep(2400,p=>{black.style.opacity=String(Math.min(1,p*1.6));if(gain)gain.gain.value=muted?0:LOOP_VOLUME*(1-p*.72);});
 }
 function detachMusic(){
  if(!ctx||musicDetached)return null;musicDetached=true;
  let closed=false,timer=0;
  const onVisibility=()=>{if(closed)return;if(document.hidden)ctx.suspend().catch(()=>{});else ctx.resume().catch(()=>{});};
  document.addEventListener('visibilitychange',onVisibility);
  function close(){if(closed)return;closed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',onVisibility);try{releaseSource?.stop();}catch(_){}ctx.close().catch(()=>{});}
  return {stop:close,fade(ms=1800){if(closed)return;gain.gain.cancelScheduledValues(ctx.currentTime);gain.gain.setTargetAtTime(0,ctx.currentTime,Math.max(.01,ms/5000));timer=setTimeout(close,ms);}};
 }
 function stop(){if(stopped)return;stopped=true;skipButton?.remove();skipButton=null;closeDialogue?.();closeDialogue=null;panel.classList.remove('is-auto-dialogue','is-finale-line-leaving');if(board){board.style.transform=originalTransform;board.style.transformOrigin=originalOrigin;}abort.abort();pending.forEach(f=>f());pending.clear();try{loopSource?.stop();}catch(_){}if(!musicDetached){try{releaseSource?.stop();}catch(_){}ctx?.close().catch(()=>{});}document.removeEventListener('visibilitychange',visibility);root.remove();caption.remove();panel.querySelectorAll('.zg-final-film-gate').forEach(n=>n.remove());panel.classList.remove('has-finale-film');}
 return {start,lines,beforeWizard,afterWizard,release,until,charge,impact,ending,detachMusic,stop,setMuted,impactTime:IMPACT,time};
}
w.ZargotaToyFinaleFilm={create,lines:LINES,cameras:CAMERAS,impactTime:IMPACT};
})(window);
