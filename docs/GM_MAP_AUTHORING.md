# GM map preparation from code

This is the entry point for requests such as “prepare this village for my session;
add locations, people, goods, prices and notes”. Prefer one structured patch to
manual field-by-field entry. Read `GLOBAL_LORE.md` and the cited sources before
writing lore; never invent names, stock, relationships or secrets as established
canon. Preserve unrelated dirty work and follow `WORKTREE_COORDINATION.md`.

## What is live, and what is a file

GM preparations currently live in the current browser, separately for each master
account. The map code, `gm-campaign-seeds.js`, exported snapshots and published
site are different states. Editing a seed or creating a JSON file does not update
an existing preparation. Do not overwrite localStorage or Firebase directly.

`window.ZargotaMapPreparation` is the browser API. It is available when the app
containing `gm-map-preparation.js` is loaded and the master session is ready.
Use an available, permitted code-execution connection to that actual browser
session. This task does **not** add a remote MCP/HTTP bridge or a connection to
ChatGPT conversations. `scripts/story-exchange.cjs` edits episodes, not GM maps.
If no such browser connection is available, prepare and validate the packet,
report that it has not been applied, and establish the connection before claiming
completion. Never present a headless test profile as the user's live preparation.

## Read → prepare → preview → apply → read back

Developer commands executed in the connected master page:

```js
const api = window.ZargotaMapPreparation;
api.catalog('maps');                  // Choose an exact map key.
api.catalog('people', 'Плувий');       // Keys, localized labels and artwork.
api.catalog('items', 'копь');          // Existing catalog item keys, not new IDs.
api.catalog('documents');
const snapshot = api.read('document:ebg-map-v1');
// Save snapshot privately before authoring; it includes GM preparation data.
const patch = { /* format below */ };
await api.preview(snapshot.snapshotId, patch); // Validates data AND loads artwork.
const result = await api.apply(snapshot.snapshotId, patch);
// result.snapshot is a fresh readback. Compare the intended fields.
```

For a new map, use a new stable `document:` key in both `read` and the patch.
`read` returns `map: null` when absent. No clicks are needed per point or item.
An offline check of saved JSON files uses the same validator:

```sh
node scripts/gm-map.cjs validate /private/tmp/map-patch.json /private/tmp/map-snapshot.json
```

That command validates a snapshot; it does not connect to a browser or apply data.
`preview/apply` require the original page's snapshot ID. A reload invalidates it.
Any intervening change to the master's preparation or account rejects the apply:
read again and rebase the narrow patch. Do not retry an old snapshot blindly.
Close an unsaved template/place editor before applying. There is no extra user
approval gate when the user has already authorized the concrete preparation.

## Patch format

Developer-only example; the smithy and sample note below are illustrative, not
established village lore. Obtain actual item/person IDs from the live catalog.

```json
{
  "format": "zargota-gm-map-patch",
  "version": 1,
  "mapKey": "document:example-village",
  "map": {
    "title": "Пример поселения",
    "titleUk": "Приклад поселення",
    "image": "images/maps/example-village.webp"
  },
  "people": [{
    "key": "person:example-smith",
    "name": "Имя из согласованного лора",
    "nameUk": "Ім’я з погодженого лору",
    "relation": "Кузнец",
    "relationUk": "Коваль",
    "description": "Согласованное описание.",
    "descriptionUk": "Погоджений опис.",
    "image": "images/npcs/example-smith.webp"
  }],
  "documents": [{
    "key": "document:example-note",
    "kind": "note",
    "title": "Записка",
    "titleUk": "Записка",
    "text": "Текст, согласованный с мастером.",
    "textUk": "Текст, погоджений з майстром.",
    "paper": "parchment"
  }],
  "places": [{
    "id": "smithy",
    "name": "Кузня",
    "nameUk": "Кузня",
    "x": 0.62,
    "y": 0.41,
    "image": "images/locations/example-smithy.webp",
    "description": "Известное описание места.",
    "descriptionUk": "Відомий опис місця.",
    "people": [{"key": "person:example-smith"}],
    "items": [{"key": "ACTUAL_CATALOG_KEY", "qty": 2, "price": {"zl": 8}}],
    "documents": [{"key": "document:example-note"}]
  }]
}
```

