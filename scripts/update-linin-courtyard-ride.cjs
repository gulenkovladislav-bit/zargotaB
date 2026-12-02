'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const yardId = 'linin-courtyard-at-the-hedge';
const rideId = 'linin-coach-boblin-ride';
const businessId = 'linin-coach-boblin-business';
const lingerId = 'linin-coach-boblin-linger';
const lin = 'lin-in';
const boblin = 'lin-in-goblin-friend';

const studentThoughts = [
  ['student', 'thinking', 'Помню её. Когда у доски плакала та девчонка, эта подвинула стул поближе. После пары первая пошла утешать.',
    'Пам’ятаю її. Коли біля дошки плакало те дівча, оця підсунула стілець ближче. А після пари першою пішла втішати.'],
  ['elf', 'eye-roll', 'В его конспекте я как-то нашла вымаранную строчку. Всего-то усомнился в словах ректора. И то не посмел оставить.',
    'Якось я знайшла в його конспекті закреслений рядок. Усього лиш засумнівався у словах ректора. І навіть це побоявся лишити.'],
  ['scholar', 'smirk', 'Ректор как-то дал ему подержать мантию. С тех пор он каждую перемену торчит на этой лестнице. С одного раза приручился.',
    'Ректор якось дав йому потримати мантію. Відтоді він кожну перерву стовбичить на цих сходах. З першого разу приручився.'],
  ['reader', 'thinking', 'Можешь опустить книжку. Если завтра ты сюда не придёшь, никто даже не спросит, где ты.',
    'Можеш опустити книжку. Якщо завтра ти сюди не прийдеш, ніхто навіть не спитає, де ти.'],
  ['late', 'eye-roll', 'Он ещё до двери не добежал, а уже виноват. Такому можно приписать что угодно. Он сам за всё извинится.',
    'Ще до дверей не добіг, а вже винен. Такому можна приписати будь-що. Ще й сам за все перепросить.']
];

function line(speaker, emotion, text, textUk) {
  const isLin = speaker === lin;
  return {speaker, emotion, text, textUk, showPortrait:true,
    speakerName:isLin ? 'Лин’Ин' : 'Боблин', speakerNameUk:isLin ? 'Лін’Ін' : 'Боблін'};
}

const yardExchange = [
  line(lin, 'speaking', 'Империя Королевских Домов Каэн-Торна. Война Венцов.', 'Імперія Королівських Домів Каен-Торна. Війна Вінців.'),
  line(boblin, 'curious', 'Ого. А что это?', 'Ого. А що це?'),
  line(lin, 'speaking', 'Война.', 'Війна.'),
  line(boblin, 'curious', 'Да с кем они воевали?', 'Та з ким вони воювали?'),
  line(lin, 'speaking', 'Ты мне запиской чуть глаз не вышиб. Что стряслось?',
    'Ти мені запискою мало око не вибив. Що сталося?'),
  line(boblin, 'speaking', 'Погоди. Хоть скажи, кто выиграл.', 'Стривай. Хоч скажи, хто переміг.'),
  line(lin, 'sharp-speaking', 'Боблин.', 'Бобліне.')
];

const bargain = [
  line(boblin, 'speaking', 'Укради мне рецептурник из алхимического кабинета. Узнаешь по кругу от донышка на переплёте. И ещё одну книжку.',
    'Укради мені збірник рецептів з алхімічного кабінету. Упізнаєш за кружальцем від денця на палітурці. І ще одну книжку.'),
  line(lin, 'thinking', 'Тоже по алхимии?', 'Теж з алхімії?'),
  line(boblin, 'speaking', '«Музыка для тесных покоев». На корешке золотая арфа. В изгибе лежит женщина, пятка на струнах.',
    '«Музика для тісних покоїв». На корінці золота арфа. У вигині лежить жінка, п’ята на струнах.'),
  line(lin, 'speaking', 'С каких пор ты играешь?', 'Відколи це ти граєш?'),
  line(boblin, 'quiet', 'Пока учусь. Говорят, там отличные рисунки. Куда пальцы ставить, как держать…',
    'Поки вчуся. Кажуть, там чудові малюнки. Куди пальці ставити, як тримати…'),
  line(lin, 'speaking', 'Не так быстро. Мне-то что с этого?', 'Не так швидко. А мені з цього що?'),
  line(boblin, 'teasing', 'Ты внесёшь вклад в будущее мировой алхимии. Создам самую мощную бомбу в истории и назову в твою честь.',
    'Ти зробиш внесок у майбутнє світової алхімії. Створю найпотужнішу бомбу в історії й назву на твою честь.'),
  line(lin, 'speaking', 'Твоя остановка.', 'Твоя зупинка.'),
  line(boblin, 'curious', 'Мы же ещё… Ладно, ладно. Хочешь зелье невидимости?', 'Ми ж іще… Гаразд, гаразд. Хочеш зілля невидимості?'),
  line(lin, 'thinking', 'Ты уже на себе пробовал?', 'Ти вже на собі випробував?'),
  line(boblin, 'speaking', 'На чашке. Поднял её, а чай висит в воздухе. Чашку я снова увидел, только когда допил.',
    'На чашці. Підняв її, а чай висить у повітрі. Чашку знову побачив, аж коли допив.'),
  line(lin, 'thinking', 'Так оно мне для самой кражи и понадобится. Две книги под мышкой даже наш привратник заметит.',
    'То воно мені для самої крадіжки й знадобиться. Дві книжки під пахвою навіть наш воротар помітить.'),
  line(boblin, 'speaking', 'Утром загляни под скамью у изгороди. Оставлю тебе полную склянку.',
    'Вранці зазирни під лавку край огорожі. Залишу тобі повну пляшечку.'),
  line(lin, 'speaking', 'Ладно, украду. Обе книги твои. Где ты их потом спрячешь, меня не касается.',
    'Гаразд, украду. Обидві книжки твої. Де ти їх потім сховаєш, мене не обходить.')
];

