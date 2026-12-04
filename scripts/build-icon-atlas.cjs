/* Review-only catalog; does not change game registries or character data. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'docs/art-references/icon-atlas-20261204');
const groups = [];
function group(id, ru, uk, base, rows, ext='png', legacy=false) {
  const icons = rows.trim().split('\n').filter(Boolean).map(row => {
    const [key,ru,uk] = row.split('|');
    return {key,ru,uk,path:`${base}/${key}.${ext}`};
  });
  groups.push({id,ru,uk,legacy,icons});
}
const approved=JSON.parse(fs.readFileSync(path.join(root,'images/ui/brush-v2/manifest.json'))).icons;
for (const [id,ru,uk] of [['actions','Действия','Дії'],['categories','Типы воздействия','Типи впливу'],['bonuses','Возможные обозначения бонусов','Можливі позначення бонусів']]) {
  const prefix=id==='bonuses'?'bonuses/':id+'/';
  const icons=approved.filter(i=>i.key.startsWith(prefix)).map(({key,ru,uk,path})=>({key,ru,uk,path}));
  groups.push({id,ru,uk,icons});
}
// Keep the atlas label concise; this does not rename a game category.
const support=groups.flatMap(g=>g.icons).find(i=>i.key==='categories/support');
if(support){support.ru='Поддержка';support.uk='Підтримка';}
group('sources','Источники способностей','Джерела здібностей','images/ui/mobile-skills',`
source-personal-v1|Личный навык|Особиста навичка
source-traits-v2|Черта|Риса
source-mastery-v1|Мастерство|Майстерність
source-folio-v2|Фолиант|Фоліант
source-codex-v2|Боевой кодекс|Бойовий кодекс
source-ritual-v2|Обряд|Обряд`);
group('stats','Характеристики','Характеристики','images/ui/stats',`
hp|Здоровье|Здоров’я
armor|Защита|Захист
initiative|Инициатива|Ініціатива
speed|Скорость|Швидкість
str|Сила|Сила
dex|Ловкость|Спритність
int|Интеллект|Інтелект
cha|Харизма|Харизма
per|Восприятие|Сприйняття
con|Выносливость|Витривалість`);
group('damage','Типы урона','Типи шкоди','images/ui/catalog/damage',`
pierce|Колющий|Колючий
slash|Рубящий|Рубальний
blunt|Дробящий|Дробильний
fire|Огонь|Вогонь
cold|Холод|Холод
elec|Электричество|Електрика
poison|Яд|Отрута
acid|Кислота|Кислота
necro|Некротический|Некротичний
holy|Святой|Святий
radiant|Лучевой|Променевий
psych|Психический|Психічний
chaos|Хаос|Хаос
sound|Звук|Звук`);
const states=`stun|Оглушение|Оглушення
burn|Горение|Горіння
poison|Отравление|Отруєння
freeze|Заморозка|Замороження
fear|Страх|Страх
blind|Ослепление|Осліплення
prone|Опрокидывание|Збиття з ніг
bleed|Кровотечение|Кровотеча
silence|Безмолвие|Мовчання
anchor|Якорь|Якір
charm|Очарование|Зачарування
dominate|Подчинение|Підкорення
paralyze|Паралич|Параліч
restrain|Обездвиживание|Знерухомлення
slow|Замедление|Уповільнення
curse|Проклятие|Прокляття
exhausted|Истощение|Виснаження
invisible|Невидимость|Невидимість
regen|Регенерация|Регенерація
shield|Щит|Щит
rage|Ярость|Лють
fly|Полёт|Політ
confusion|Замешательство|Збентеження
dead|Смерть|Смерть`;
groups.push({id:'states',ru:'Состояния',uk:'Стани',icons:states.split('\n').map((row,n)=>{const[key,ru,uk]=row.split('|');return{key,ru,uk,path:'images/vtt-ui/status-icons-atlas-v1.png',sprite:[n%6,Math.floor(n/6)]};})});
group('resources','Вдохновение и состояния героя','Натхнення та стани героя','images/ui/character-mobile',`
inspiration-candle-v1|Вдохновение · свеча|Натхнення · свічка
exhaustion-traveller-v1|Истощение · путник|Виснаження · мандрівник
status-poison-v1|Отравление|Отруєння
status-shield-v1|Защитный эффект|Захисний ефект`);
group('types','Типы существ','Типи істот','images/ui/bestiary/types/mini',`
beast|Зверь|Звір
plant|Растение|Рослина
undead|Нежить|Нежить
construct|Конструкт|Конструкт
humanoid|Гуманоид|Гуманоїд
demon|Демон|Демон
elemental|Элементаль|Елементаль
dragon|Дракон|Дракон
aberration|Аберрация|Аберація
cursed|Проклятый|Проклятий
other|Другое|Інше`);
group('threats','Масштаб угрозы','Масштаб загрози','images/ui/bestiary/threats',`
personal|Личная угроза|Особиста загроза
group|Угроза группе|Загроза групі
platoon|Угроза взводу|Загроза взводу
settlement|Угроза поселению|Загроза поселенню
city|Угроза городу|Загроза місту
region|Угроза региону|Загроза регіону`);
group('creature-stats','Параметры существа','Параметри істоти','images/ui/bestiary',`level|Уровень|Рівень
size|Размер|Розмір`);
for(const [key,ru,uk] of [['world','Мировая слава','Світова слава'],['zargota','Слава в Зарготе','Слава в Зарготі']]){
  group('fame-'+key,ru,uk,'images/ui/character-mobile/fame-v3',Array.from({length:8},(_,i)=>`fame-${key}-stage-${i+1}-v3|Ступень ${i+1}|Ступінь ${i+1}`).join('\n'));
}
group('time','Время суток','Час доби','images/ui/time-phases',`
deep-night|Глубокая ночь|Глибока ніч
predawn|Перед рассветом|Перед світанком
dawn|Рассвет|Світанок
morning|Утро|Ранок
noon|Полдень|Полудень
day|День|День
sunset|Закат|Захід сонця
evening|Вечер|Вечір`);
group('table','Инструменты стола','Інструменти столу','images/vtt-icons',`
measure|Измерение|Вимірювання
boot-print|След|Слід
dice|Кости|Кості
journal|Журнал|Журнал
movement|Перемещение|Переміщення
abilities|Способности|Здібності
health|Здоровье|Здоров’я
inventory|Инвентарь|Інвентар
actions|Действия|Дії`);
group('families','Группы эффектов на столе','Групи ефектів на столі','images/vtt-effects/status-v2',`debuff|Ослабление|Послаблення
control|Контроль|Контроль
dot|Периодический урон|Періодична шкода
buff|Усиление|Посилення`);
group('injuries','Травмы','Травми','images/vtt-injuries',`
broken-arm|Перелом руки|Перелом руки
trembling-fingers|Дрожащие пальцы|Тремтіння пальців
broken-nose|Сломанный нос|Зламаний ніс
damaged-eye|Повреждение глаза|Пошкодження ока
partial-arm-paralysis|Частичный паралич руки|Частковий параліч руки
magic-rejection|Магическое отторжение|Магічне відторгнення
mental-fracture|Психологическая трещина|Психологічна тріщина
pierced-thigh|Пробитое бедро|Пробите стегно
chronic-dyspnea|Хроническая одышка|Хронічна задишка
lost-eye|Потеря глаза|Втрата ока
neck-sprain|Вывих шеи|Вивих шиї
spine-trauma|Повреждение позвоночника|Пошкодження хребта
dislocated-shoulder|Вывих плеча|Вивих плеча
arm-amputation|Ампутация руки|Ампутація руки
leg-amputation|Ампутация ноги|Ампутація ноги
skull-crack|Трещина черепа|Тріщина черепа
kidney-trauma|Повреждение почек|Пошкодження нирок
open-wound|Открытая рана|Відкрита рана
ear-trauma|Повреждение уха|Пошкодження вуха
muscle-tear|Разрыв мышцы|Розрив м’яза`);
group('gear','Снаряжение · общие значки','Спорядження · загальні значки','images/ui/item-icons',`
amulet|Амулет|Амулет
armor|Доспех|Обладунок
arrows|Стрелы|Стріли
axe|Топор|Сокира
backpack|Рюкзак|Рюкзак
bandage|Повязка|Пов’язка
bolas|Болас|Болас
bomb|Бомба|Бомба
boots|Обувь|Взуття
bow|Лук|Лук
bracer|Наруч|Наруч
candle|Свеча|Свічка
chain|Цепь|Ланцюг
cloak|Плащ|Плащ
coin-pouch|Кошель|Гаманець
crossbow|Арбалет|Арбалет
crowbar|Лом|Лом
dagger|Кинжал|Кинджал
drum|Барабан|Барабан
flute|Флейта|Флейта
gemstone|Самоцвет|Самоцвіт
gloves|Перчатки|Рукавички
hammer|Молот|Молот
helmet|Шлем|Шолом
herbs|Травы|Трави
hook|Крюк|Гак
instrument|Инструмент|Інструмент
key|Ключ|Ключ
lantern|Фонарь|Ліхтар
magic-crystal|Магический кристалл|Магічний кристал
map-case|Футляр для карт|Футляр для мап
mask|Маска|Маска
material-pouch|Сумка материалов|Торбинка матеріалів
meal-pack|Готовая еда|Готова їжа
net|Сеть|Сітка
pickaxe|Кирка|Кирка
potion|Зелье|Зілля
rations|Провизия|Провізія
ring|Кольцо|Перстень
rope|Верёвка|Мотузка
scroll|Свиток|Сувій
shield|Щит|Щит
spear|Копьё|Спис
spellbook|Книга заклинаний|Книга заклять
staff|Посох|Посох
sword|Меч|Меч
tinderbox|Огниво|Кресало
toolkit|Набор инструментов|Набір інструментів
vial|Склянка|Склянка
wand|Жезл|Жезл
waterskin|Бурдюк|Бурдюк
weapon-oil|Масло для оружия|Олія для зброї
whistle|Свисток|Свисток`);
group('sheet-nav','Разделы листа','Розділи аркуша','images/ui/character-mobile',`stats-survival-v1|Обзор|Огляд
skills-survival-v1|Способности|Здібності
inventory-survival-v1|Вещи|Речі
lore-survival-v1|Лор|Лор`);
group('menu','Главное меню','Головне меню','images/ui/main-menu',`arena|Арена|Арена
bestiary|Бестиарий|Бестіарій
catalog|Каталог|Каталог
characters|Персонажи|Персонажі
manual|Руководство|Посібник
world|Мир|Світ`);
group('arena','Арена и торговля','Арена й торгівля','images/ui/arena-shop',`arena|Арена|Арена
armory|Арсенал|Арсенал
battle|Бой|Бій
economy|Экономика|Економіка
showcase|Витрина|Вітрина
statuses|Состояния|Стани
trade|Торговля|Торгівля`,'webp');
const oldEffects=groups.find(g=>g.id==='categories');
groups.push({id:'old-effects',ru:'Типы воздействия · прежние рисунки',uk:'Типи впливу · попередні малюнки',legacy:true,icons:oldEffects.icons.map(i=>({...i,path:i.path.replace('brush-v2','catalog')}))});
group('old-combat','Боевые обозначения · прежний набор','Бойові позначення · попередній набір','images/ui/combat-generated',`folio|Фолиант|Фоліант
codex|Кодекс|Кодекс
ritual|Обряд|Обряд
innate|Врождённое|Вроджене
movement|Движение|Рух
inventory|Инвентарь|Інвентар
long-action|Длинное действие|Довга дія
short-action|Короткое действие|Коротка дія
free-action|Свободное действие|Вільна дія
prepare|Подготовка действия|Підготовка дії
world-clock|Мировое время|Світовий час
round-counter|Раунд|Раунд
turn-marker|Ход|Хід`,'png',true);
group('old-resources','Другие версии ресурсов и славы','Інші версії ресурсів і слави','images/ui/character-mobile',`inspiration-v1|Вдохновение · v1|Натхнення · v1
exhaustion-v1|Истощение · v1|Виснаження · v1
exhaustion-v2|Истощение · v2|Виснаження · v2
fame-world-v2|Мировая слава · v2|Світова слава · v2
fame-zargota-v2|Слава в Зарготе · v2|Слава в Зарготі · v2`,'png',true);
const types=groups.find(g=>g.id==='types');
groups.push({id:'large-types',ru:'Типы существ · крупные рисунки',uk:'Типи істот · великі малюнки',legacy:true,icons:types.icons.map(i=>({...i,path:i.path.replace('/mini/','/large/')}))});
group('coins','Монеты','Монети','images/ui/coins',`copper|Медь|Мідь
silver|Серебро|Срібло
gold|Золото|Золото
platinum|Платина|Платина`,'webp');
group('old-trait','Черта · прежний рисунок','Риса · попередній малюнок','images/ui/mobile-skills','source-traits-v1|Черта · v1|Риса · v1','png',true);
const missing=groups.flatMap(g=>g.icons).filter(i=>!fs.existsSync(path.join(root,i.path)));
if(missing.length)throw new Error('Missing assets: '+missing.map(i=>i.path).join(', '));
if(approved.length!==groups.slice(0,3).flatMap(g=>g.icons).length)throw new Error('Approved set is incomplete');
fs.mkdirSync(out,{recursive:true});
const data={date:'2026-12-04',groups};
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(data,null,2)+'\n');
const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Заргота · Атлас иконок / Атлас іконок</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111211;color:#e3e1db;font:15px system-ui,sans-serif}header,main,footer{max-width:1440px;margin:auto;padding:30px 38px}h1{font:38px Georgia,serif;margin:0 0 8px}p{color:#aaa9a3;line-height:1.6;margin:8px 0}button,input,select{font:inherit;color:inherit;background:#20221f;border:1px solid #45483f;border-radius:7px;padding:10px 13px}select{max-width:100%;width:330px}button{cursor:pointer}button[aria-pressed=true]{background:#41473a}nav{display:flex;gap:9px;flex-wrap:wrap;margin-top:22px}input{flex:1;min-width:180px}h2{font:27px Georgia,serif;margin:0 0 7px}.uk{display:block;color:#8f9489;font:12px system-ui;line-height:1.4;margin-top:5px}h2 .uk{font-size:14px}.section-head{display:flex;justify-content:space-between;align-items:start;margin-bottom:20px}.count{color:#8f9489}section{margin:0 0 46px;break-inside:avoid}.grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}article{background:linear-gradient(145deg,#1c1e1b,#161815);border:1px solid #30332c;border-radius:8px;text-align:center;min-height:193px;padding:15px 8px 13px}figure{margin:0 auto 12px;width:100px;height:100px;display:flex;align-items:center;justify-content:center}figure img{max-width:100%;max-height:100%;object-fit:contain}body.mono figure{filter:grayscale(1)}.sprite{width:100%;height:100%;background-size:600% 400%;background-repeat:no-repeat}b{font-weight:500;line-height:1.35;display:block}code{font-size:10px;color:#62695d;display:block;margin-top:8px;overflow-wrap:anywhere}a{color:#b6c5a4}.empty{padding:30px}body.capture header{padding-bottom:15px}body.capture nav,body.capture footer,body.capture code{display:none}body.capture main{padding-top:10px}body.capture article{min-height:185px}body.capture section{margin-bottom:28px}[hidden]{display:none!important}@media(max-width:850px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}header,main,footer{padding:22px 16px}h1{font-size:30px}}@media(max-width:420px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media print{nav{display:none}.grid{grid-template-columns:repeat(6,minmax(0,1fr))}}
</style><body class="mono"><header><h1>Заргота · Атлас иконок</h1><p>Заргота · Атлас іконок</p><p id="intro">Существующие игровые обозначения с подписями. Типы воздействия — только названия.<br><span class="uk">Наявні ігрові позначення з підписами. Типи впливу — лише назви.</span></p><nav><input id="search" aria-label="Поиск / Пошук" placeholder="Поиск / Пошук…"><select id="group" aria-label="Группа / Група"><option value="">Все группы / Усі групи</option></select><button id="mono" aria-pressed="true">Бесцветно / Безбарвно</button><button id="legacy" aria-pressed="true">Все версии / Усі версії</button></nav><p id="total" aria-live="polite"></p></header><main></main><footer><p>Обзор игровых символов, не каталог всех иллюстраций: портреты, сцены, личные предметы и рисунки отдельных заклинаний сюда не входят. Форматные дубликаты PNG/WebP показаны один раз. Наличие файла не означает, что он используется на каждом экране.</p><p class="uk">Огляд ігрових символів, не каталог усіх ілюстрацій: портрети, сцени, особисті предмети й малюнки окремих заклять сюди не входять. Форматні дублікати PNG/WebP показано один раз. Наявність файлу не означає його використання на кожному екрані.</p><p>Для обсуждения: «Хаос» + «Развитие способности». Связь с путём и механика пока не утверждены.<span class="uk">Для обговорення: «Хаос» + «Розвиток здібності». Зв’язок зі шляхом і механіку ще не затверджено.</span></p><a href="manifest.json">Список исходников / Перелік джерел</a></footer>
<script>const DATA=${JSON.stringify(data).replace(/</g,'\\u003c')};
const $=s=>document.querySelector(s),main=$('main'),selector=$('#group');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params=new URLSearchParams(location.search),only=params.get('groups')?.split(',');
if(params.has('capture')){document.body.classList.add('capture');if(params.get('title'))$('h1').textContent=params.get('title');$('#intro').hidden=true;}
DATA.groups.forEach(g=>{const o=document.createElement('option');o.value=g.id;o.textContent=g.ru+' / '+g.uk;selector.append(o);});
let mono=true,legacy=true;
function render(){let count=0;const q=$('#search').value.trim().toLocaleLowerCase();main.innerHTML=DATA.groups.filter(g=>(!only||only.includes(g.id))&&(!selector.value||g.id===selector.value)&&(legacy||!g.legacy)).map(g=>{const icons=g.icons.filter(i=>[g.ru,g.uk,i.ru,i.uk,i.key].join(' ').toLocaleLowerCase().includes(q));count+=icons.length;if(!icons.length)return '';return '<section id="'+g.id+'"><div class="section-head"><h2>'+esc(g.ru)+'<span class="uk">'+esc(g.uk)+'</span></h2><span class="count">'+icons.length+'</span></div><div class="grid">'+icons.map(i=>'<article title="'+esc(i.path)+'"><figure>'+(i.sprite?'<span class="sprite" role="img" aria-label="'+esc(i.ru)+'" style="background-image:url(../../../'+i.path+');background-position:'+i.sprite[0]*20+'% '+i.sprite[1]*100/3+'%"></span>':'<img src="../../../'+i.path+'" alt="'+esc(i.ru)+'">')+'</figure><b>'+esc(i.ru)+'</b><span class="uk">'+esc(i.uk)+'</span><code>'+esc(i.key)+'</code></article>').join('')+'</div></section>';}).join('');$('#total').textContent=count+' иконок / іконок';if(!count)main.innerHTML='<p class="empty">Ничего не найдено / Нічого не знайдено</p>';}
$('#search').addEventListener('input',render);selector.addEventListener('change',render);$('#mono').onclick=()=>{mono=!mono;document.body.classList.toggle('mono',mono);$('#mono').setAttribute('aria-pressed',mono);};$('#legacy').onclick=()=>{legacy=!legacy;$('#legacy').setAttribute('aria-pressed',legacy);render();};render();</script></body></html>`;
fs.writeFileSync(path.join(out,'index.html'),html);
console.log(JSON.stringify({groups:groups.length,icons:groups.reduce((n,g)=>n+g.icons.length,0),output:out}));
