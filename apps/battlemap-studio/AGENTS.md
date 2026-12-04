# Zargota Battlemap Studio — agent entry point

This is a separate offline Mac application, not the site's live GM preparation
database. Read `docs/AGENT_API.md` and use `scripts/battlemap.mjs` or its local
transaction API. Never edit autosave/connection/media storage directly.

1. Run `status`, then `read`; keep the exact live revision and stable layer IDs.
2. Export the full source artwork with `asset ID --out PATH` and inspect it.
   Coordinates are normalized against that full image, never a cropped screenshot.
3. Prepare a sparse command packet. Use polygons or soft brush strokes, or import a
   same-aspect white-on-black PNG mask and use `mask.raster`. Erase holes protect
   rocks, islands, structures and banks. Direction strokes follow the watercourse.
   Choose the water, grass or light effect via `params.profile`. A `mask.fill` seed selects
   connected source color. Coast guides use `kind: "shore"`. See the portable
   brush profile section in `docs/AGENT_API.md` for a one-sided surf strip.
4. `preview packet.json` validates the whole batch and displays it in the editor
   without changing the saved scene or the TV output. Inspect the rendered result
   with `capture --target editor --out PATH.png`. The user authorizes the work;
   preview is an inspection tool, not an extra permission gate.
5. `apply PREVIEW_ID --revision N --request-id UUID` commits atomically. Check its
   fresh state, then `read` again. If the revision changed, re-read and rebase;
   never overwrite another edit or retry a stale patch blindly.
6. Export a portable `.zargotamap` when requested. `show` changes the players'
   display explicitly. Editing the draft must not replace their current scene.

For a map collection, read `library` to discover card IDs, ordered stage IDs
and the catalog revision. Use `library-action PACKET.json --bundle FILE` to
add a prepared scene directly to the library. This preserves the master's
open draft and the players' screen. Read the catalog again to verify the save.
Only use `variant.present` when a change to the players' screen is intended.

`map.set` for a different image clears layers/view; it is not a way to change a
mask. Keep unrelated layers, IDs, grid calibration and locks. Every modifying
batch goes through the same undo history as manual editing. Reuse a request ID
only to retry the exact same apply after an ambiguous network response.

No API key is required for these local operations. There is no built-in language
model or automatic semantic segmentation service: an agent can use its vision to
prepare geometric masks or supply a raster mask produced by an authorized tool.
The connection descriptor contains a temporary local bearer credential: do not
print its token, commit it, send it to external services or include it in images.

All user-facing text has RU/UK variants. Technical command names stay English.
Implementation boundaries: pure model, renderer/masks/shaders, UI, desktop host,
and transaction service. Tests and build instructions are in README.md.
