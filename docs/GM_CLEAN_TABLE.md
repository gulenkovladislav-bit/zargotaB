# Заргота · Рабочий стол мастера для живых игр / Робочий стіл майстра для живих ігор

**RU · Назначение.** Мастер и игроки сидят за одним столом. До встречи мастер готовит места, противников и находки. Во время игры он может открыть на карте нужное место, посмотреть оружие и способности противника, провести раунд и передать добычу или записку на лист героя. Игроки объявляют свои действия вслух.

**UK · Призначення.** Майстер і гравці сидять за одним столом. До зустрічі майстер готує місця, супротивників і знахідки. Під час гри він може відкрити на мапі потрібне місце, переглянути зброю та здібності супротивника, провести раунд і передати здобич або записку на аркуш героя. Гравці оголошують свої дії вголос.

[Исторический план онлайн-стола и редактора сцен / Історичний план онлайн-столу й редактора сцен](../PLAN.md)

## Clean table — first implementation

Approved scope: calm cartographic background, five wider party cards, and the
existing mobile character sheet opened over the table. The only tool on the board
is Names; saved names are accessed inside its popover. A small Home exit remains.
The old scene selector, drawers, pin layer and tools menu have been removed.
Their stored data and shared data APIs are preserved; retired workspace/preparation
UI no longer mounts or renders on the clean table.
No new delivery workflow or new network synchronization protocol is introduced.

## Code and data ownership

- The table **moves the existing `#page-characters` DOM node** into a bounded
  `.zg-gm-sheet-host`; closing restores it at its original placeholder. It calls
  the ordinary `openCharSheet`/`renderCharSheet` functions in the same document.
  There is no iframe, srcdoc, cloned application, or second bootstrap/auth client.
- The renderer accepts the hosted sheet as a mobile presentation regardless of
  desktop viewport width. The same collection, ID resolution, events, permissions,
  save/history path and incoming update handling serve the regular sheet and table.
- Existing mobile modules route their dialogs/nav into the host only while it is
  open. Artwork and lore dialogs use nonmodal `dialog.show()` inside the panel;
  ordinary sheets retain the full-screen modal behavior. Switching heroes closes
  the previous hero's dialogs. Leaving the table restores the regular page.
- Existing mobile CSS is adapted to the component dimensions and scoped under
  `.zg-gm-sheet-host`. Media conditions and viewport units use the host dimensions;
  fixed overlays become component-positioned overlays. Board/editor styles are
  not imported. No mobile UI markup or rules are maintained as a separate design.
- Direct `file://` launch cannot read linked stylesheet CSSOM. The generated
  `gm-sheet-styles.js` supplies the same source CSS for both file and HTTP modes.
  Run `node scripts/build-gm-sheet-styles.cjs` after editing mobile CSS;
  `--check` detects stale generated output. The browser parses it in a constructed
  stylesheet without requesting or executing a second document.
- Connected sheet IDs are resolved through `ZargotaPersistentCharacters`.
  The dock HP control uses the existing `tableHp` transaction when connected;
  local heroes use normal `saveChars`. Test accounts do not add extra campaign
  cards to the five-hero dock. Incoming updates respect focused editable fields.
- Remote phone propagation still requires explicit two-device validation; local
  UI checks do not prove remote synchronization.

## Character fame / Слава персонажа

RU: в разделе «Лор → Обо мне» принята единая слава `fameLevel` от 0 до 10.
Карта использует магические золотые нити, завершённые области и нарастающую
дымку. Отсутствующее значение отображается как 0; просмотр ничего не записывает.
Прежние `fameMundo` и `fameZargoty` сохранены без автоматического пересчёта.
Новую ступень назначает мастер через существующий механизм сохранения листа.

UK: у розділі «Лор → Про мене» прийнята єдина слава `fameLevel` від 0 до 10.
Мапа використовує магічні золоті нитки, завершені області та наростаючий
серпанок. Відсутнє значення показується як 0; перегляд нічого не записує.
Попередні `fameMundo` та `fameZargoty` збережено без автоматичного перерахунку.
Нову ступінь призначає майстер через наявний механізм збереження аркуша.