const afterFamily = [
  line(boblin, 'quiet', 'Книги я спрячу. У меня под половицей как раз…',
    'Книжки я сховаю. У мене під мостинкою якраз…'),
  line(lin, 'speaking', 'Я не спрашивала, где.', 'Я не питала, де.'),
  line(boblin, 'quiet', 'Да. Это я так.', 'Ага. Це я так.'),
  line(boblin, 'speaking', 'О, вон мой поворот. Спасибо, что подвезла.', 'О, он мій поворот. Дякую, що підвезла.')
];

const lingering = [
  line(lin, 'speaking', 'Боблин, погоди.', 'Бобліне, зачекай.'),
  line(boblin, 'curious', 'Да?', 'Так?'),
  line(lin, 'thinking', 'Ты ведь хотел ещё что-то спросить. Там, во дворе.', 'Ти ж хотів іще щось спитати. Там, на подвір’ї.'),
  line(boblin, 'curious', 'Про войну? Ты же слышать про неё не хотела. Крапива, что такое?',
    'Про війну? Ти ж і чути про неї не хотіла. Кропиво, що таке?'),
  line(lin, 'sad', 'Ничего. Кучер! У поворота, пожалуйста.', 'Нічого. Візнику! Біля повороту, будь ласка.')
];

function reviseBookExpression(episode) {
  const business = episode.nodes.find(node => node.id === businessId);
  const page = business?.slides?.find(p => p.speaker === boblin && p.text.startsWith('Пока учусь. Говорят, там отличные рисунки.'));
  if (!page) throw Error('Missing Boblin dialogue about the illustrations');
  page.emotion = 'quiet';
  return episode;
}

function addLanternRefusal(episode) {
  const id = 'linin-coach-lantern-refusal';
  if (episode.nodes.some(node => node.id === id)) return episode;
  const burn = episode.nodes.find(node => node.id === 'linin-coach-burn-memory');
  assert(burn?.editorSceneId === 'scene-linin-coach-interior', 'Missing lantern burn in the coach');
  assert(episode.speakers[lin]?.emotions?.thinking?.portrait, 'Missing thoughtful portrait of Lin’In');
  episode.nodes.push({
    id, editorSceneId:burn.editorSceneId, kind:'dialogue', x:burn.x, y:burn.y + 210,
    title:'Не хочу.', titleUk:'Не хочу.',
    speaker:lin, emotion:'thinking', showPortrait:true, firstShowPortrait:true,
    text:'Не хочу.', textUk:'Не хочу.', typingSound:'off', links:[]
  });
  return episode;
}

