# Approved painterly UI icons — 2026-12-04

28 transparent 256 × 256 PNGs: 3 actions, 16 effect categories, 9 potential bonus symbols.

RU: Короткое действие — утверждённый захват в перчатке (вариант 4). Длинное действие — меч; реакция — возвращающаяся стрелка со вспышкой. Знаки бонусов обозначают категории возможностей и сами по себе не задают числовые награды.

UK: Коротка дія — затверджене захоплення в рукавичці (варіант 4). Довга дія — меч; реакція — зворотна стрілка зі спалахом. Знаки бонусів позначають категорії можливостей і самі собою не задають числових нагород.

Approval record and original concept sheets: `docs/art-references/action-icons-20261204/README.md`.
Background/text removal: built-in ImageGen, genuine alpha output; exact prompts in `docs/art-references/action-icons-20261204/alpha-export-prompts.json`. The four alpha source PNGs are saved beside the approval record under `alpha-sources/`.

Export command: `node scripts/export-approved-ui-icons.cjs`. This slices the alpha sheets, bounds each silhouette and fits it into 256px with padding; it does not remove backgrounds or repaint icons. `manifest.json` records labels, paths, source sheets and cell coordinates. ImageGen extraction can slightly change strokes; exported silhouettes were compared visually with the approved concepts.

Existing assets reused, not overwritten:
- `images/ui/catalog/damage/*.png` — 14 damage types.
- `images/ui/stats/*.png` — character attributes and derived stats.
- `images/ui/mobile-skills/source-*.png` — personal skill, trait, mastery, folio, codex, ritual.

For uncertain paths these existing assets are rendered with CSS grayscale. Paths do not grant bonuses. Current slot symbols include small cells and a plus sign: use them at 40–48px alongside a label; at 20px use a simple source icon plus a text value instead.

Local real-card verification: `http://127.0.0.1:18806/?view=bestiary`, `?view=skills`.
Local path concept: `http://127.0.0.1:18806/` → Lore → Paths in mist.
Run with `ZG_PREVIEW_PORT=18806 node scripts/preview-linin-paths.cjs`.
The preview uses disposable local fixtures and a CSP that blocks external connections.
