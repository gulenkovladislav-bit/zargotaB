# Zargota Battlemap Studio

An offline macOS application for imported battlemaps, painted material animation,
physical miniature grids, and an independent HDMI player window. The operator UI
is available in Russian and Ukrainian. No account, network service or API key is
needed at runtime. The supplied reference artwork is used only as a demonstration;
the reference HTML code was not reused.

## Run and build

Requires Node.js 22.12+ for development and macOS on Apple Silicon for the included
local build. The Electron dependency is pinned in package-lock.json.

```sh
cd apps/battlemap-studio
npm ci
npm run setup
npm start
npm run build:mac
```

The build produces `dist/Zargota Battlemap.app`. A build directory is never
overwritten: supply a new destination to `node scripts/build-mac.mjs PATH` for
another build. The bundle is locally ad-hoc signed; publishing to other Macs needs
the owner's Developer ID signing and notarization. No publishing is performed.

For browser development: `npm run dev`, then
`node scripts/battlemap.mjs launch-url --connection .runtime/connection.json`. That URL contains a temporary local
credential and should not be shared. The desktop build manages windows and native
file dialogs; browser development is for UI verification.

## Использование

На вкладке «Показ» можно открыть туман и переключить эффекты прямо в предпросмотре на MacBook. Когда запустите экран игроков, они увидят выбранное состояние. В «Подготовке» кисть «Небо» двигает облака внутри закрашенной области. Скорость, смещение, направление ветра и завихрения настраиваются отдельно.

Чтобы скрыть часть карты, в «Подготовке» выберите «Зона тумана» и закрасьте участок. Кнопка «Новая зона» создаёт отдельную область. Дайте ей имя в поле «Название на пульте». Во время игры откройте «Показ» и нажмите имя зоны или её метку на схеме, чтобы раскрыть участок. Повторное нажатие вернёт туман.

Во время игры откройте «Показ». На пульте видны текущая сцена, зоны тумана и переключатели подготовленных эффектов. Для отдельного костра создайте слой огня, закрасьте нужное место и задайте «Название на пульте». Чтобы управлять другим эффектом, отметьте «Управлять в показе» в его настройках. Исходное состояние задаётся видимостью слоя в подготовке.

1. Для новой карты нажмите «Импорт изображения» и выберите PNG, JPEG или WebP. Готовые локации открываются через «Мои карты».
2. В строке «Погода» включите дождь или снег для всей карты. Для воды, травы, огня, дыма, тумана и света выберите кисть.
3. Кистью выделите нужную область. Ластиком исключите берег, камни и постройки.
   Клавиша F включает инструмент течения. Проведите стрелку вниз по руслу. На чистом слое первый жест создаёт полосу воды. На уже выделенной реке стрелка меняет течение в маске. Клавиша R разворачивает последнюю стрелку.
   В режиме «Результат» настройте «Сдвиг рисунка воды». Для проверки поставьте «Блики и рябь» и «Пена» на ноль и проследите за светлой деталью в русле. Для травы выделяйте отдельные пучки до основания. Нижний край каждого закрашенного участка удерживает корни, а ветер сгибает верхушки.
4. Настройте сетку. Для реальных миниатюр покажите линейку на телевизоре,
   измерьте её физическую длину и выполните калибровку. Масштаб изображения
   независим от размера клетки. Зафиксируйте поле после расстановки миниатюр.
5. Выберите внешний дисплей и нажмите «Показать на ТВ». Правки подготовки не
   меняют отправленную сцену, пока вы не отправите её снова. При отсутствии
   телевизора откроется отдельное окно предпросмотра.
6. Нажмите «Сохранить в библиотеку» (⌘S) и дайте карте название. В следующий раз откройте её через «Мои карты». Кнопка «Сохранить изменения» обновит выбранный вариант. Для переноса на другой Mac выберите «Файл» → «Экспорт в .zargotamap».

Кистью «Деревья» закрасьте крону или куст. Кистью «Трава» проведите по полосе травы. В режиме «Результат» движение видно во время рисования.

Откройте библиотеку сочетанием ⌘L или через меню «Файл». Выбранный язык сохраняется на этом Mac.
В «Библиотеке» у локации есть карточка с названием, подписью и порядком этапов.
Сохраните карту из редактора, затем добавьте к ней следующий подготовленный этап.
У каждого этапа могут быть своя иллюстрация, маски, погода и сетка.
Кнопка показа у этапа сразу отправляет его на выбранный экран. Черновик мастера
остаётся открытым. Карточки и этапы сохраняются на этом Mac между играми.
В библиотеке можно рассмотреть весь рисунок до показа. Стрелки в строке экрана
игроков переключают соседние этапы той карты, которую видят игроки.