Renderer: `character-fame-map.js`; source artwork:
`images/ui/character-lore/fame-world-map.webp`. Approved visual reference:
`output/fame-region-preview/fame-ten-levels.html`. Ten levels end at region
counts `[1,2,3,4,6,7,9,10,11,12]`, never midway through a route.
Local Edge coverage: `tests/character-fame-map-edge.cjs`. This is not evidence
of deployment or remote two-device synchronization.
The map renderer embeds the approved WebP bytes to keep its canvas origin-clean
under `file://`; test both HTTP and file entry points. The original portrait grid
dimensions are preserved; the fame component fits its existing row.

## Table background asset

`images/session-ui/clean-table-cartography-v1.webp` — built-in imagegen output,
converted to WebP for the shipped background (about 76 KiB). Original generated
PNG remains in the Codex generated-images folder.

Prompt:

> Create a production background asset for a dark fantasy game master's free canvas.
> Landscape 16:10, high resolution. Almost black warm brown parchment, extremely
> subtle hand engraved antique brass / muted ochre contour drawings: small groups
> of distant jagged mountains upper left and right, sparse miniature pine trees,
> a gently curving river lower left. A very faint evenly spaced tiny gold dot grid
> over the surface. Huge calm dark empty center, understated low contrast throughout,
> no glowing highlights. Flat overhead graphic texture, intricate refined
> cartographer's penmanship, not a landscape painting or perspective room. Entire
> image is the background surface, edge to edge. No interface, no cards, no portraits,
> no lettering, no words, no labels, no border. Must sit behind ivory text and
> draggable panels without distracting, matching black-and-antique-gold fantasy UI.

## Verification

`tests/gm-clean-table-edge.cjs` runs an isolated Edge context with backend requests
blocked and a test-only local collection. It covers five heroes × four tabs, HP
round trip, item-dialog switching, dragging, four desktop viewport sizes, RU/UK,
Names/saved names, accidental selection/image-drag prevention, and return to the ordinary phone layout. It opens/closes the story
editor before opening sheets and asserts the same original sheet/editor nodes
remain, with no nested page and no new document-navigation requests.

Run with `ZG_TEST_URL=file:///Users/merkov/Documents/GitHub/zargotaB/index.html`
for direct-file launch, or use the default `http://127.0.0.1:8765` local server.
Screenshots go to `ZG_TEST_OUTPUT` or `/private/tmp/zg-clean-table-review`.
The existing sheet initializes missing empty statuses/death saves when opened;
the test checks authored fields/inventories remain intact.

The iframe implementation and its prior passing checks were insufficient: a live
editor could be cloned/restored into that second application. That implementation
has been replaced, rather than hiding the unrelated editor with CSS.
No live account data changes, commit, push, or production publish are part of this fix.

Verified on 2026-11-18: HTTP and direct-file Edge flows passed; native-dialog
bounds, no navigation, editor-node identity, draft preservation on dock refresh,
restoration to the normal mobile sheet, and an edit after leaving the table were
checked. Shared HP/account/session tests passed (45 tests). Generated CSS freshness,
JS syntax, and `git diff --check` passed. Screenshots use isolated local fixtures.

## Clean controls — 2026-11-18

Removed the old overflow-menu creation/listeners/styles and retired board markup
(scene/background, NPC/event/scene/note drawers, pinned cards and attention toast).
The scene/preparation data APIs remain because they own existing saved content;
absence of the retired UI prevents their render/mount path from running.
This is scoped cleanup, not a claim that all unused code in the project is gone.

Board text selection and native image/link dragging are disabled; inputs and
contenteditable retain native selection. Foreign drops on the empty canvas are
cancelled. Header dragging and normal portrait/item clicks remain available.
The editor reopen launcher is suppressed only while the GM table is active.

Validation: isolated Edge direct-file flow covers five heroes, four tabs, four
viewport sizes, HP, Names/save/reopen, native sheet dialogs and editor selection,
real pointer dragging/double clicks and rejected foreign canvas drops. The 26
session/shared-HP/character tests pass. The older name-generator static test fails
on an exact 15.5px font-size assertion in both the before-change snapshot and
current file; name generation and saved-name reopening pass the browser flow.
No live data writes or production publication were performed.

