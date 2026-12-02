// Targeted corrections to the legacy lighthouse/trade/field-guide packets.
// The master API applies this packet after the notice board and floor plans exist.
(function (w) {
  'use strict';
  const mapKey = 'document:morelesye-lighthouse-v1';
  const doc = id => 'document:morelesye-' + id;
  const item = id => 'morelesye-' + id;
  const rowKey = row => typeof row === 'string' ? row : row.key;
  const simpleRow = row => typeof row === 'string' || (row && Object.keys(row).length === 1 && typeof row.key === 'string');
  const samePair = (value, baseline, field) => baseline && value?.[field] === baseline[field] && value?.[field+'Uk'] === baseline[field+'Uk'];

  // Public notices, the street outside the shrine and the waterfront (Miro
  // 3458764636752894754, 3458764636399295246, 3458764636399394537).
  const descriptions = {
    'south-road': ['За свежими пнями начинается частокол. От ворот широкая улица, местами настланная старыми досками, ведёт к чёрному обелиску.',
      'За свіжими пнями починається частокіл. Від воріт широка вулиця, місцями вимощена старими дошками, веде до чорного обеліска.'],
    obelisk: ['На плите у чёрного обелиска лежат раковины и обломки коралла. Справа высится трёхэтажный «Глаз Гипнока». Слева дорога проходит мимо столиков Корама и спускается к берегу.',
      'На плиті біля чорного обеліска лежать мушлі й уламки корала. Праворуч височіє триповерхове «Око Гіпнока». Ліворуч дорога минає столики Корама й спускається до берега.'],
    'cursed-house': ['За доской объявлений стоит дом с заколоченными окнами. Ключ от входной двери у Салмира Толкача. Он потребует разрешение Хранителя.',
      'За дошкою оголошень стоїть будинок із забитими вікнами. Ключ від вхідних дверей у Салміра Штовхача. Він попросить дозвіл Хранителя.'],
    elder: ['На каменной лестнице у входа дежурит стражник. Хранитель принимает наверху. Внизу, за кованой дверью, Гердлин хранит фолианты. Выписку можно передать, когда герои доберутся до дневника Аркариуса и прочтут его.',
      'На кам’яних сходах при вході чергує вартовий. Хранитель приймає нагорі. Внизу, за кованими дверима, Гердлін зберігає фоліанти. Виписку можна передати, коли герої дістануться до щоденника Аркаріуса й прочитають його.']
  };
  const cues = [
    ['south-road','social','На развилке приезжим показывают дорогу к приказам на площади.','На роздоріжжі прибулим показують дорогу до наказів на площі.',
      'Стража у ворот окликает приезжих.','Варта біля воріт гукає до приїжджих.'],
    ['docks','social','Спросите весовщика, когда в последний раз пришла подвода за рыбой.','Запитайте вагаря, коли востаннє приїздив віз по рибу.',
      'Рыбак раскладывает сеть на ступенях пирса.','Рибалка розкладає сіть на сходинках причалу.'],
    ['docks','sight','Чешуя блестит на чаше весов. У пустых телег мокрые оглобли.','Луска блищить на шальці терезів. У порожніх возів мокрі голоблі.',
      'На ступенях тёмная полоса от прилива.','На сходинках темна смуга від припливу.'],
    ['elder','sight','Ключ от хранилища фолиантов висит на поясе писаря.','Ключ від сховища фоліантів висить на поясі писаря.',
      'Над дверью выцвел герб маяка.','Над дверима вицвів герб маяка.'],
    ['inn','social','На двери прибиты два объявления о комнатах: у берега и у леса.','На дверях прибито два оголошення про кімнати: біля берега й біля лісу.',
      'Во дворе пропускают коня к стойлам.','На подвір’ї дають коневі пройти до стійл.'],
    ['cursed-house','touch','Сырая бумага отстаёт от доски.','Вогкий папір відстає від дошки.',
      'У ставни щепится сырая доска.','На віконниці скалиться вогка дошка.'],
    ['cursed-house','sight','На верстаке листок прижат деталью часового механизма.','На верстаку аркуш притиснутий деталлю годинникового механізму.',
      'Поверх ставней крест-накрест прибиты доски.','Поверх віконниць навхрест прибито дошки.'],
    ['graveyard','social','Спросите Пеллоша о старых гробах, прежде чем тревожить землю.','Розпитайте Пеллоша про старі труни, перш ніж тривожити землю.',
      'За заказом на погребение жители идут к Пеллошу на окраину.','По похоронні послуги селяни йдуть до Пеллоша на околицю.'],
    ['seer','social','Вельмира сперва спрашивает, пришли ли вы гадать или говорить об Аркариусе.','Вельміра спершу питає, чи ви прийшли ворожити, чи говорити про Аркаріуса.',
      'Вельмира спрашивает, на какое время вы записались.','Вельміра питає, на котру годину ви записалися.'],
    ['tomas-house','sight','У зеркала фарфоровая кукла. Через щёку бежит тонкая трещинка.','Біля дзеркала порцелянова лялька. Через щоку тягнеться тонка тріщина.',
      'Поленья сложены под соломенной стрехой.','Поліна складені під солом’яною стріхою.']
  ];
  const documentText = {
    'board-lodging': [
      'У берега стучите в зелёную дверь с ракушкой. Феана берёт 10–15 медяков за ночь. У Томаса четыре комнаты в крайнем доме у леса. Ночь стоит 5 медяков, о цене можно договориться. Печь топят гости.',
      'На березі стукайте в зелені двері з мушлею. Феана бере 10–15 мідяків за ніч. У Томаса чотири кімнати в крайній хаті коло лісу. Ніч коштує 5 мідяків, про ціну можна домовитися. Піч топлять гості.'],
    'surf-menu': [
      'Кружка «Румма» — 8 медяков, «Гарпуна» — 6, «Штопора» — 7, «Слёз сирены» — 5, «Солёного шквала» — 1 серебряный, горячего «Водоворота» — 9 медяков.\n\nЖареный угорь с луком — 1 серебряный и 2 медяка. Похлёбка мореплавателя — 7 медяков, солонина с капустой — 9, сухари с сыром — 6, вяленая треска — 8, пирожок с мясом — 4.',
      'Кухоль «Румму» — 8 мідяків, «Гарпуна» — 6, «Штопора» — 7, «Сліз сирени» — 5, «Солоного шквалу» — 1 срібняк, гарячого «Виру» — 9 мідяків.\n\nСмажений вугор із цибулею — 1 срібняк і 2 мідяки. Юшка мореплавця — 7 мідяків, солонина з капустою — 9, сухарі з сиром — 6, в’ялена тріска — 8, пиріжок із м’ясом — 4.'],
    'road-provisions': [
      'Мешочек дорожных сухарей — 5 медяков. Два куска копчёной рыбы — 6, кусок твёрдого сыра — 7. Запечатанный кувшин «Румма» — 6 серебряных. Мешок солонины на троих на два дня — 5 серебряных. Травяной отвар «Бодряк» — 1 серебряный и 5 медяков.',
      'Торбинка дорожніх сухарів — 5 мідяків. Два шматки копченої риби — 6, шматок твердого сиру — 7. Запечатаний глек «Румму» — 6 срібняків. Мішок солонини на трьох на два дні — 5 срібняків. Трав’яний відвар «Бадьорок» — 1 срібняк і 5 мідяків.'],
    'harbour-services': [
      'Проводка малого судна с лоцманом через знакомые мели — 7 золотых за один портовый проход.',
      'Проведення малого судна з лоцманом через знайомі мілини — 7 золотих за один портовий прохід.'],
    'ritual-counter': [
      'Мешочек каменной соли или три восковые свечи — 1 серебряный. Полынь, пепельная мята или валериана — по 2. Тьмолист, деревянная трубка или малая фляга с крышкой — по 3. Ритуальное полотно — 4. Лунная соль — 15.\n\nДля покупки магических свитков и фолиантов предъявите письменное разрешение Хранителя.',
      'Торбинка кам’яної солі або три воскові свічки — 1 срібняк. Полин, попеляста м’ята або валеріана — по 2. Темнолист, дерев’яна люлька або мала фляга з кришкою — по 3. Обрядове полотно — 4. Місячна сіль — 15.\n\nДля купівлі магічних сувоїв і фоліантів покажіть письмовий дозвіл Хранителя.']
  };

  const formerLighthouseText = {
    description: 'На северном мысу сквозь туман проступает башня. Ночью вдоль стены каждый час проходит патруль. За полчаса до полуночи меняется караул. Если продолжать наблюдение, можно увидеть, как стражники проносят что-то за стену.',
    descriptionUk: 'На північному мисі крізь туман проступає вежа. Уночі вздовж стіни щогодини проходить патруль. За пів години до півночі змінюється варта. Якщо спостерігати далі, можна побачити, як вартові проносять щось за стіну.'
  };
  function buildPlaces(snapshot) {
    if (snapshot?.mapKey !== mapKey || !snapshot.map?.document?.map) return null;
    const seeds = w.ZargotaMorelesyeSeeds.find(row => row.key === mapKey).document.map.pins;
    const saved = new Map(snapshot.map.document.map.pins.map(pin => [pin.id, pin]));
    const corrections = [
      ['docks',
        'Деревянные ступени спускаются к крытым пирсам. У лодок рыбаки чинят сети. Здесь можно расспросить, почему Плувию перестали привозить морскую рыбу.',
        'Дерев’яні сходинки спускаються до критих причалів. Біля човнів рибалки лагодять сіті. Тут можна розпитати, чому Плувію перестали привозити морську рибу.'],
      ['tavern',
        'Два стола стоят прямо на улице. Корам разливает пряный «Румм» до самого края кружки. Он держит «Хмельной Прибой» всего неделю. У него за стойкой встречаются рыбаки и купцы.',
        'Два столи стоять просто на вулиці. Корам наливає пряний «Румм» по самі вінця кухля. Він тримає «Хмільний Прибій» лише тиждень. Біля його шинквасу зустрічаються рибалки й купці.'],
      ['cursed-house',
        'За доской объявлений видны заколоченные ставни. На дубовой двери брус, цепь и замок. Ключ у Салмира Толкача в ратуше. Он выдаст его с разрешения Хранителя.',
        'За дошкою оголошень видно забиті віконниці. На дубових дверях брус, ланцюг і замок. Ключ у Салміра Штовхача в ратуші. Він видасть його з дозволу Хранителя.'],
      ['seer',
        'Дорога огибает кладбище и заканчивается у дома Вельмиры на восточных скалах. Ворожея принимает по записи. Одно видение в Чаше Трёх Судеб стоит 15 серебряных. Увиденное она передаёт образами, а толковать их предстоит гостю.',
        'Дорога огинає кладовище й закінчується біля оселі Вельміри на східних скелях. Ворожка приймає за записом. Одне видіння в Чаші Трьох Доль коштує 15 срібних. Побачене вона передає образами, а тлумачити їх доведеться гостеві.'],
      ['lighthouse', formerLighthouseText.description, formerLighthouseText.descriptionUk]
    ];
    const places = [];
    for (const [id, description, descriptionUk] of corrections) {
      const pin = saved.get(id), original = seeds.find(row => row.id === id), reviewed = descriptions[id];
      if (pin && (samePair(pin, original, 'description') ||
          (reviewed && pin.description === reviewed[0] && pin.descriptionUk === reviewed[1]))) {
        places.push({id, description, descriptionUk});
      }
    }
    return places.length ? {format:'zargota-gm-map-patch', version:1, mapKey, places} : null;
  }

  function build(snapshot) {
    if (snapshot?.mapKey !== mapKey || !snapshot.map?.document.map) return null;
    const pins = new Map(snapshot.map.document.map.pins.map(p=>[p.id,p]));
    const templates = new Map(snapshot.state.templates.map(d=>[d.key,d]));
    const baseTemplates = new Map([...w.ZargotaMorelesyeSeeds,...w.ZargotaMorelesyeStock.templates,
      ...w.ZargotaMorelesyeWorkbench.templates,...w.ZargotaMorelesyeHouseClues.templates].map(d=>[d.key,d]));
    const basePins = new Map([...baseTemplates.get(mapKey).document.map.pins,...w.ZargotaMorelesyeStock.newPins].map(p=>[p.id,p]));
    const catalog = new Set(snapshot.items.map(i=>i.key||i.id));
    const places = new Map();
    function patchPlace(id) {
      if (!places.has(id)) places.set(id,{id});
      return places.get(id);
    }
    const patch = {format:'zargota-gm-map-patch',version:1,mapKey,people:[],documents:[],moveReferences:[],removeReferences:[]};
    function has(pin,group,key) {return pins.get(pin)?.[group]?.some(row=>rowKey(row)===key);}
    function defaultReference(pin,group,key) {
      const row = pins.get(pin)?.[group]?.find(row=>rowKey(row)===key);
      if (!simpleRow(row)) return false;
      if (group === 'documents') {
        const baseline = baseTemplates.get(key)?.document;
        const current=templates.get(key)?.document;
        if (baseline && (!samePair(current,baseline,'text') || !samePair(current,baseline,'title'))) return false;
      }
      return true;
    }
    function transfer(from,to,group,keys) {
      if (!pins.has(to)) return;
      const available=keys.filter(key=>defaultReference(from,group,key));
      if (available.length) patch.moveReferences.push({from,to,group,keys:available});
    }
    function detach(from,group,keys) {
      const available=keys.filter(key=>defaultReference(from,group,key));
      if (available.length) patch.removeReferences.push({from,group,keys:available});
    }

    if (pins.has('notice-board')) {
      // A preexisting pin could bypass the original board importer. Supply the
      // later handouts only when their templates are absent. A document
      // detached by its owner still has a template and stays detached.
      const missingHandouts=w.ZargotaMorelesyeBoardPatch.documents.filter(d=>!templates.has(d.key));
      if(missingHandouts.length){
        patch.documents.push(...missingHandouts);
        patchPlace('notice-board').documents=missingHandouts.map(d=>({key:d.key}));
      }
      const postings = {elder:['registration','tower-order','folio-permit'],shop:['folio-permit'],lighthouse:['tower-order'],
        'cursed-house':['house-notice'],obelisk:['registration','tower-order','house-notice','folio-permit']};
      for (const [from,keys] of Object.entries(postings)) transfer(from,'notice-board','documents',keys.map(doc));
      // Two independent advertised lodgings supersede the synthetic combined handout.
      if (['feana-offer','tomas-offer'].every(k=>has('notice-board','documents',doc(k))||missingHandouts.some(d=>d.key===doc(k)))) {
        for (const from of ['south-road','inn','feana-shore','tomas-house']) detach(from,'documents',[doc('board-lodging')]);
      }
    }
    transfer('fish-market','tavern','documents',[doc('road-provisions')]);
    transfer('docks','fish-market','documents',[doc('wharf-chalk')]);
    for (const from of ['shipyard','forge','stable']) transfer(from,'docks','documents',[doc('harbour-services')]);
    transfer('graveyard','pellosh-yard','people',['person:morelesye-pellosh']);

    // Keep a flat backup grant if the corresponding object was removed from the master's plan.
    const house=pins.get('cursed-house');
    const sourceFloors=w.ZargotaGrubFloorPlans?.places[0].plans||[];
    const houseKeys={items:['grub-watch','green-watch','sea-compass','privy-key','lifting-belt','malachite'].map(item),
      documents:['watch-order','workbench-slip','herb-regimen','pendulum-scrap'].map(doc)};
    for(const [group,keys] of Object.entries(houseKeys)) {
      const placed=keys.filter(key=>sourceFloors.some(floor=>{
        const original=floor.spots?.find(s=>s[group]?.some(row=>rowKey(row)===key));
        if(!original)return false;
        const savedFloor=house?.plans?.find(f=>f.id===floor.id);
        const savedSpot=savedFloor?.spots?.find(s=>s.id===original.id);
        return savedSpot?.[group]?.some(row=>rowKey(row)===key);
      }));
      detach('cursed-house',group,placed);
    }
    for (const [id,[ru,uk]] of Object.entries(descriptions)) {
      if (pins.has(id) && samePair(pins.get(id),basePins.get(id),'description')) Object.assign(patchPlace(id),{description:ru,descriptionUk:uk});
    }
    for (const [id,field,oldRu,oldUk,ru,uk] of cues) {
      const actual=pins.get(id)?.cues;
      if (actual?.[field]!==oldRu || actual[field+'Uk']!==oldUk) continue;
      const point=patchPlace(id);
      (point.cues??={})[field]=ru;
      point.cues[field+'Uk']=uk;
    }
    for (const [id,[text,textUk]] of Object.entries(documentText)) {
      const key=doc(id), current=templates.get(key)?.document;
      if (current && samePair(current,baseTemplates.get(key)?.document,'text')) patch.documents.push({key,text,textUk});
    }
    const tomasKey='person:morelesye-tomas', tomas=templates.get(tomasKey)?.ability;
    if(tomas) {
      const changes={key:tomasKey};
      if(tomas.name==='Томас' && tomas.nameUk==='Томас') Object.assign(changes,{name:'Томас Гренн',nameUk:'Томас Ґренн'});
      if(samePair(tomas,baseTemplates.get(tomasKey)?.ability,'description')) {
        changes.description='Бывший рыбак. Сдаёт четыре комнаты у леса за 5 медяков в ночь. О цене можно договориться. Печь гости топят сами.';
        changes.descriptionUk='Колишній рибалка. Здає чотири кімнати коло лісу за 5 мідяків на ніч. Про ціну можна домовитися. Піч гості топлять самі.';
      }
      if(Object.keys(changes).length>1) patch.people.push(changes);
    }

    const stock={
      shop:['mask-of-lies','wax-tapers','wormwood','ash-mint'].map(item),
      obelisk:[item('delmaris-eye')], 'fish-market':[item('delmaris-eye')],
      docks:['shp_service_09'], forge:['shp_service_01'], stable:['shp_service_04']
    };
    for (const [id,keys] of Object.entries(stock)) {
      if (!pins.has(id)) continue;
      const missing=keys.filter(key=>catalog.has(key)&&!has(id,'items',key));
      if (missing.length) patchPlace(id).items=missing.map(key=>({key}));
    }
    patch.places=[...places.values()];
    return [patch.people,patch.documents,patch.places,patch.moveReferences,patch.removeReferences].some(a=>a.length)?patch:null;
  }
  // December selection, not the neighboring parts of the board. Notices: 4475–4525.
  // Arkarius: 3473–3548. Velmira: 2540–2594. Shop: 4636–4677.
  // The signed pass is the separate Word document for the audience, pp. 3–4.
  const reviewedHandouts = {
    registration: [
      'Магам, чародеям, некромантам и иным чудотворцам! Если по прибытии вы ещё не зарегистрировались, явитесь к Хранителю маяка Берегозору Гарде. Вас расспросят о тумане. Приём ограничен. За уклонение от регистрации грозит арест или высылка.',
      'Магам, чародіям, некромантам та іншим чудотворцям! Якщо після прибуття ви ще не зареєструвалися, з’явіться до Хранителя маяка Берегозора Гарди. Вас розпитають про туман. Прийом обмежено. За ухилення від реєстрації загрожує арешт або висилка.'],
    'folio-permit': [
      'По приказу Хранителя торговля фолиантами, магическими свитками и артефактами приостановлена до особого распоряжения. Для покупки предъявите письменное разрешение.',
      'За наказом Хранителя торгівлю фоліантами, магічними сувоями й артефактами призупинено до особливого розпорядження. Для купівлі пред’явіть письмовий дозвіл.'],
    'written-folio-pass': [
      'Я, Берегозор Гарда, Хранитель маяка Морелесья, разрешаю указанным ниже лицам приобретать фолианты, магические свитки и прочие товары в лавке «Глаз Гипнока». Они освобождены от проверок и дополнительных разрешений на срок до одного месяца со дня выдачи. Прошу владельца лавки Ривана Горма обеспечить им доступ к товарам.\n\nИмена или описание отряда ____________________\nВыдано в ратуше Морелесья. Дата __________\nБерегозор Гарда\n\nПодпись с завитком. Внизу — неровный оттиск печати Морелесья в синем воске.',
      'Я, Берегозор Гарда, Хранитель маяка Морелісся, дозволяю зазначеним нижче особам купувати фоліанти, магічні сувої та інші товари в крамниці «Око Гіпнока». Їх звільнено від перевірок і додаткових дозволів на строк до одного місяця від дня видачі. Прошу власника крамниці Рівана Горма забезпечити їм доступ до товарів.\n\nІмена або опис загону ____________________\nВидано в ратуші Морелісся. Дата __________\nБерегозор Гарда\n\nПідпис із завитком. Унизу — нерівний відбиток печатки Морелісся в синьому воску.'],
    'archive-leaf': [
      '«Достать ключи от нижних механизмов маяка оказалось проще, чем я думал». Аркариус пишет, что несколько недель откачивал воду из пещер. За ними нашёл ход и странный металл. При долгом соприкосновении с ним чернеет ткань и трескается дерево. Другим почерком приписано, что часть карт и описание пути изъяты.\n\n«Герман Груб. Часовщик. Я дал ему металл для работы над часами». Первый полуночный бой изменил Германа. К утру он перестал узнавать людей.\n\nВ конце описан гроб с цепями. Когда в доме смолкнут все часы, Герман пойдёт за последними, остранитовыми. Он не должен коснуться этих часов. Его надо заманить в круг. Когда цепи схватят его, читают надписи с четырёх сторон гроба. Можно на Иллас-Нааре или на общем языке. Один чтец справится, но это займёт больше времени. Как только гроб захлопнется, надо уничтожить часы. Способа Аркариус не записал. Он пишет о женщине, которая знает, чем их разрушить. Взамен она хотела его памятную вещь. Он отказался её отдать.',
      '«Дістати ключі від нижніх механізмів маяка виявилося простіше, ніж я думав». Аркаріус пише, що кілька тижнів відкачував воду з печер. За ними знайшов прохід і дивний метал. Від тривалого дотику до нього чорніє тканина й тріскається деревина. Іншим почерком дописано, що частину мап та опис шляху вилучено.\n\n«Герман Груб. Годинникар. Я дав йому метал для роботи над годинником». Перший опівнічний бій змінив Германа. До ранку він перестав упізнавати людей.\n\nНаприкінці описано труну з ланцюгами. Коли в домі замовкнуть усі годинники, Герман піде за останнім, остранитовим. Він не повинен торкнутися цього годинника. Його треба заманити в коло. Коли ланцюги схоплять його, читають написи із чотирьох боків труни. Можна іллас-нааром або спільною мовою. Один читець упорається, але це триватиме довше. Щойно труна зачиниться, треба знищити годинник. Способу Аркаріус не записав. Він пише про жінку, яка знає, чим його знищити. Навзаєм вона хотіла його пам’ятну річ. Він відмовився її віддати.'],
    'veil-price': [
      'Вельмира принимает по записи. Одно видение в Чаше Трёх Судеб — 15 серебряных. В чаше можно увидеть ближайшую опасность, вершину своего успеха в далёком будущем или возможную трагедию.\n\nСнятие лёгкого проклятия — 20 серебряных. Среднего — 50 и редкий компонент.\n\nНастои и мази, цена в серебряных. Бодрость — 8, Кошачья Лапа — 10, Сухой Шёпот — 7, Очищение — 12, Тихий Клинок — 7, мазь от лёгкой порчи — 15. Лунная Кровь — 25, Оковы — 15, Серые Глаза — 20, Ложное Дыхание — 18, Крепкий Дух — 22, снадобье против средней порчи — 40.',
      'Вельміра приймає за записом. Одне видіння в Чаші Трьох Доль — 15 срібних. У чаші можна побачити найближчу небезпеку, вершину свого успіху в далекому майбутньому чи можливу трагедію.\n\nЗняття легкого прокляття — 20 срібних. Середнього — 50 і рідкісний складник.\n\nНастої та мазі, ціна у срібних. Бадьорість — 8, Котяча Лапа — 10, Сухий Шепіт — 7, Очищення — 12, Тихий Клинок — 7, мазь від легкого наврочення — 15. Місячна Кров — 25, Пута — 15, Сірі Очі — 20, Оманливий Подих — 18, Міцний Дух — 22, зілля проти середнього наврочення — 40.'],
    'ritual-counter': [
      'Цены в серебряных монетах.\n\nОбычные припасы. Мешочек соли, мелкие кости животных или три восковые свечи — 1. Полынь, пепельная мята, валериана — по 2. Тьмолист, трубка, фляга с крышкой — по 3. Ритуальное полотно — 4.\n\nРедкости. Засушенное сердце или череп мелкого зверя — 5. Зубы мертвеца или соляная эссенция — 6. Освящённая земля или кровь лесной твари — 7. Свечи из жира мертвеца или кровь болотной твари — 8. Освящённые свечи — 9. Человеческий череп — 10. Ритуальная игла — 5, ритуальный клинок — 12.\n\nОсобые товары. Кровь морской твари — 10, горной — 11. Ритуальный перст и лунная соль — по 15, ритуальный обруч — 18, кость великана — 20, прах мёртворождённого в запаянной ампуле — 22, камень крови — 25, Око Тенемха — 27. Сердце Утренней Тени — цена не указана.\n\nНа фолианты, магические свитки и артефакты требуется письменное разрешение Хранителя.',
      'Ціни у срібних монетах.\n\nЗвичайні припаси. Торбинка солі, дрібні тваринні кістки або три воскові свічки — 1. Полин, попеляста м’ята, валеріана — по 2. Темнолист, люлька, фляга з кришкою — по 3. Обрядове полотно — 4.\n\nРідкісні товари. Засушене серце або череп дрібного звіра — 5. Зуби мерця або соляна есенція — 6. Освячена земля або кров лісової потвори — 7. Свічки з жиру мерця або кров болотяної потвори — 8. Освячені свічки — 9. Людський череп — 10. Обрядова голка — 5, обрядовий клинок — 12.\n\nОсобливі товари. Кров морської потвори — 10, гірської — 11. Обрядовий перст і місячна сіль — по 15, обрядовий обруч — 18, кістка велетня — 20, прах мертвонародженого в запаяній ампулі — 22, камінь крові — 25, Око Тінемоху — 27. Серце Ранкової Тіні — ціну не зазначено.\n\nНа фоліанти, магічні сувої та артефакти потрібен письмовий дозвіл Хранителя.'],
    'surf-offer': [
      'В «Хмельном Прибое» скидки на местный самогон и пиво. Первая кружка за наш счёт. Расскажешь смешную историю — нальём две. Ищи столики у самой дороги. Корам.',
      'У «Хмільному Прибої» знижки на місцевий самогон і пиво. Перший кухоль нашим коштом. Розкажеш кумедну історію — наллємо два. Шукай столики при самій дорозі. Корам.'],
    'herb-regimen': [
      'Смесь № 3 принимать за два часа до полуночи, от звона в голове и боли в груди.\n\n«Если приступы повторятся чаще трёх раз за ночь — немедленно прекратить. Возможно, заражение глубже, чем предполагал».\nАркариус',
      'Суміш № 3 приймати за дві години до півночі, від дзвону в голові та болю в грудях.\n\n«Якщо напади повторяться понад тричі за ніч — негайно припинити. Можливо, зараження глибше, ніж я припускав».\nАркаріус'],
    'grenn-book-margins': [
      'На потёртом кожаном переплёте выцвела надпись на незнакомом языке. Томас исписал поля рядом с обещанием вернуть утопленную душу. Для «дара моря» автор ищет живую жертву того же пола и примерно того же возраста, что и погибшая. Часть обряда искажена или пропущена. На этом текст обрывается.',
      'На потертому шкіряному переплеті вицвів напис незнайомою мовою. Томас списав поля біля обіцянки повернути втоплену душу. Для «дару моря» автор шукає живу жертву тієї самої статі й приблизно того самого віку, що й загибла. Частину обряду спотворено або пропущено. На цьому текст обривається.']
  };

  function buildDocuments(snapshot) {
    if (snapshot?.mapKey !== mapKey || !snapshot.map?.document.map) return null;
    const defaults = new Map();
    for (const entry of [...w.ZargotaMorelesyeSeeds, ...w.ZargotaMorelesyeStock.templates,
      ...w.ZargotaMorelesyeBoardPatch.documents, ...w.ZargotaGrubFloorPlans.documents,
      ...w.ZargotaTomasRooms.documents]) {
      defaults.set(entry.key, entry.document || entry);
    }
    const current = new Map(snapshot.state.templates.map(entry => [entry.key, entry.document]));
    const documents = [];
    function knownText(id) {
      const key = doc(id), saved = current.get(key), previous = documentText[id];
      return saved && samePair(saved, defaults.get(key), 'title') &&
        (samePair(saved, defaults.get(key), 'text') ||
        (previous && saved.text === previous[0] && saved.textUk === previous[1]));
    }
    for (const [id, [text, textUk]] of Object.entries(reviewedHandouts)) {
      if (knownText(id)) documents.push({key:doc(id), text, textUk});
    }
    // Show the authentic paperwork at its desk only if that desk still carries
    // the paper in this master's preparation. Never remove a custom reference.
    const hall = snapshot.map.document.map.pins.find(pin => pin.id === 'elder');
    const remove = [];
    for (const [id, floorId, spotId] of [
      ['written-folio-pass','hall-office','keepers-desk'], ['archive-leaf','hall-archive','journal-case']
    ]) {
      const key = doc(id), spot = hall?.plans?.find(floor => floor.id === floorId)?.spots?.find(row => row.id === spotId);
      const ref = hall?.documents?.find(row => rowKey(row) === key);
      if (simpleRow(ref) && knownText(id) && spot?.documents?.some(row => rowKey(row) === key)) remove.push(key);
    }
    if (!documents.length && !remove.length) return null;
    const patch = {format:'zargota-gm-map-patch', version:1, mapKey, documents};
    if (remove.length) patch.removeReferences = [{from:'elder',group:'documents',keys:remove}];
    return patch;
  }
  // The wall crosses the northern road on the author's map. Beyond it the fog
  // hides the path; the clearing and hill are approximate anchors for the GM.
  const approachPlaces = [
    {
      id:'lighthouse-gate', x:.623, y:.397, name:'Ворота к маяку', nameUk:'Ворота до маяка',
      image:'images/maps/morelesye-palisade-gate-panorama.webp',
      description:'Между деревней и частоколом лес вырублен. У ворот горят два факела. За створками брёвна огибают небольшой двор, а дальше дорогу закрывает серая стена тумана.',
      descriptionUk:'Між селом і частоколом ліс вирубано. Біля воріт горять два смолоскипи. За стулками колоди огинають невелике подвір’я, а далі дорогу закриває сіра стіна туману.',
      cues:{
        sound:'Ветер свистит между кольями.', soundUk:'Вітер свистить між палями.',
        scent:'Дым факелов, смола свежих брёвен.', scentUk:'Дим смолоскипів, смола свіжих колод.',
        sight:'Во вспышках огня блестят мокрые доспехи.', sightUk:'У спалахах вогню поблискують мокрі обладунки.',
        touch:'Холодная морось на лице.', touchUk:'Холодна мряка на обличчі.',
        social:'Ночью патруль проходит каждый час. В 23:30 меняется караул. При долгом наблюдении видно, как стражники что-то проносят за стену.',
        socialUk:'Уночі патруль проходить щогодини. О 23:30 змінюється варта. Якщо спостерігати довше, видно, як вартові щось проносять за стіну.'
      }
    },
    {
      id:'fog-beyond-wall', x:.59, y:.32, name:'Поле за частоколом', nameUk:'Поле за частоколом',
      image:'images/maps/morelesye-beyond-wall-fog.webp',
      description:'Под ногами ровная земля, трава и редкий кустарник. Горизонт пропал. Видно лишь на три метра. Стоит спутнику отойти ещё на шаг, и в молочной пелене теряется даже его силуэт.',
      descriptionUk:'Під ногами рівна земля, трава й поодинокі кущі. Обрій зник. Видно лише на три метри. Щойно супутник відступає ще на крок, у молочній імлі губиться навіть його силует.',
      cues:{
        sound:'Шорох травы выдаёт шаг спутника.', soundUk:'Шурхіт трави видає крок супутника.',
        scent:'Сырость, местами резкий запах гнили.', scentUk:'Вогкість, місцями різкий запах гнилизни.',
        sight:'В тёмном пятне на траве — лоскут рваной ткани.', sightUk:'У темній плямі на траві — клапоть подертої тканини.'
      }
    },
    {
      id:'fir-rise', x:.52, y:.22, name:'Еловый пригорок', nameUk:'Ялиновий пагорб',
      image:'images/maps/morelesye-fir-rise.webp',
      description:'За старой поляной тракт поднимается между елями. Здесь стихает ветер. Туман стелется у корней, а за мокрыми стволами тесно переплелись ветви лиственных деревьев.',
      descriptionUk:'За старою галявиною тракт підіймається поміж ялинами. Тут вщухає вітер. Туман стелиться біля коріння, а за мокрими стовбурами тісно переплелося гілля листяних дерев.',
      cues:{
        sound:'В чаще изредка щёлкают ветки.', soundUk:'У хащі зрідка потріскують гілки.',
        scent:'Сырая хвоя и прелая листва.', scentUk:'Вогка хвоя і пріле листя.',
        sight:'Белые струйки тумана огибают корни.', sightUk:'Білі пасма туману огинають коріння.',
        touch:'Мох пружинит под ногой.', touchUk:'Мох пружинить під ногою.'
      }
    }
  ];
  const approachSteps = [
    {
      id:'lighthouse-road', pinId:'lighthouse-gate', name:'Ворота к маяку', nameUk:'Ворота до маяка',
      description:'Если отряд принял поручение, Берегозор с двумя воинами провожает героев до ворот и велит открыть створки. Тем, кто пришёл самостоятельно, караул преграждает дорогу. Ночью патруль проходит каждый час, смена в 23:30. При наблюдении можно заметить, как стражники что-то проносят за стену.',
      descriptionUk:'Якщо загін прийняв доручення, Берегозор із двома воїнами проводить героїв до воріт і наказує відчинити стулки. Тим, хто прийшов самостійно, варта заступає дорогу. Уночі патруль проходить щогодини, зміна о 23:30. Спостерігаючи, можна помітити, як вартові щось проносять за стіну.'
    },
    {
      id:'enter-fog', pinId:'fog-beyond-wall', name:'Первые шаги в тумане', nameUk:'Перші кроки в тумані',
      description:'Видимость до трёх метров. Спросите, как герои держат связь. Если кто-то изучает туман, успешная проверка Магии или Восприятия (Сл 13–15) выдаёт слабый, устойчивый магический фон. Источник где-то ближе к маяку — пока лишь догадка.',
      descriptionUk:'Видимість до трьох метрів. Спитайте, як герої тримають зв’язок. Якщо хтось досліджує туман, успішна перевірка Магії або Сприйняття (Ск 13–15) виявляє слабке, стійке магічне тло. Джерело десь ближче до маяка — поки лише здогад.'
    },
    {
      id:'fir-rise', pinId:'fir-rise', name:'Где стихает ветер', nameUk:'Де вщухає вітер',
      description:'Если отряд держится тракта, за старой поляной покажутся ели. На пригорке ветер стихает. По словам Хранителя, следующая примета на пути к маяку — прибрежные скалы, где прежде устраивали пиры.',
      descriptionUk:'Якщо загін тримається тракту, за старою галявиною покажуться ялини. На пагорбі вітер вщухає. За словами Хранителя, наступна прикмета на шляху до маяка — прибережні скелі, де колись влаштовували бенкети.'
    },
    {
      id:'reach-lighthouse', pinId:'lighthouse', name:'У подножия маяка', nameUk:'Біля підніжжя маяка',
      description:'Если герои добрались до скал и поднялись к башне, дайте им выбрать, с чего начать осмотр. В досье мастера указано, кого наёмники держат внутри.',
      descriptionUk:'Якщо герої дісталися скель і піднялися до вежі, дайте їм обрати, з чого почати огляд. У досьє майстра вказано, кого найманці тримають усередині.'
    }
  ];

  function buildLighthouseApproach(snapshot) {
    const paper = snapshot?.map?.document, map = paper?.map;
    if (snapshot?.mapKey !== mapKey || !map || (map.image || paper.image) !== 'images/maps/morelesye-author.png') return null;
    const pins = new Map(map.pins.map(pin => [pin.id, pin]));
    const tower = pins.get('lighthouse');
    if (!tower) return null;
    const places = approachPlaces.filter(pin => !pins.has(pin.id));
    const south = pins.get('south-road');
    const originalPins = w.ZargotaMorelesyeSeeds.find(entry => entry.key === mapKey).document.map.pins;
    if (south) {
      const changes = {id:south.id};
      if (south.image === 'images/maps/morelesye-south-road-scene.webp') changes.image = 'images/maps/morelesye-southern-gate-panorama.webp';
      const previous = descriptions[south.id];
      if ((south.description === previous[0] && south.descriptionUk === previous[1]) ||
          samePair(south, originalPins.find(pin => pin.id === south.id), 'description')) {
        changes.description = 'С дороги видно море по обе стороны песчаной косы. У въезда в Морелесье две деревянные вышки, на каждой стоит лучник. По сторонам от ворот свежие колья пока перемежаются с просветами. За воротами улица ведёт к обелиску.';
        changes.descriptionUk = 'З дороги видно море обабіч піщаної коси. При в’їзді до Морелісся дві дерев’яні вежі, на кожній стоїть лучник. Обабіч брами між рядами свіжих паль ще зяють прогалини. За брамою вулиця веде до обеліска.';
      }
      if (Object.keys(changes).length > 1) places.push(changes);
    }
    const originalTower = originalPins.find(pin => pin.id === tower.id);
    if (samePair(tower, formerLighthouseText, 'description') || samePair(tower, originalTower, 'description')) {
      places.push({id:tower.id,
        description:'У края прибрежных скал поднимается башня. Снизу доносится прибой. Слабый огонь наверху то проступает, то снова тонет в тумане.',
        descriptionUk:'На краю прибережних скель здіймається вежа. Знизу долинає прибій. Слабкий вогонь нагорі то проступає, то знову тоне в тумані.'});
    }
    const packet = {format:'zargota-gm-map-patch', version:1, mapKey, places};
    const original = w.ZargotaTownHall?.map.quests.find(q => q.id === 'morelesye-lighthouse-inquiry');
    const route = original && map.quests?.find(q => q.id === original.id);
    // Only extend the published itinerary. A reordered, shortened, renamed or
    // otherwise rewritten route remains playable exactly as its owner saved it.
    const stockRoute = route && samePair(route, original, 'name') && route.steps.length === original.steps.length &&
      route.steps.every((step, i) => {
        const source = original.steps[i];
        return step.id === source.id && step.pinId === source.pinId && step.floorId === source.floorId &&
          step.spotId === source.spotId && samePair(step, source, 'name') && samePair(step, source, 'description');
      });
    if (stockRoute && approachPlaces.every(place => !pins.has(place.id) || samePair(pins.get(place.id), place, 'name'))) {
      packet.map = {quests:[{id:original.id, steps:approachSteps}]};
    }
    return places.length || packet.map ? packet : null;
  }
  w.ZargotaMorelesyeReconciliation={build, buildDocuments, buildPlaces, buildLighthouseApproach};
})(window);