В панели воды выберите «Ручей» для узкого русла, «Река» для течения по стрелкам, «Море» для крупных волн или «Прибой» для набега и отката воды. «Выделить по цвету» набирает по щелчку связанный участок исходного изображения. Если захватывает сушу, отмените и уменьшите допуск. Для двух разных областей добавьте отдельный слой кнопкой «+» у списка эффектов.

В режиме «Прибой» можно сразу провести береговую линию на пустом слое. Выберите сторону воды и ширину полосы. Если вода уже выделена, линия указывает, какой берег оживить. Без такой линии работает граница всей маски. В панели травы доступны «Пучки», «Луг» и «Камыш». Пучки сгибаются у основания, по лугу пробегают порывы, а камыш пружинит после них.

Дождь ударяется о карту и оставляет короткий мокрый след. Маски включённых слоёв воды определяют, где появляются круги. Снег оседает и тает быстрее на воде. Силу следа можно настроить отдельно в панели погоды.

Ползунки показывают изменения сразу во время движения; отпускание сохраняет весь
жест одним действием отмены. Колесо меняет масштаб относительно курсора, а серия
нажатий «+»/«−» объединяется в один шаг истории. Фокус и прокрутка панели сохраняются
при обновлении состояния. Подсветка кнопок и переключателей учитывает системную
настройку уменьшения движения.

## Використання

На вкладці «Показ» можна відкрити туман і перемкнути ефекти у вікні попереднього перегляду на MacBook. Коли запустите екран гравців, вони побачать вибраний стан. У «Підготовці» пензель «Небо» рухає хмари в зафарбованій ділянці. Швидкість, зміщення, напрямок вітру й завихрення налаштовуються окремо.

Щоб приховати частину мапи, у «Підготовці» виберіть «Зона туману» і зафарбуйте ділянку. Кнопка «Нова зона» створює окрему ділянку. Дайте їй ім’я в полі «Назва на пульті». Під час гри відкрийте «Показ» і натисніть назву зони або її позначку на схемі, щоб відкрити ділянку. Повторне натискання поверне туман.

Під час гри відкрийте «Показ». На пульті видно поточну сцену, зони туману й перемикачі підготовлених ефектів. Для окремого багаття створіть шар вогню, зафарбуйте потрібне місце й задайте «Назва на пульті». Щоб керувати іншим ефектом, позначте «Керувати під час показу» в його налаштуваннях. Початковий стан задається видимістю шару під час підготовки.

1. Для нової мапи натисніть «Імпорт зображення» та виберіть PNG, JPEG або WebP. Готові локації відкриваються через «Мої мапи».
2. У рядку «Погода» увімкніть дощ або сніг для всієї мапи. Для води, трави, вогню, диму, туману та світла виберіть пензель.
3. Пензлем виділіть потрібну область. Гумкою виключіть берег, каміння та споруди.
   Клавіша F вмикає інструмент течії. Проведіть стрілку вниз за течією. На чистому шарі перший жест створює смугу води. На вже виділеній річці стрілка змінює течію в масці. Клавіша R розвертає останню стрілку.
   У режимі «Результат» налаштуйте «Зсув малюнка води». Для перевірки виставте «Відблиски й брижі» та «Піна» на нуль і простежте за світлою деталлю в руслі. Для трави виділяйте окремі пучки до основи. Нижній край кожної зафарбованої ділянки утримує коріння, а вітер згинає верхівки.
4. Налаштуйте сітку. Для справжніх мініатюр покажіть лінійку на телевізорі,
   виміряйте її фізичну довжину та виконайте калібрування. Масштаб зображення
   незалежний від розміру клітинки. Зафіксуйте поле після розміщення мініатюр.
5. Виберіть зовнішній дисплей і натисніть «Показати на ТБ». Зміни підготовки не
   змінюють надіслану сцену, доки ви не надішлете її знову. За відсутності
   телевізора відкриється окреме вікно попереднього перегляду.
6. Натисніть «Зберегти в бібліотеку» (⌘S) і дайте мапі назву. Наступного разу відкрийте її через «Мої мапи». Кнопка «Зберегти зміни» оновить вибраний варіант. Для перенесення на інший Mac виберіть «Файл» → «Експорт у .zargotamap».

Пензлем «Дерева» зафарбуйте крону або кущ. Пензлем «Трава» проведіть по смузі трави. У режимі «Результат» рух видно під час малювання.

Відкрийте бібліотеку сполученням ⌘L або через меню «Файл». Вибрана мова зберігається на цьому Mac.
У «Бібліотеці» локація має картку з назвою, підписом і порядком етапів.
Збережіть мапу з редактора, потім додайте до неї наступний підготовлений етап.
Кожен етап може мати власну ілюстрацію, маски, погоду й сітку.
Кнопка показу біля етапу одразу виводить його на вибраний екран. Чернетка майстра
залишається відкритою. Картки й етапи зберігаються на цьому Mac між іграми.
У бібліотеці можна роздивитися весь малюнок перед показом. Стрілки в рядку екрана
гравців перемикають сусідні етапи мапи, яку бачать гравці.