## Existing player profiles — 2026-11-20

The dock's `＋` opens a participant picker for the administrator's existing
persistent accounts. Presence is displayed separately from membership: an offline
player can remain at the table. No invitation, second login, room protocol or copy
of a character is created. The normal persistent-character subscription and
save/history/conflict path still owns synchronization in both directions.

`gm-table-participants.js` stores only sheet IDs, per administrator, under the
current local session's `data.gmParticipants.owners`. This layout preference stays
on the master's device; it is not a new shared campaign entity. Unconfigured
tables retain the five existing heroes; the picker can add any owned profile,
including a custom character, or leave the roster empty. Removing a participant
does not delete their account, unsubscribe their normal sheet, or change data.
An authenticated table never substitutes an unrelated local seed for an
unavailable account. Other identities cannot reuse the saved roster.

At five or more cards the plus is hidden and the cards use the full dock width.
Right-click a card to see connection status, open its sheet, choose players, or
remove it from this table. After removal below five, the plus reappears. The
menu stays inside the viewport and supports keyboard navigation. Removing a
local-only preview card also changes only the session's roster (`localKeys`).

The same native mobile sheet is used inside the table. HP controls retain the
acknowledged transactional save and lock when the master has no connection.
Full-sheet edits retain the existing offline/conflict behavior. The picker does
not access login codes or write to Firebase directly.
The hosted sheet now checks the editor's computed visibility: the hidden inline
style `display:none` must not mark it busy and indefinitely defer remote updates.

`tests/gm-table-participants-edge.cjs` runs two isolated Edge clients with the real
sync controller and character-domain transactions behind a substituted transport.
It covers profile selection, live presence, HP/full-sheet exchange, cancellation,
reload, offline controls, removal, signout, and RU/UK labels. This is a local
regression check, not verification on the user's phone or a production deployment.

Verified locally: participant/context-menu two-client Edge scenario passed; the
existing five-hero/four-tab/four-viewport Edge regression passed, including the
unsaved editor field. All 32 focused persistent-session/character/shared-HP tests,
JS syntax, generated sheet CSS freshness and index diff whitespace checks passed.
No production writes, account changes, commit or publish were performed.


## Editable GM reminders (2026-11-20)

The small question mark in each dock card opens the existing curated `IRL_GM_FOCUS` entries. `zgIrlGmFocusData` returns a localized copy; the source lore is not changed. `gm-hero-reminders.js` permits editing titles, categories and text, adding or deleting blocks. Actions remain pinned below the scrolling editor.

Edits are local to this browser, namespaced by master UID, persistent sheet ID (local character ID in offline mode), and RU/UK locale. They never call `saveChars`, write player data or publish private notes. Failed local storage writes retain the draft and show an error. This is not cross-device synchronization.

Validation: `tests/gm-reminders-edge.cjs` covers seeded entries, per-character storage, edit/save/reload/cancel/add, escaping, RU/UK, the footer on a short viewport and Escape with a sheet open.

## Status library pilot (2026-11-20)

`gm-status-library.js/css` adds a dismissible library above the existing dock.
It reads the enabled `zgGmStatusCatalog` entries and the shared status glyphs;
there is no parallel list of invented effects. Search covers the full catalogue,
including entries outside Favorites. Favorites are a browser-local preference
per administrator. All new controls and notices have RU/UK variants.

Dragging uses pointer events and a movement threshold, so the board's protection
against accidental native image dragging stays in force. The narrow left-hand
“Everyone” target appears only during a drag. Dock spacing changes temporarily;
the existing cards and their normal layout are retained. Recipients are the
roster captured when dragging starts, not all accounts and not only online users.
Escape, pointer cancellation, leaving the page and releasing over empty space
cancel the gesture. Clicking a status shows its existing description and a
“Give…” alternative. Duration can follow the catalogue or be explicitly set.