function reviseFarewell(episode) {
  if (!episode.speakers[lin]?.emotions?.sad?.portrait) throw Error('Missing sad portrait of Lin’In');
  const note = episode.nodes.find(n => n.id === 'linin-desk-read-goblin-note')?.objectInspection?.readableNote;
  function rename(obj, key, ukKey) {
    if (obj[key]) obj[key] = obj[key].replaceAll('Клякса', 'Крапива');
    if (obj[ukKey]) obj[ukKey] = obj[ukKey].replaceAll('Ляпко', 'Кропиво');
  }
  if (note) rename(note, 'opening', 'openingUk');
  for (const n of episode.nodes) {
    for (const page of [n, ...(n.slides || [])]) {
      if ((page.speaker || n.speaker) === boblin) rename(page, 'text', 'textUk');
    }
  }
  const linger = episode.nodes.find(n => n.id === lingerId);
  const index = linger?.slides?.findIndex(p => p.speaker === lin && p.text.startsWith('Ничего. Кучер!'));
  if (index == null || index < 1) throw Error('Missing farewell to the coachman');
  linger.slides[index].emotion = 'sad';
  const pauseId = 'linin-coach-silent-goodbye';
  if (linger.slides[index - 1].beatId !== pauseId) {
    linger.slides.splice(index, 0, {
      ...line(lin, 'sad', '…', '…'), beatId:pauseId, typingSound:'off',
      portraitOverride:true, portraitFrame:{reservePortraitSpace:false}
    });
  }
  return episode;
}

