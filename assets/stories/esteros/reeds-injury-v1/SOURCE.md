# Reeds token injury overlays

Generated with the built-in image_gen tool on 2026-11-15. Original alpha channels preserved. Applied as clipped overlays inside the existing token frame, never composited into a character portrait.

- `blood-drops.png`: source `exec-cba76195-6fb9-42ef-bee2-4194a8511c07.png`.
- `three-claws.png`: source `exec-2c776525-7039-40fa-a059-8a6be69ffc2d.png`.
- Both source files remain under `/Users/merkov/.codex/generated_images/01a1add8-c275-7143-98f9-d75a6e45e790/`.
- Playback: both overlays on every confirmed hit; ordinary blood fades over nine seconds and claw marks over 3.4 seconds. A fatal hit holds the claw decal for the death transition.
- Heartbeat: existing `assets/stories/audio/esteros/heartbeat-bite-v1.wav`, CC0 by bart, provenance in the adjacent source JSON. Loop played at 0.72 rate, no overlap between hits; removed on scene departure or episode exit.

## Exact generation prompts

### Blood droplets
Use case: stylized-concept. Production PNG alpha overlay for a dark painterly fantasy RPG circular character token. Create ONLY scattered soft out-of-focus dark crimson blood droplets and a few small smeared droplets on transparent background. Square 1024x1024 composition. Distributed across the entire central circular region, irregular sizes, airy transparent gaps so the underlying face stays readable; stronger clustered drops near upper left and lower right, a few droplets across the middle. Gently blurred edges baked into the image, muted wine red and deep dried burgundy, restrained wet highlights, natural painterly texture. This is an abstract damage decal, not a wound. No person, face, skin, anatomy, portrait, token, circle outline, frame, scenery, text, black background or checkerboard painted into the image. Genuine transparency everywhere between droplets. Leave an outer transparent margin. One single overlay asset.

### Three claw marks
Use case: stylized-concept. A single production transparent PNG damage decal for a dark painterly fantasy game circular character token: EXACTLY THREE long parallel slightly curved bloody claw swipe marks, running diagonally from upper left to lower right, three distinct streaks of dark crimson blood with irregular tapered ends, a few fine red splashes and small droplets. Entire composition centered inside a square with transparent margins. Bloody painted scratches on empty transparent space, NO visible skin or tissue, no open wounds, no face, no monster, no claws themselves, no background, no frame, no text. Deep burgundy and muted vermilion; natural rough painterly texture, soft feathered edges rather than neon, readable when reduced to a small token. Three strokes across most of the central area with generous transparent space between them so the portrait underneath is visible. True alpha transparency.