`character-status-operations.js` builds the same `tempEffects`/`statuses` shape
as the character sheet's existing `applyStatus`. Ordinary repeats are no-ops;
bleeding increments its existing stack without resetting elapsed duration.
Legacy flags and ambiguous duplicate effects are handled explicitly. The new
controls use the existing character-round/time processing, not a wall-clock
timer or a new combat automation engine. Not every prose rule in the catalogue
is automatically enforced by the character sheet.

Persistent sheets are written through `ZargotaPersistentCharacters.tableStatus`
using the existing authenticated save/history API and acknowledged revision.
The master must be connected and the sheet ready; the player can be offline.
No legacy room is required, no seed replaces a sheet, and unrelated local drafts
are not included. A revision conflict or lost acknowledgement is reported, never
automatically retried (especially important for bleeding stacks). Batch writes
are independent and results list every recipient. There is no all-or-nothing
server transaction or offline master queue in this pilot.

Undo restores/removes only the exact confirmed effect if it still matches the
receipt. Later player edits or elapsed duration block undo, preserving those
changes. Local-only preview characters use the normal local character store;
failed local saves restore only the touched status fields.

Validation lives in `tests/character-status-operations.test.js`,
`tests/irl-shared-hp.test.js` and `tests/gm-status-library-edge.cjs`. The Edge
scenario uses isolated master/player clients and the real character transaction
domain behind a substituted transport; it never changes production players.

Status feedback (2026-11-21): the library footer keeps duration controls only.
Applied master changes on a player's persistent sheet announce newly granted
statuses (or added stacks) in a transient top banner: existing glyph, localized
name, remaining duration. Initial loads, repeated revisions, removals and timer
ticks stay silent. The banner does not take focus or intercept clicks; hidden-tab
notifications wait until visible, and auth changes clear the transient queue.
Right-clicking an active status in the mounted mobile sheet offers a single
Remove action through the sheet's existing removal/save path. Escape dismisses
only that menu; a normal click still opens status details. The two-client Edge
scenario covers the banner, replay suppression and synchronized context removal.


## Item library and player receipts (2026-11-21, local implementation)

The existing storage panel now has Statuses and Items sections. Items come from
`loadShopItems()` (the shared catalog); service entries are excluded. Search,
per-account favorites, pointer drag and the temporary left All target reuse the
status interface. Quantity applies to each recipient, not a divided party pool.
The bottom dock and Names tool are unchanged.

`character-item-grants.js` creates ordinary inventory snapshots through
`ZargotaItemEconomy.definitionToInventorySnapshot`. Each grant is a separate
stack, preserving customized/equipped copies. Explicit nonstackable definitions
receive separate instances. The inventory and compact `gmItemGrants` receipt are
saved atomically through the existing revision-checked sheet endpoint. No new
backend, seed replacement or second item catalog is introduced. Lost responses
are read back before reporting failure; batch writes remain per recipient.

`character-item-arrival.js/css` displays a full-screen native dialog only in the
owner player's active sheet. One reveal animation opens a batch; later grants
join the same dialog without replaying it. Arrows browse unread grants in order.
Accept acknowledges the current receipt via `gmItemAccepted` and advances to the
next; it never adds the item a second time. Closing leaves the receipt unread.
Fresh clients discover unaccepted receipts on the initial authoritative load,
including grants while the player was away. Accepted receipts do not replay after
reload or on another device. Receipt acceptance uses the same transactional API,
so conflicts/failed saves keep an explicit retry message. Account changes close
the dialog. RU/UK and reduced motion are supported. Accepted historical receipts
are pruned on the next grant; unread receipts are retained, with a 200-entry bound
that refuses further grants rather than silently dropping notices.

Checks: `tests/character-item-grants.test.js`,
`tests/gm-item-library-edge.cjs` (isolated Edge master and mobile player clients;
real character domain, substituted network; never production player accounts).
These local checks do not establish deployment or physical-iPhone behavior.

Storage filtering refinement (2026-11-21): one section row selects Statuses or
Items. A category selector uses existing shop category keys; a compact star
switches favorites-only mode. Category, favorites and search intersect rather
than overriding each other. There is no second All/Favorites tab row and no
local language selector. The global locale updates all labels while preserving
the query, category, favorite mode and quantity/duration controls.