function revise(episode) {
  const node = id => {
    const found = episode.nodes.find(x => x.id === id);
    assert(found, 'Missing episode node '+id);
    return found;
  };
  for (const [key,emotion,text,textUk] of studentThoughts) {
    const n = node('linin-courtyard-'+key+'-talk');
    assert(n.speaker===lin && !n.slides?.length, 'Unexpected student exchange: '+n.id);
    Object.assign(n, {text, textUk, emotion, showPortrait:true, firstShowPortrait:true,
      speakerName:'Лин’Ин · про себя', speakerNameUk:'Лін’Ін · подумки'});
    delete n.portrait; // Select her expression rather than the neutral portrait from the original node.
  }
  const yard = node(yardId);
  const shortTopic = yard.slides.find(p => p.speaker === lin && p.text === 'Империя Каэн-Торна. Война Венцов.');
  if (shortTopic) Object.assign(shortTopic, {text:yardExchange[0].text, textUk:yardExchange[0].textUk});
  if (!yard.slides.some(x => x.text === yardExchange[0].text)) {
    const start = yard.slides.findIndex(p => p.speaker === boblin && p.emotion === 'hurt');
    const end = yard.slides.findIndex(p => p.text.includes('Нужен рецептурник'));
    assert(start >= 0 && end > start, 'Missing lecture-to-errand exchange');
    yard.slides.splice(start + 1, end - start - 1, ...yardExchange.map(p => ({...p})));
  }
  if (!yard.slides.some(p => p.beatId === 'linin-boblin-hush')) {
    yard.text = 'Тише, Крапива. С аркады сюда всё видно.';
    yard.textUk = 'Тихіше, Кропиво. Від аркади сюди добре видно.';
  }
  const lift = yard.slides.find(p => p.text.includes('Подбросишь за ворота'));
  assert(lift, 'Missing request for a lift');
  const answer = yard.slides[yard.slides.indexOf(lift) + 1];
  assert(answer?.speaker === lin, 'Missing agreement to give Boblin a lift');
  answer.text = 'Ладно. Подвезу. Покажи на карте, где тебя высадить.';
  answer.textUk = 'Гаразд, підвезу. Покажи на мапі, де тебе висадити.';
  // An empty sound is intentionally inert until the author supplies her music file.
  yard.musicEvent ??= {action:'play',sound:'',scope:'episode',loop:true,duck:false,volume:.58,fadeInMs:1400,fadeOutMs:1200};
  for (const n of [yard,...studentThoughts.map(([key])=>node('linin-courtyard-'+key+'-talk'))]) {
    for (const p of [n,...n.slides||[]]) {
      if (p.speaker===lin && p.emotion==='eye-roll') {
        p.portraitOverride=true;
        p.portraitFrame={...p.portraitFrame, zoom:1.26,cropX:54,cropY:0};
      }
    }
  }
  const ride = node(rideId);
  let business = episode.nodes.find(n=>n.id===businessId);
  if (!business) {
    const businessStart=ride.slides.findIndex(x=>x.speaker===boblin && x.text.includes('У рецептурника на корешке'));
    assert(businessStart>0 && ride.links?.some(l=>l.to==='linin-coach-alone'), 'The coach exchange has changed');
    const rest=ride.slides.splice(businessStart);
    business={
      id:businessId,editorSceneId:ride.editorSceneId,kind:'dialogue',x:ride.x+270,y:ride.y+155,
      title:'Про книгу',titleUk:'Про книжку',
      ...line(lin,'speaking','Доволен? Теперь про книгу.','Задоволений? Тепер про книжку.'),
      slides:rest,links:ride.links
    };
    episode.nodes.splice(episode.nodes.indexOf(ride)+1,0,business);
    ride.text='Крапива, как тут мягко! Я обычно каждую выбоину задницей до вечера помню.';
    ride.textUk='Кропиво, як тут м’яко! Я зазвичай кожну вибоїну дупою до вечора пам’ятаю.';
    ride.slides.push({
      ...line(boblin,'curious','А можно открыть оба окна? Хочу посмотреть, как мы выезжаем за ворота. Отсюда я их ещё не видел.',
        'А можна відкрити обидва вікна? Хочу подивитися, як ми виїжджаємо за браму. Звідси я її ще не бачив.'),
      coachWindowRequest:true
    });
    ride.links=[{id:'linin-coach-after-opening-windows',label:'Продолжить разговор',labelUk:'Продовжити розмову',to:businessId}];
  }
  if (!business.slides.some(p => p.text === bargain[0].text)) {
    const chest = business.slides.findIndex(p => p.text.includes('под сиденьем'));
    assert(chest > 0, 'Missing turn from the errand to the suitcase');
    business.slides.splice(0, chest, ...bargain.map(p => ({...p})));
  }
  business.title = 'Уговор';
  business.titleUk = 'Домовленість';
  const father = business.slides.findIndex(p => p.text.includes('А отец знает'));
  assert(father >= 0 && business.slides[father + 1]?.speaker === lin, 'Missing reaction to the question about her father');
  business.slides[father + 1].text = 'Боблин, закрой рот.';
  business.slides[father + 1].textUk = 'Бобліне, закрий рота.';
  if (!business.slides.some(p => p.text === afterFamily[0].text)) {
    const quiet = business.slides.findIndex(p => p.speaker === boblin && p.text === 'Ладно.');
    const goodbye = business.slides.findIndex(p => p.text.includes('Вон мой поворот'));
    assert(quiet >= 0 && goodbye > quiet, 'Missing handoff from family to the goodbye');
    business.slides.splice(quiet + 1, goodbye - quiet, ...afterFamily.map(p => ({...p})));
  }
  const alone = node('linin-coach-alone');
  alone.text = 'Хоть бы ещё одну глупость спросил.';
  alone.textUk = 'Хоч би ще про якусь дурницю спитав.';
  const stop = business.links.find(link => link.to === alone.id);
  assert(stop, 'Missing coach stop');
  Object.assign(stop, {label:'Окликнуть кучера',labelUk:'Гукнути візника',showLabel:true});
  let linger = episode.nodes.find(n => n.id === lingerId);
  if (!linger) {
    linger = {
      id:lingerId,editorSceneId:business.editorSceneId,kind:'dialogue',x:business.x+270,y:business.y,
      title:'У поворота',titleUk:'Біля повороту',...lingering[0],
      slides:lingering.slice(1).map(p => ({...p})),
      links:[{id:'linin-coach-stop-after-linger',to:alone.id}]
    };
    episode.nodes.splice(episode.nodes.indexOf(business)+1,0,linger);
  }
  if (!business.links.some(link => link.to === lingerId)) {
    business.links.push({id:'linin-coach-delay-goodbye',to:lingerId,showLabel:true,
      label:'Ещё немного поговорить',labelUk:'Ще трохи поговорити'});
  }
  for (const n of [ride,business,linger]) {
    n.firstShowPortrait=n.speaker!==boblin;
    for (const p of [n,...n.slides]) {
      p.showPortrait=p.speaker!==boblin;
      p.portraitOverride=true;
      p.portraitFrame={...p.portraitFrame,reservePortraitSpace:false};
    }
  }
  const burn = node('linin-coach-burn-memory');
  episode.speakers[lin].emotions.frightened = {
    name:'Испуг', nameUk:'Переляк', portrait:'assets/stories/portraits/lin-in-frightened.webp',
    position:'50% 50%', zoom:1
  };
  Object.assign(burn, {emotion:'frightened', text:'…', textUk:'…', typingSound:'off',
    slides:[{speaker:lin, emotion:'frightened', showPortrait:true, text:'Что это было?', textUk:'Що це було?'}]});
  addLanternRefusal(episode);
  reviseBookExpression(episode);
  return reviseFarewell(episode);
}

module.exports={revise,reviseFarewell,reviseBookExpression,addLanternRefusal};
if(require.main===module){
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw Error('Usage: node scripts/update-linin-courtyard-ride.cjs INPUT.json OUTPUT.json');
  const packet=JSON.parse(fs.readFileSync(input,'utf8'));
  revise(packet.episode ?? packet);
  fs.writeFileSync(output,JSON.stringify(packet,null,2)+'\n');
}