- `map`: optional for an existing map. Only supplied title/text pairs and image
  change. A new map requires `title`, `titleUk`, `image`.
- `places`: upsert by stable `id`. A new point needs both names and `x`, `y`.
  Coordinates use the **entire uncropped source image**, top-left `(0,0)`,
  bottom-right `(1,1)`; derive them from the inspected artwork, not a UI screenshot.
  Optional `shortName/shortNameUk` keep pin labels short, full names stay in the
  location panel. Descriptions and images are optional.
- A quest location may have `places[].plans`, a list of floor battle maps. Each entry has a stable `id`, paired `name` and `nameUk`, and local raster `image`. Entries merge by ID. The Plans section opens a floor in the same viewport.
- A floor can include `spots` for the master's search locations. A new spot needs a stable `id`, both names and normalized `x` and `y` measured on the full floor image. Optional `description` and `descriptionUk` contain the master's discovery and consequences. Use `items: [{key, qty}]` and `documents: [{key}]` for transferable cards. Opening a spot grants nothing. An existing floor or spot supports sparse updates by ID. Unspecified spots, references, floor art and custom quantities are preserved. On a floor revisit, the stored quantity is the amount per grant.
- A spot can specify an `action` for the marker, room index and accessible description. Use `search`, `inspect`, `unlock`, `read`, `listen`, `passage` or `hazard`. An untyped spot retains the search marker. A change to the action leaves coordinates, contents and artwork intact.
- On a floor plan each spot displays its assigned contacts, items and papers. A single token opens its catalog card. A stack opens the spot's list for selection. The master can drop a library card onto a marker to add it there, or onto empty floor to save a new spot at that position. An individually placed token can be dragged to another position on the plan.
- Inside a floor spot, each row in `people`, `items`, or `documents` may carry its own pair of coordinates, for example `{"key":"person:example-smith","x":0.54,"y":0.38}`. Supply both as numbers from 0 to 1 measured against the whole floor image. The row still belongs to the spot. Omit both on a sparse update to preserve its position. Village-level resource rows support catalog references only, without floor coordinates.
- To place a contact at a particular desk, door or other floor spot, set the spot's `people` to a list such as `[{"key":"person:example-smith"}]`. The key must identify a master contact already in the library or declared in the same packet. On repeat or sparse updates contacts merge by key, independently of the settlement pin's own people list. Local portrait assets are checked during preview.
- A `passage` may name both `destinationFloorId` and `destinationSpotId` to open a landing on another plan of the same place. Both ends can be created in one packet. Add the reverse link to the landing for a return journey. Set both fields to `null` to clear a saved destination.
- `map.quests` holds optional routes for the master. Each quest has an `id`, `name`, `nameUk` and ordered `steps`. A step supplies its own stable `id`, both names and descriptions, and a `pinId`. It can also point to a `floorId` and a `spotId` on that floor. Targets can be created in the same packet. Optional `creatureId` and `encounterPinId` connect a bestiary entry to a place. A packet merges quests and complete step records by ID. `installQuests({mapKey,quests})` adds a prepared route once per master, using only places present on that master's map. Read the resulting `document.map.quests` to verify it. Use the same quest ID for chapters belonging to one quest in multiple settlements. Each chapter references only its local pins. The island lists a quest only when it has chapters in at least two mapped settlements. A quest with several rooms or scenes in one village stays in that village’s menu. Each inter-settlement quest appears once in the island selector and highlights its participating villages.
- `people`: creates or updates master contact templates; names, descriptions,
  roles and `lastKnownPlace` have paired RU/UK fields. `relation` is the person's
  role. This does not set a player's personal relationship level or notes.
- `documents`: creates/updates letters, notes and announcements. Real text goes
  in `text/textUk`, not a generated text image. Optional `sender/senderUk`, `image`
  and `paper` (`parchment`, `dark`, `gray`).