Storage grant interaction: removed the secondary Give/recipient picker from both
Items and Statuses. Clicking a tile shows description only; granting uses drag
to a hero or the temporary All target. Quantity and duration controls remain.


Wallet/context refinement (2026-11-21, local): the four canonical currency IDs
credit copper/silver/gold/platinum directly in the wallet, atomically with the
receipt, rather than adding inventory entries. Other coin-shaped/magic items
remain items. Accept plays the existing coinChange or itemReward cue through the
shared sound engine on the player's gesture; repainting and arrow browsing are
silent. Empty locale strings fall back to the original item name.

Right-click a native inventory row for quantity-aware deletion. The menu resolves
the original item identity and rejects a changed snapshot. A failed local save
restores only untouched operation fields. Existing canonical coin stacks also
offer Move to wallet, using the selected quantity and a single normal sheet save.
This explicitly invoked repair avoids silently migrating live accounts.


## Table preparation objects (2026-11-21, local)

`gm-table-objects.js/css` stores catalog references and grant options locally per
master UID. Drag an item/status from storage to bare table background to prepare
it. A single click shows description, properties and stats through the shared item
presentation model (and editable quantity for items). Left-drag moves an object
on the board; dropping on a hero or All uses the existing transaction path. The prepared object
stays on the table. Releasing a drag or resize does not open details. The bottom-right grip changes its size,
and right-click offers Remove from table. Removing a preparation reference does
not delete player inventory. Escape/pointer cancellation rolls back unfinished
geometry gestures. Position/size/quantity survive reload; viewport resizing keeps
objects reachable. Leaving the table or changing accounts dismisses transient UI.
Only the blank table accepts new placements; dropping over controls does nothing.
Folders and cross-device preparation syncing are not implemented in this step.

Marquee selection (local): left-drag on bare board selects intersecting prepared
cards. Shift/Ctrl/Cmd-click toggles members; a blank click or Escape clears
selection. Dragging a selected card moves the group with preserved spacing;
dropping on a hero/All delivers each selected catalog reference in sequence
through the existing sheet operations. Options and recipients are snapshotted at
drag start; results name any failed card. This is not an atomic batch: successful
entries are retained if another fails, and no entries are retried automatically.
Notes/letters are not yet available as grantable table objects.

## Future: documents and annotated location maps / Майбутнє: документи й карти локацій

Agreed with the user on 2026-11-21. Planned, not implemented by this entry.

RU: Подготовленные визуальные документы: изображение, название и описание, как
у заметки. Среди документов — найденные игроками навигационные карты. У мастера
есть карта с небольшими токенами локаций и подписями. Точки можно расставлять
вручную или подготавливать с помощью ИИ с последующей корректировкой мастером.
Нажатие на точку (например, кузню на карте поселения) открывает боковую панель:
изображение/«витрина» места, подпись и описание; ниже или во вкладках — предметы,
товары с ценами, документы и люди этого места. Мастер наполняет локацию
перетаскиванием, затем выдаёт её содержимое игрокам тем же жестом, включая
знакомства/связи. Нижняя панель игроков остаётся существующей. Выбор стороны
панели и вкладки против раскрывающихся разделов ещё предстоит согласовать.

UK: Підготовлені візуальні документи: зображення, назва й опис, як у нотатки.
Серед документів — знайдені гравцями навігаційні карти. Майстер має карту з
невеликими токенами локацій і підписами. Точки можна розставляти вручну або
готувати за допомогою ШІ з подальшим коригуванням майстром. Натискання на точку
(наприклад, кузню на карті поселення) відкриває бічну панель: зображення/«вітрина»
місця, підпис та опис; нижче або у вкладках — предмети, товари з цінами,
документи й люди цього місця. Майстер наповнює локацію перетягуванням, потім
надає її вміст гравцям тим самим жестом, включно зі знайомствами/зв’язками.
Нижня панель гравців залишається наявною. Бік панелі та вкладки чи розгортні
розділи ще належить погодити.

