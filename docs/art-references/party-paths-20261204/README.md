# Пути героев / Шляхи героїв · 2026-12-04

RU: По просьбе автора заполнены 15 возможных путей пяти героев: названия, короткие описания и иконки. «Проклятое сердце» включает проклятие. Неопределённые восстановление и развитие черты Лин’Ин не представлены как обещанные бонусы; сверхтяжёлые доспехи Евана пока не закреплены за ветвью. Просмотр не выбирает путь и не выдаёт способности.

UK: На прохання автора заповнено 15 можливих шляхів п’яти героїв: назви, короткі описи й іконки. «Прокляте серце» містить прокляття. Невизначені відновлення та розвиток риси Лін’Ін не подано як обіцяні бонуси; надважкі обладунки Евана поки не закріплено за гілкою. Перегляд не обирає шлях і не надає здібностей.

Data: `lore/path-preparation-20261204.json`. Master-only unresolved notes are not in the live payload. All five canonical sheets initially had no narrativePath. Writes used the existing character-patch transaction, private backups and server history verification. Only narrativePath.visions changed. Saved revisions: lin-yin 40, evan 55, esteros 158, melissa 30, vrotik 37.

Renderer: local `character-path-details.js/css`, called by the actual shared lore sheet. Not deployed by this task. The local preview at port 18807 uses disposable fixtures from the same prepared content; `?hero=melissa`, `?hero=evan`, `?hero=esteros`, `?hero=vrotik` select heroes. The usual local application on port 18804 can read the saved real sheets. Other heroes currently retain the common mist paintings; Lin’In uses her approved three images. No new path paintings were generated.

Validation: 28 character-patch tests passed, including stale-path protection, preserving existing choices/offers/abilities and verified master writes. Browser captures use Edge and the actual lore renderer; full review is in `scripts/review-party-paths.cjs`.

Source: `/Users/merkov/Documents/GitHub/zargotaB`, `main`, HEAD `84322b26add55d35e9131f3f9d4b75721f3c5ddc`, 3920 dirty files before work. Explicit-file-list, no worktree transfer. Included: path preparation data, lore ledger, shared path renderer and index wiring, isolated preview, operator tool/docs/tests and these captures. No episode changes, commit or deployment.