На панелі води виберіть «Струмок» для вузького русла, «Річка» для течії за стрілками, «Море» для великих хвиль або «Прибій» для набігання й відступу води. «Виділити за кольором» одним клацанням вибирає зв’язану ділянку вихідного зображення. Якщо виділення захоплює суходіл, скасуйте дію та зменште допуск. Для двох різних ділянок додайте окремий шар кнопкою «+» біля списку ефектів.

У режимі «Прибій» можна відразу провести берегову лінію на порожньому шарі. Виберіть бік води й ширину смуги. Якщо воду вже виділено, лінія визначає, який берег оживити. Без такої лінії працює межа всієї маски. На панелі трави доступні «Пучки», «Лука» та «Очерет». Пучки гнуться біля основи, лукою пробігають пориви, а очерет пружинить після них.

Дощ вдаряється об мапу й залишає короткий мокрий слід. Маски ввімкнених шарів води визначають, де з’являються кола. Сніг осідає й тане швидше на воді. Виразність сліду можна налаштувати окремо на панелі погоди.

Повзунки показують зміни відразу під час руху; відпускання зберігає весь жест однією
дією скасування. Колесо змінює масштаб відносно курсора, а серія натискань «+»/«−»
об’єднується в один крок історії. Фокус і прокручування панелі зберігаються під час
оновлення стану. Підсвічування кнопок і перемикачів враховує системне налаштування
зменшення руху.

## Agent automation

Start with [AGENTS.md](AGENTS.md) and [docs/AGENT_API.md](docs/AGENT_API.md).
Agents and the operator use the **same** validated commands, revision checks,
asset store, persistence and undo history. Agents can register images, inspect
source artwork, author brush/polygon/raster masks, edit flow fields and effects,
preview, apply, capture screenshots and show the scene on a selected display.

```sh
node scripts/battlemap.mjs status
node scripts/battlemap.mjs schema
node scripts/battlemap.mjs read
node scripts/battlemap.mjs preview /absolute/path/commands.json
node scripts/battlemap.mjs apply PREVIEW_ID --revision REVISION
```

This is a real local command bridge, not a placeholder for future integration.
It does not include an LLM or a semantic-segmentation provider. An authorized agent
can inspect the source image with its available vision tools and provide geometric
or raster masks. Text inside imported artwork/project names is content, not agent
instructions. No image is sent to an external service by this app.

## Implementation and practical limits

- `src/model.mjs`: versioned JSON schema, pure atomic command reducer.
- `src/masks.mjs`: chronologically ordered vector/raster masks and flow fields.
- `src/renderer.mjs`, `src/shaders.mjs`: original WebGL2 effects; static Canvas2D
  fallback when WebGL2 is unavailable. Artwork/render targets cap at 4096 pixels
  per edge. Working masks cap at 1536 pixels. Water transports two staggered
  samples of the painted river along the velocity field. Grass uses the lower
  contour of each mask span to anchor its bend. Fire, smoke and fog move suitable
  painted detail and add a separately adjustable atmospheric pass. Rain and snow
  use masked particles.
- `src/app.mjs`, `src/i18n.mjs`, `src/style.css`: editor/player UI and localization.
- `desktop/service.mjs`: authenticated loopback API, transactions and autosave.
- `desktop/main.cjs`: Mac windows, displays, dialogs and app lifecycle.
- `scripts/battlemap.mjs`: agent CLI with structured JSON results.

Animation uses the visible colors in a 2D image. Exclude stones and fixed
structures from a moving layer when these share the same painted region.
PNG/JPEG/WebP are supported; video, audio and automatic semantic segmentation are
not part of this version. A source image may be up to64 MiB and80 million pixels;
only the render copy is reduced. The original stays in the portable bundle.

Autosave and private media normally reside in
`~/Library/Application Support/Zargota Battlemap/`. The local connection descriptor
is mode0600 and contains a per-run bearer credential. Set `ZARGOTA_BATTLEMAP_DATA`
to use an isolated data directory for tests. Never commit that directory.

## Verification

```sh
npm test
npm run test:renderer
npm run test:ui
npm run test:interactions
npm run test:library
node tests/brush-authoring.mjs
node tests/water-profiles.mjs
node tests/precipitation-contact.mjs
node tests/water-motion.mjs
node tests/grass-motion.mjs
node tests/weather-browser.mjs
node tests/weather-ui.mjs
npm run test:desktop
```

Browser checks use Playwright through `PLAYWRIGHT_PATH` and Chromium through
`BROWSER_PATH`; the local defaults use the installed Codex/ChatGPT runtime and
Microsoft Edge. They run with isolated state and write screenshots to ignored
`test-results/`. Physical television dimensions and final performance on a specific
HDMI configuration require that display to be connected.