Design proposal, not yet approved mechanics: separate GM-only preparation from
player-visible map discoveries; do not automatically disclose hidden contents.
Full NPC simulation/trading, folders and map navigation are future work.

### Approved map interface / Схвалений інтерфейс мапи — 2026-11-26

RU: Пользователь выбрал первый концепт, «Живописная карта». В окне мастера
слева находятся изображение и описание выбранного места, затем «Люди»,
«Предметы» и «Документы». Нажатие на заголовок плавно поднимает его и раскрывает
раздел на всю высоту панели; повторное нажатие возвращает обзор. Большие наборы
разбиты на страницы с учётом высоты окна, размер карточек остаётся читаемым.
Окно можно двигать и менять его размер; стол и существующая панель героев
доступны без затемнения. Карта кратко разворачивается со звуком бумаги.

UK: Користувач обрав перший концепт, «Мальовнича мапа». У вікні майстра
ліворуч розташовані зображення й опис обраного місця, далі «Люди», «Предмети»
та «Документи». Натискання на заголовок плавно піднімає його й розгортає
розділ на всю висоту панелі; повторне натискання повертає огляд. Великі набори
поділено на сторінки з урахуванням висоти вікна, картки залишаються читабельними.
Вікно можна переміщувати й змінювати його розмір; стіл і наявна панель героїв
доступні без затемнення. Мапа коротко розгортається зі звуком паперу.

RU: Перетаскивание из хранилища/со стола в панель или на точку добавляет ссылку
на карточку в подготовку места. Повтор одной ссылки не создаёт дубль. Из места
карточку можно выдать герою штатным жестом; это не покупка и не списание товара
или денег. ПКМ на карточке убирает ссылку из места; у предмета также настраиваются
количество при выдаче и цена. Подготовка хранится локально по аккаунтам мастера.
Игроковый просмотр и получение карты как отдельного предмета — следующий этап;
эта правка не раскрывает игрокам состав мест и скрытые точки.

UK: Перетягування зі сховища/зі столу в панель або на точку додає посилання
на картку до підготовки місця. Повтор одного посилання не створює дубль. Із місця
картку можна надати герою звичним жестом; це не купівля й не списання товару
чи грошей. ПКМ на картці прибирає посилання з місця; для предмета також можна
налаштувати кількість під час надання й ціну. Підготовка зберігається локально
за акаунтами майстра. Перегляд і отримання мапи гравцем як окремого предмета —
наступний етап; ця зміна не розкриває гравцям вміст місць і приховані точки.

Implementation: `gm-map-workspace.js/css`; reference drops route through
`gm-status-library.js`. The approved art is a separate WebP; the author PNG is
retained. Legacy seed maps adopt the new layout only while all eight original
pin coordinates and the original image are unchanged. Custom layouts are kept.

## Ability storage / Сховище здібностей (2026-11-21, local)

RU: Вкладка «Заклинания» объединяет каталог заклинаний и заготовленные свои
черты/мастерство. Фильтр разделяет эти виды и книги заклинаний. В «Особом»
остаются истощение, вдохновение и травмы. Заготовки можно редактировать,
избирать, размещать на столе и выдавать перетаскиванием одному герою или группе.
Заклинание выдаётся неизученным, но не меняет подготовленный набор. Его снимок
сохраняется в листе как резерв, если на устройстве игрока нет записи каталога.
Черты и мастерство копируются в существующий массив mastery с правильным типом;
редактирование шаблона не переписывает ранее выданные способности. Шаблоны
хранятся на устройстве мастера отдельно по аккаунтам, не синхронизируются между
устройствами. Повторная выдача той же заготовки не создаёт дубль. Конструктор
содержит названия и описания RU/UK, ресурс/применение и ссылку на изображение;
это текстовая карточка, а не генератор автоматических боевых правил.

