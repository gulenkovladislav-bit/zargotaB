# Проверка / Перевірка · 2026-12-04

RU: Проверяется локальная рабочая копия, не опубликованный сайт. Edge с отдельным временным профилем, тестовые герои на отдельном origin, внешние соединения блокируются CSP. Физический телефон не проверялся.

UK: Перевіряється локальна робоча копія, не опублікований сайт. Edge з окремим тимчасовим профілем, тестові герої на окремому origin, зовнішні з’єднання блокуються CSP. Фізичний телефон не перевірявся.

Commands:

```sh
node scripts/export-approved-ui-icons.cjs
node scripts/build-gm-sheet-styles.cjs --check
node tests/ability-icon-contract.test.js
node tests/damage-icon-surfaces.test.js
node scripts/review-approved-ui-icons.cjs
```

The export validates alpha for every PNG. The visual test covers 320/390px phone screens, the real bestiary ability list and detail, a real character ability card, the GM hosted panel, RU/UK labels, reduced motion, rapid path changes, mid-entry closing, re-entry, keyboard Escape and unchanged hero objects. The structured result is `review.json`. Screenshots were inspected, including light/dark icon backgrounds and 20/32/40px display sizes. Slot symbols use 44px in the path concept because their cells are too fine at 20px.

An additional run of `node tests/prepared-spells-model.test.js` fails with `ReferenceError: characters is not defined` in the test VM's `findCharacterCatalogSpell`. That function and the prepared-spell model were not edited in this task. This failure is recorded separately; the complete repository test suite is not claimed to pass.

RU: Бонусы пути — демонстрационные категории, без назначения и числового обещания. Настоящие листы, сюжет и данные мастера не менялись. Публикации не было.

UK: Бонуси шляху — демонстраційні категорії, без призначення й числової обіцянки. Справжні аркуші, сюжет і дані майстра не змінювалися. Публікації не було.
