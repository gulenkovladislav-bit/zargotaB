# Атлас игровых обозначений / Атлас ігрових позначень

RU: 282 изображения и ячейки атласа в 27 группах, с русскими и украинскими подписями. Включены 28 новых принятых мазковых значков, характеристики, урон, источники способностей, состояния, существа, угрозы, слава, время, травмы, снаряжение, навигация, монеты и прежние варианты. Форматные дубликаты не повторяются. Индивидуальные иллюстрации предметов, заклинаний, персонажей и сцен не входят в этот обзор. Старые рисунки представлены как существующие исходники, а не как заново утверждённые варианты. Полосы эффектов стола показаны целиком.

UK: 282 зображення та комірки атласу у 27 групах, із російськими й українськими підписами. Включено 28 нових схвалених мазкових значків, характеристики, шкоду, джерела здібностей, стани, істот, загрози, славу, час, травми, спорядження, навігацію, монети й попередні варіанти. Форматні дублікати не повторюються. Окремі ілюстрації предметів, заклять, персонажів і сцен не входять до цього огляду. Старі малюнки подано як наявні джерела, а не як повторно затверджені варіанти. Смуги ефектів столу показано повністю.

## Решение пользователя / Рішення користувача

RU: Для типов воздействия оставляем название без расшифровки через действия союзника и другие примеры. «Хаос» вместе с подписью «Развитие способности» — обсуждаемая идея для «Непримиримости хаоса». Её привязка к пути правды, отдельная механика нестабильности и бонусы путей не утверждены. Атлас не меняет листы героев или приложение.

UK: Для типів впливу залишаємо назву без пояснень через дії союзника та інші приклади. «Хаос» разом із підписом «Розвиток здібності» — обговорювана ідея для «Непримиримості хаосу». Її зв’язок зі шляхом правди, окрему механіку нестабільності й бонуси шляхів не затверджено. Атлас не змінює аркуші героїв або застосунок.

## Files and validation

- `index.html`: searchable local atlas, grayscale/color toggle, previous-version filter. Relative image paths support file viewing and the repository preview server.
- `manifest.json`: exact asset paths and bilingual review labels; not a runtime registry.
- `01-*.png` through `09-*.png`: all groups as nine contact sheets.
- `validation.json`: Edge checks for images, search, filters and 390px layout.
- Rebuild HTML/manifest: `node scripts/build-icon-atlas.cjs` from the repository root. Contact sheets require a separate browser capture.

Source: `/Users/merkov/Documents/GitHub/zargotaB`, branch `main`, HEAD `84322b26add55d35e9131f3f9d4b75721f3c5ddc`, 3799 dirty files before this task. Audit run normally and with explicit `--source`. Transfer mode: `explicit-file-list`, same working copy, no transfer. Included: this folder and `scripts/build-icon-atlas.cjs`. Excluded: application code, character data, lore, other existing work. No commit or publication.