UK: Вкладка «Заклинання» об’єднує каталог заклинань і підготовлені власні
риси/майстерність. Фільтр розділяє ці види та книги заклинань. В «Особливому»
залишаються виснаження, натхнення й травми. Заготовки можна редагувати,
обирати, розміщувати на столі й надавати перетягуванням одному герою чи групі.
Заклинання надається невивченим, але не змінює підготовлений набір. Його знімок
зберігається в аркуші як резерв, якщо на пристрої гравця немає запису каталогу.
Риси й майстерність копіюються в наявний масив mastery з правильним типом;
редагування шаблону не переписує раніше надані здібності. Шаблони зберігаються
на пристрої майстра окремо за акаунтами, без синхронізації між пристроями.
Повторне надання тієї самої заготовки не створює дубль. Конструктор містить
назви й описи RU/UK, ресурс/застосування та посилання на зображення;
це текстова картка, а не генератор автоматичних бойових правил.

## Documents / Документи — local implementation, 2026-11-21

RU: В хранилище доступна вкладка «Документы»: письмо, записка, объявление.
Шаблон содержит название и текст RU/UK, отправителя, оформление бумаги и
необязательное изображение по ссылке или из файла (уменьшается до 900 px).
Предпросмотр использует настоящий текст; три общих CSS-оформления не требуют
отдельной картинки для каждого письма. Выдача использует транзакцию листа,
запись journalEntries и защиту от дублей по шаблону. Чтение — Лор → Письма;
звук открытия — существующий ZargotaSound.playerDeliveryReceived.
Шаблоны пока сохраняются локально для аккаунта мастера. Карты с точками и
отдельная анимация конверта при получении не реализованы этим изменением.

UK: У сховищі доступна вкладка «Документи»: лист, записка, оголошення.
Шаблон містить назву й текст RU/UK, відправника, оформлення паперу та
необов’язкове зображення за посиланням або з файлу (зменшується до 900 px).
Попередній перегляд використовує справжній текст; три спільні CSS-оформлення
не потребують окремої картинки для кожного листа. Надання використовує
транзакцію аркуша, запис journalEntries і захист від дублів за шаблоном.
Читання — Лор → Листи; звук відкриття — наявний ZargotaSound.playerDeliveryReceived.
Шаблони поки зберігаються локально для акаунта майстра. Карти з точками та
окрема анімація конверта під час отримання не реалізовані цією зміною.

### Document editor polish — 2026-11-21

RU: В основной форме — тип, название и текст на языке сайта. Перевод,
подпись и иллюстрация раскрываются в «Дополнительно»; пустой перевод
сохраняет исходный текст. Три образца бумаги используют одну сгенерированную
текстуру `images/ui/character-lore/document-paper-v1.webp` (44 КБ).
С 27 ноября тестовое письмо больше не создаётся автоматически. ПКМ по своей
заготовке позволяет удалить её; выданные игрокам записи остаются.
Размер карточек меняется по горизонтальному смещению указателя, минимум —
72 × 72 px, без обратного увеличения от вертикального движения.

UK: В основній формі — тип, назва та текст мовою сайту. Переклад,
підпис та ілюстрація розкриваються в «Додатково»; порожній переклад
зберігає початковий текст. Три зразки паперу використовують одну згенеровану
текстуру `images/ui/character-lore/document-paper-v1.webp` (44 КБ).
З 27 листопада тестовий лист більше не створюється автоматично. ПКМ по власній
заготовці дозволяє видалити її; надані гравцям записи залишаються.
Розмір карток змінюється за горизонтальним зміщенням вказівника, мінімум —
72 × 72 px, без зворотного збільшення від вертикального руху.

RU: Просмотр письма раскрывает клапан конверта и лист; записка разворачивается
по сгибу, карта/место — в ширину с исчезающими тенями складок. Анимации до
0,95 с не меняют размеры раскладки. Звук бумаги запускается один раз по
нажатию через общую систему звука. При reduced-motion содержимое видно сразу.
UK: Перегляд листа розкриває клапан конверта й аркуш; записка розгортається
за згином, мапа/місце — завширшки зі зникаючими тінями складок. Анімації до
0,95 с не змінюють розміри компонування. Звук паперу запускається один раз
за натисканням через спільну систему звуку. За reduced-motion вміст видно одразу.

