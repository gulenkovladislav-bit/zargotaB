// Sensory staging for the GM. Geography: images/maps/morelesye-author.png.
// Portrait and scene references: GLOBAL_LORE.md, prep.morelesye.field-guide.
(function (w) {
  'use strict';
  const cues = {
    'south-road': {
      sight: ['За частоколом пней белеет полоска моря.', 'За частоколом пнів біліє смужка моря.']
    },
    docks: {
      sight: ['Чешуя блестит на чаше весов. У пустых телег мокрые оглобли.', 'Луска блищить на шальці терезів. У порожніх возів мокрі голоблі.'],
      touch: ['Нижняя ступенька скользкая от прилива.', 'Нижня сходинка слизька від припливу.']
    },
    shipyard: {
      scent: ['Сырая дубовая стружка, горячий дёготь.', 'Сира дубова стружка, гарячий дьоготь.']
    },
    forge: {
      scent: ['Угольный дым и пар от закалки.', 'Вугільний дим і пара від гартування.'],
      sight: ['На краю наковальни остывает ряд корабельных гвоздей.', 'На краю ковадла вистигає ряд корабельних цвяхів.']
    },
    elder: {
      scent: ['У дверей пахнет мокрой шерстью, у стола — сургучом.', 'Коло дверей пахне мокрою вовною, біля столу — сургучем.']
    },
    shop: {
      sound: ['За прилавком стеклянная пробка звякает о горлышко.', 'За прилавком скляний корок дзенькає об шийку пляшки.']
    },
    tavern: {
      sight: ['На столе семь мокрых колец. Корам ставит рядом ещё одну кружку.', 'На столі сім мокрих кілець. Корам ставить поруч ще один кухоль.']
    },
    'cursed-house': {
      scent: ['За ставней — машинное масло и отсыревшие опилки.', 'За віконницею — машинна олива й вогка тирса.']
    },
    graveyard: {
      scent: ['Солёная трава, земля на лопате.', 'Солона трава, земля на лопаті.'],
      sight: ['У стёртых надгробий дождь собрался в бороздках букв.', 'На стертих надгробках у борозенках літер зібралася дощова вода.']
    },
    seer: {
      sight: ['Вода в чаше ловит узкую полоску света из двери.', 'Вода в чаші ловить вузьку смугу світла з дверей.']
    },
    inn: {
      sight: ['В проезде светло от двора; за воротами видны стойла.', 'Проїзд освітлює світло з подвір’я. За ворітьми видно стійла.']
    },
    stable: {
      sight: ['На попоне высыхают тёмные отпечатки ладоней.', 'На попоні сохнуть темні відбитки долонь.'],
      touch: ['Снаружи пряжка холодная, под ремнём ещё тепло.', 'Пряжка ззовні холодна, під ременем іще тепло.']
    },
    logging: {
      sight: ['На срезах свежих пней проступают капли смолы.', 'На свіжих зрізах пнів виступають краплі смоли.']
    },
    lighthouse: {
      scent: ['Соль, мокрый камень, копоть светильни.', 'Сіль, мокрий камінь, кіптява від світильника.']
    },
    'fish-market': {
      sound: ['Гири стукаются о чашу. За спиной шлёпает хвостом рыба.', 'Гирі стукають об шальку. За спиною хлюпає хвостом риба.'],
      sight: ['Под прилавком стекает талая вода с серебряными чешуйками.', 'З-під прилавка стікає тала вода зі сріблястими лусочками.']
    },
    obelisk: {
      sound: ['Слева перекликаются рыбаки. Справа поскрипывает вывеска лавки.', 'Ліворуч перегукуються рибалки. Праворуч поскрипує вивіска крамниці.'],
      scent: ['С берега тянет рыбой и дымком жаровни.', 'З берега тягне рибою й димком жаровні.'],
      touch: ['Камень сухой под ладонью лишь с подветренной стороны.', 'Камінь під долонею сухий лише з підвітряного боку.']
    },
    'feana-shore': {
      sound: ['Вода подмывает берег; в соседней хижине хлопает ставня.', 'Вода підмиває берег. У сусідній хатині ляскає віконниця.'],
      scent: ['Чистое бельё, мыло на влажном полотенце.', 'Чиста білизна, мило на вологому рушнику.']
    },
    'tomas-house': {
      sight: ['У зеркала фарфоровая кукла. Через щёку бежит тонкая трещинка.', 'Біля дзеркала порцелянова лялька. Через щоку тягнеться тонка тріщина.'],
      sound: ['Из кухни доносится стук ложечки о край чашки.', 'З кухні долинає стукіт ложечки об край чашки.']
    },
    'pellosh-yard': {
      scent: ['Свежий дуб, льняное масло с промасленной тряпки.', 'Свіжий дуб, лляна олія з промащеної ганчірки.'],
      sight: ['На одной доске ещё видна меловая черта для распила.', 'На одній дошці ще видно крейдяну риску для розпилу.']
    }
  };

  // Precision anchors are on pictured structures. Unlabelled sites are GM staging.
  const anchors = {
    forge: [.5236,.56755,1205,1016],
    'fish-market': [.51,.658667,1122,1170],
    'feana-shore': [.532,.629333,1151,1114],
    obelisk: [.638,.602667,1458,974]
  };
  const sceneArt = new Set(Object.keys(cues).filter(id => !['shop','tavern','lighthouse'].includes(id)));
  const portraits = new Set(['koram','ostarkh','kazemir','shopkeeper','tomel','gerdlin','feana','tomas','pellosh']);

  w.ZargotaUpdateTavernCue = function(list){
    const map=list.find(entry=>entry.key==='document:morelesye-lighthouse-v1')?.document?.map;
    const saved=map?.pins?.find(pin=>pin.id==='tavern')?.cues;
    if(!saved)return false;
    let changed=false;
    for(const [key,previous,next] of [
      ['sight','Семь мокрых следов от кружек; Корам уже ставит восьмую.',cues.tavern.sight[0]],
      ['sightUk','Сім мокрих слідів від кухлів. Корам уже ставить восьмий.',cues.tavern.sight[1]]
    ]){
      if(saved[key]===previous){saved[key]=next;changed=true}
    }
    return changed;
  };

  w.ZargotaFillMorelesyeFieldGuide = function (list) {
    const map = list.find(entry => entry.key === 'document:morelesye-lighthouse-v1')?.document?.map;
    const hall = map?.pins?.find(pin => pin.id === 'elder');
    if (hall) {
      const key = 'person:morelesye-keeper';
      const portrait = 'images/npcs/beregozor-garda.jpg';
      if (!list.some(entry => entry.key === key)) {
        const ability = {
          name:'Берегозор Гарда', nameUk:'Берегозор Гарда',
          relation:'Хранитель маяка', relationUk:'Хранитель маяка',
          lastKnownPlace:'Дом Хранителя', lastKnownPlaceUk:'Дім Хранителя',
          description:'Принимает просителей в ратуше. К нему приходят за разрешением пройти к маяку.',
          descriptionUk:'Приймає прохачів у ратуші. До нього приходять по дозвіл пройти до маяка.',
          iconAsset:portrait
        };
        list.push({key, _special:'person', ability, label:ability.name, labelUk:ability.nameUk,
          description:ability.description, descriptionUk:ability.descriptionUk, iconPath:portrait});
      }
      hall.people = hall.people || [];
      if (!hall.people.some(row => (row.key || row) === key)) hall.people.unshift({key});
    }
    for (const pin of map?.pins || []) {
      if (!Object.hasOwn(cues, pin.id)) continue;
      pin.cues = pin.cues || {};
      for (const [sense, [ru, uk]] of Object.entries(cues[pin.id])) {
        if (!(sense in pin.cues) && !(sense+'Uk' in pin.cues)) {
          pin.cues[sense] = ru;
          pin.cues[sense+'Uk'] = uk;
        }
      }
      if (sceneArt.has(pin.id) && !pin.image) pin.image = 'images/maps/morelesye-'+pin.id+'-scene.webp';
      const anchor = anchors[pin.id];
      if (anchor && pin.x === anchor[0] && pin.y === anchor[1]) {
        pin.x = anchor[2] / 2309;
        pin.y = anchor[3] / 1732;
      }
    }
    for (const entry of list) {
      if (entry._special !== 'person' || !entry.key.startsWith('person:morelesye-') || !entry.ability) continue;
      const id = entry.key.slice('person:morelesye-'.length);
      if (!portraits.has(id)) continue;
      const image = entry.iconPath || entry.ability.iconAsset || 'images/npcs/morelesye-'+id+'-oil.webp';
      if (!entry.iconPath) entry.iconPath = image;
      if (!entry.ability.iconAsset) entry.ability.iconAsset = image;
    }
  };
})(window);
