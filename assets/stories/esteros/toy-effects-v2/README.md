# Smoke atlas

Generated with the built-in image_gen tool on 2026-11-21. RGBA atlas, four equal cells in a 2 × 2 layout. Used by the shared finale renderer for the approved effects preview; source image remains in Codex generated_images.

Prompt: four isolated dense volumetric charcoal-violet smoke puffs, transparent background, precise 2 × 2 equal cells, irregular soft turbulent edges, top-left lighting, no objects or lettering. Full prompt is in the task conversation.

The renderer samples each atlas cell directly without changing the original bitmap. A cached canvas overlay gives the smoke a charcoal-violet tint at runtime. It expands, rotates and fades the puffs around the impact point; the white flash is composited separately.

## Soul veils / Покровы душ / Покрови душ

RU: `soul-veil-atlas.png` — нарисованный встроенным image_gen атлас с прозрачностью, 1254 × 1254, четыре равные ячейки. Верхние две — рваные призрачные покровы, нижние — силуэты освобождённых душ. Используется только в тестовом просмотре; исходный PNG сохранён без изменений.

UK: `soul-veil-atlas.png` — намальований вбудованим image_gen атлас із прозорістю, 1254 × 1254, чотири рівні комірки. Верхні дві — рвані примарні покрови, нижні — силуети звільнених душ. Використовується лише в тестовому перегляді; початковий PNG збережено без змін.

Generation: built-in image_gen, 2026-11-21. Source: exec-698669dd-89f8-4655-9ae8-2805f947cddd.png.
Prompt: Four isolated sprites in a transparent equal 2×2 atlas. Top row: two horizontal broad tattered violet spectral silk veils with porous edges, hollow folds and transparent holes. Bottom row: two distinct vertical humanlike shrouds, suggested empty hoods and shoulders, lower folds dissolving into vapor. Sorrowful liberation, muted smoky violet and dusty lavender, rare pearl-white edges. No background, lettering, worms, bright round heads with tails, neon cables or cartoon ghosts.

Runtime (current): compact magic packets use the top-row textures while flying from the crown into undead tokens. Only after contact and a brief absorption do bottom-row ghost figures emerge from those tokens and ascend on spiralling paths. Both retain uniform scale and use subtle raster-row flutter, blur and glow. Packets reach hosts in 620–835 ms; each host blooms for roughly one second, with its ghost emerging 650 ms after contact. Preview duration is 4600 ms, including a 2600 ms ascent. The shared clock supports pause and cancellation.