RU: В карточках контактов и документов, а также в настройках пути действия
собраны под шестерёнкой слева от крестика. Карточки способностей и предметов
используют тот же значок и расположение. Меню лора закрывается кликом снаружи;
Escape сначала закрывает меню, затем окно. Права редактирования сохранены.
UK: У картках контактів і документів, а також у налаштуваннях шляху дії
зібрані під шестірнею ліворуч від хрестика. Картки здібностей і предметів
використовують той самий значок та розташування. Меню лору закривається кліком
ззовні; Escape спочатку закриває меню, потім вікно. Права редагування збережено.

RU: Один клик по заготовке на столе открывает общий компонент просмотра
игрока: предмет, способность, состояние или документ. Документы сохраняют
анимацию и звук бумаги; способности — вкладки правил. Просмотр изолирован
от активного листа, не выдаёт и не применяет содержимое. Перетаскивание
не открывает просмотр. Количество предметов меняется только у заготовки.
UK: Один клік по заготовці на столі відкриває спільний компонент перегляду
гравця: предмет, здібність, стан або документ. Документи зберігають
анімацію і звук паперу; здібності — вкладки правил. Перегляд ізольовано
від активного аркуша, він не надає і не застосовує вміст. Перетягування
не відкриває перегляд. Кількість предметів змінюється лише у заготовки.

## Map preparation — 2026-11-26

`gm-campaign-seeds.js` supplies one author map and five existing NPC portraits,
once per GM local-library identity. It never replaces existing templates or grants
contacts automatically. Deleted seeded templates stay deleted. The map opens from
Maps → Open map, or from a prepared board document. `gm-map-workspace.js` provides
modeless movement, resizing, zoom, editable normalized pin coordinates, one-locale
place descriptions, optional location art, and contact assignment. Contact tiles
use the same transactional drag/grant path as storage. Pin edits are local to the
GM device, following existing preparation storage; they are not cloud synced.
Players still receive the existing document/image view; interactive player-map
navigation, merchant goods and prices remain future work. Source/provenance:
`location.ebatyetogdensk.map-preparation-20261126` in `GLOBAL_LORE.md`.

## Lin’In path scene — local visual test, 2026-12-04

RU: Тест открывает настоящий лист Лин’Ин с тремя бесцветными, слегка размытыми
живописными видениями над дорогой с указателем. Названия скрыты. Касание
приближает картину; соседние области выбора остаются доступны. Это просмотр,
который не назначает путь. Реальные листы и подготовка мастера не обновляются.

UK: Тест відкриває справжній аркуш Лін’Ін із трьома безбарвними, трохи розмитими
мальованими видіннями над дорогою з вказівником. Назви приховані. Дотик
наближає картину; сусідні області вибору лишаються доступними. Це перегляд,
який не призначає шлях. Справжні аркуші та підготовка майстра не оновлюються.

Run `node scripts/preview-linin-paths.cjs`, then open `http://127.0.0.1:18805/`.
This separate local origin serves the current application with disposable seeded
heroes; reload restores the fixture. CSP blocks remote connections. Small screens
open the phone sheet; desktop opens the same sheet hosted on the GM table.
The published entry point does not import this preview script.

The fixture supplies `narrativePath.presentation: 'crossroads'` and `visions`
containing only image paths. These are deliberately player-safe preview images,
not master drafts: no hidden titles/descriptions belong in `visions`. Published
`offers` retain their existing preview/confirmation flow and take precedence.
Default sheets without this opt-in keep their previous presentation. Masks,
grayscale, blur and movement are reusable CSS; replace one rectangular image
without compositing the whole scene. The data model is not limited to three.

Art provenance and prompts: `docs/art-references/lin-in/path-visions-20261204.json`.
Lore status and spoiler boundary: `character.lin-in.path-visions-20261204`.

Verified in isolated headless Edge: 320/390/430 px phone layouts and the hosted
GM sheet; image loading; unnamed previews with no choice action or character
mutation; counts 1–5; real touch access to neighbours; rapid switching;
mid-entry close/reopen; RU/UK; reduced motion; unchanged Melissa presentation.
JS syntax, generated stylesheet freshness and scoped whitespace checks pass.
Physical-device validation was not performed. The real UI recording is
`docs/art-references/lin-in/path-visions-preview.webp`.
