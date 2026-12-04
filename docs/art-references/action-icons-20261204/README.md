# Одобрение иконок · 2026-12-04

Источник решения: пользователь в текущем чате: «сохрани, что мы всё принимаем, только сейчас отдельно короткое действие дай мне в конце пять вариантов разных».

## Принято / Прийнято

- Общая бесцветная живописная манера: крупные мазки, ясные силуэты на тёмном фоне. / Загальна безбарвна живописна манера: великі мазки, чіткі силуети на темному тлі.
- Длинное действие — меч; реакция — возвращающаяся угловая стрелка со вспышкой. См. `accepted-actions-reference.png`. Центральное короткое действие на этом листе НЕ утверждено. / Довга дія — меч; реакція — зворотна кутова стрілка зі спалахом. Центральну коротку дію на цьому аркуші НЕ затверджено.
- Все 16 типов воздействия на `accepted-impact-types.png`. / Усі 16 типів впливу на цьому аркуші.
- Дополнительные знаки на `accepted-additional-reference.png`: места для фолианта, кодекса и обряда; заряд; восстановление; концентрация; дальность; число целей; длительность. Старые короткое действие и реакция в верхнем ряду этого листа заменены последующим обсуждением. / Додаткові знаки: місця для фоліанта, кодексу й обряду; заряд; відновлення; концентрація; дальність; кількість цілей; тривалість. Старі коротка дія й реакція у верхньому ряду цього аркуша замінені подальшим обговоренням.
- Показанные существующие характеристики, источники способностей и 14 типов урона — см. `existing-stats-and-sources.png`, `existing-damage-types.png`. / Показані наявні характеристики, джерела здібностей і 14 типів шкоди — див. відповідні аркуші.

Это одобрение рисунков. Оно не означает назначения бонусов героям, подключения иконок в интерфейс или публикации. / Це схвалення малюнків. Воно не означає призначення бонусів героям, підключення іконок до інтерфейсу або публікації.

## Короткое действие: утверждён вариант 4 / Коротка дія: затверджено варіант 4

Окончательный выбор пользователя: «Очень четвертое, четвертое давай». Утверждён `short-action-04-grasp.png` — захват в перчатке. / Остаточний вибір користувача: варіант 4. Затверджено `short-action-04-grasp.png` — захоплення в рукавичці.

1. `short-action-01-wing.png` — взмах крыла / помах крила.
2. `short-action-02-moment.png` — миг, песочные часы / мить, пісочний годинник.
3. `short-action-03-flash.png` — вспышка / спалах.
4. `short-action-04-grasp.png` — захват в перчатке / захоплення в рукавичці.
5. `short-action-05-impulse.png` — быстрый импульс / швидкий імпульс.

Варианты 1, 2, 3 и 5 сохранены только как история поиска. Предыдущие открытые кисти с ошибками пропорций не использовать как утверждённые исходники. / Варіанти 1, 2, 3 і 5 збережені лише як історія пошуку. Попередні відкриті кисті з помилками пропорцій не використовувати як затверджені вихідні зображення.

## Provenance and validation

### Подготовка и проверка / Підготовка та перевірка

RU: По поручению пользователя подготовлены 28 отдельных прозрачных PNG в `images/ui/brush-v2/`. Действия и воздействия подключены к локальным настоящим карточкам; у личной способности знак действия показан рядом с классификацией, сохраняя её собственную картину. Концепт пути с ромбиками и пояснениями возможных приобретений доступен только через изолированный предпросмотр. Подбор бонусов в нём демонстрационный, не утверждённая механика Лин’Ин.

UK: За дорученням користувача підготовлено 28 окремих прозорих PNG у `images/ui/brush-v2/`. Дії та впливи підключені до локальних справжніх карток; біля класифікації особистої здібності показано знак дії зі збереженням її власної картини. Концепт шляху з ромбами й поясненнями можливих надбань доступний лише через ізольований попередній перегляд. Добір бонусів у ньому демонстраційний, це не затверджена механіка Лін’Ін.

Runtime entry points: `http://127.0.0.1:18806/`, `?view=skills`, `?view=bestiary`. Script: `ZG_PREVIEW_PORT=18806 node scripts/preview-linin-paths.cjs`. The prior preview on 18805 can remain open independently.

Exports and commands: `images/ui/brush-v2/SOURCES.md`; alpha removal prompts: `alpha-export-prompts.json`; real UI screenshots and structured check result: `checks/`.

Implementation source audit: same worktree, HEAD and branch as below; 3739 dirty files before preparation. Included: `images/ui/brush-v2/`, this reference folder, icon resolver changes in `index.html`, `bestiary-mobile-skills.js`, action glyph in `character-mobile-skills.js` and CSS, regenerated `gm-sheet-styles.js`, local preview/export/review scripts. No character transactions, storyline edits, commit or publication.

Built-in ImageGen; prompts for the five alternatives are in `prompts.json`. The sheets are presentation concepts with dark backgrounds and labels, not isolated transparent production assets. Existing comparison sheets were rendered from project PNGs with grayscale CSS.

Source worktree: `/Users/merkov/Documents/GitHub/zargotaB`; HEAD `84322b26add55d35e9131f3f9d4b75721f3c5ddc`; branch `main`; 3721 dirty files before this change. Transfer mode: explicit-file-list, only this new folder, no worktree transfer. No application code modified. Images visually reviewed; copied files verified against source bytes.