- Within a place, `people/items/documents` **merge by key**. Existing unspecified
  entries remain. Reapplying the same desired content does not add duplicates.
  `qty` is the amount granted per drag, not stock. `price` uses integer coins
  `pl/zl/sr/md`; `{}` clears a custom price. Nothing purchases or spends money.
- Top-level `people/documents` can create templates used by this same packet.
  Item references must already exist in the item catalog. New global items use
  the existing item authoring workflow, not invented catalog keys.
- `moveReferences` moves named rows between pins on the same map. Each entry takes `from`, `to`, `group` (items, people or documents) and an array of stable `keys`. Row options and prices travel with the reference. Repeating a completed move leaves the map intact. Conflicting customized rows abort the packet.
- `removeReferences` detaches explicit rows from a place. Supply `{from, group, keys}` after checking the saved rows against their known previous defaults. Only that place's named associations are removed. Catalog entries, any copies held on character sheets and references at other places remain available. Repeated detachment is idempotent. Omitted maps, places, fields and contents stay intact. A patch never grants entries to player sheets or publishes assets.

A contact patch with `archived: true` hides the template from the people catalog. Existing table objects, folder entries and map references can still resolve its key. Use `archived: false` to list the contact again. A migration should match the exact former generated template before retiring it.

## Artwork, persistence and verification

Inspect the actual image first. Reuse approved artwork or generate it through the
image tool when authorized. Store raster images under `images/` or `assets/`;
do not embed data URLs in map packets. Verify assets at the actual page's origin:
local files are not served assets on the published site. `preview` checks that
every new image loads there; missing images block the whole apply.

Validation rejects missing locale pairs, unknown keys, duplicates, out-of-range
coordinates, invalid quantities, unsupported fields and unsafe asset paths. Apply
is one account-scoped browser-storage write after validation. A single previous
preparation backup is kept under the same storage key plus `:before-code-apply`;
backup failure aborts the mutation. The map and library refresh after success.

Verify `result.snapshot`, then inspect the map in Microsoft Edge: pin positions,
one opened place, populated sections and the currently selected locale. Supply a
screenshot when the task changed visible content. Distinguish prepared JSON,
successful browser apply, published app/assets and actual player grants.

Tests: `node tests/gm-map-preparation.test.cjs`; the Edge map suite exercises the
browser API with an isolated master account and verifies persistence/readback.

### Подсказки ведущему при выборе точки

В `places[].cues` можно передать короткую деталь для устного описания места. Пишите короткими фразами по 2–5 слов. Запах можно перечислить через запятую («рыба, мокрая сеть»), звук передать действием («скрип половицы»), приметный предмет описать в sight. Выберите одну-две детали, которые герои могут заметить прямо сейчас. Если в источнике нет характерной детали, пропустите поле. Сюжетные секреты не включайте. Для творческой импровизации по запросу мастера учитывайте время и обстоятельства сцены.

При подготовке точки представьте момент у порога. Как бы мастер дал почувствовать именно это место с закрытыми глазами? Укажите источник звука и действие («скрипит цепь», «вода капает в ведро»), для запаха — один-два узнаваемых источника. Видимая деталь должна давать игроку предмет или направление, куда можно посмотреть. Выбирайте ощущения по месту. Здесь нет обязательного набора значков. Атмосферные заготовки для импровизации не утверждают новый канон.

Для возможной встречи есть отдельный ключ `social` / `socialUk`: кто замечает героев и что может сделать («Плувий окликает вошедших»). Отличайте это от фонового гула голосов. Оставляйте исход встречи открытым.

Ключи: `sight` (вид), `sound` (звук), `scent` (запах), `temperature` (тепло или холод), `touch` (телесное ощущение). Каждое переданное поле требует украинскую пару с суффиксом `Uk`, до 160 символов на язык. Например, для таверны:

```json
{"id":"tavern","cues":{"sight":"Картина в глубине зала","sightUk":"Картина в глибині зали"}}
```

Пропущенные поля сохраняются. Для удаления одной подсказки передайте две пустые строки. Применяйте обычный цикл read → preview → apply → readback.
