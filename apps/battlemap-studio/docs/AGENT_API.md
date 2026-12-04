# Battlemap Studio: agent editing contract

This application exposes the same transactional project operations to its UI and
automation client. Use these operations instead of clicking every control,
rewriting a saved project, or editing application storage directly.

An agent can import an image, inspect it, describe a water or grass region as a
polygon or raster mask, add flow guides, adjust effects, and prepare a scene for
display. A natural-language model or automatic segmentation service is **not**
bundled. The external agent supplies the visual interpretation; the application
validates, renders, saves, and presents its commands.

## Ownership and state

- **Editor project:** current, versioned draft; all edits increment `revision` once
  per command batch, including a batch containing multiple strokes or layers.
- **AI preview:** a candidate derived from a specific editor revision. Preview is
  not an apply and is not a save.
- **Presentation:** a separate snapshot sent to the player window. Editing or
  previewing a draft must not replace the scene currently visible to players.
- **Portable saved bundle:** project plus its raster assets. Exporting a bundle is
  distinct from modifying the running project or changing the television output.

Stable project and layer IDs identify objects across every operation. Discover
existing IDs first and update those IDs; do not create duplicate material layers
each time a request is retried. Never silently replace another layer's mask.

## Live fog zones

Launch the macOS app with `--fog-tool` to select the fog brush in the editor.
Opening it leaves the draft and any current player output intact. Use the
editor's new-zone action to prepare another independently revealable area.

A zone is a `fog` layer with `params.profile: "concealment"`. Its mask follows
the same image coordinates as material masks. Set `enabled: true` to start the
zone covered. Optionally place its GM-only map button with
`params.zoneAnchor: [x, y]` in normalized source coordinates. Give each layer
a stable ID and names in Russian and Ukrainian.

For isolated pockets, give each zone its own mask with a dense white core,
soft gray edges and black outside the bank. Unpainted landmarks stay visible
even after `fog reset`. Set `params.fogStyle` to `"sea-bank"` for coastal
banks with feathered, wind-blown edges. Omit it or use `"standard"` for
the original fog. The style travels with the map in its portable bundle.

To conceal the entire frame, author complementary grayscale coverage masks
whose alpha values sum to 255 at every pixel. All closed zones share one opaque,
moving fog surface. The ordinary `mist` profile remains available for atmospheric
haze. The master can toggle any zone independently while presenting the scene.

`node scripts/battlemap.mjs fog list` reads the current output and zone IDs.
Use `fog open ID`, `fog close ID`, or `fog reset` to cover every zone again.
The corresponding request takes `presentationId` and `expectedRevision` from
`presentation.fog.id` and `.revision`, and `snapshotId` from
`presentation.librarySource?.snapshotId` (null for a draft presentation).
Supply `zoneId` and a boolean `hidden`; a null zone with `hidden: true` resets
all zones. On conflict, reread the presentation before choosing another action.
Library progress belongs to that exact card, stage and saved snapshot. Showing
that stage again restores progress, including after restarting the application.
Presenting the draft starts a separate session. Exported scene bundles retain
their authored starting conditions.

## Rehearse on the GM screen

With the player output closed, use `POST /api/rehearsal` with
`{expectedDraftRevision}`. The response is the full state with a
`rehearsal` field. Its project represents the GM
monitor, while `presentation.project` stays null. A draft that still
matches its saved library stage resumes that stage's switches. Other drafts
start from their authored settings. The draft, undo stack and saved playback
progress stay intact while rehearsing.

Use the same `/api/fog-zone` and `/api/live-effect` requests as during play,
taking the group IDs, revisions and optional library snapshot ID from
`rehearsal`. After choosing the target display, send `POST /api/start-rehearsal`
with `{id, fogRevision, effectRevision, displayId}`. Pass `rehearsal.id` and
the revisions of `rehearsal.fog` and `rehearsal.effects`, using 0 for an
absent group. The first player frame includes all rehearsed switches. Saved
library stages record those switches together when the show starts. A new
draft revision, another active presentation, or a stale control revision
invalidates the start request. Read the returned live group IDs before making
further changes.

## Live effect switches

Use the optional boolean `layer.interactive` to put a painted material on the
GM's live control panel. It is supported by `layer.add` and `layer.update`.
Painted fires are included by default for compatibility with existing maps.
An explicit `false` hides that switch. Use a bilingual layer name to identify
each individual brazier, torch, light or other controllable area. An initially
unlit torch uses `enabled: false`. Rain and snow may be assigned explicitly.
Concealment zones remain under the fog controls.

While a scene is on screen, read `presentation.effects.{id,revision}` and its
`presentation.project.layers` from `GET /api/state`. Post `presentationId`,
`expectedRevision`, `snapshotId` (null for a draft), `layerId`, and a boolean
`enabled` to `POST /api/live-effect`. Use the ID and revision of the effects
group and the current `presentation.librarySource.snapshotId` for a library
stage. A stale command, blackout or calibration returns HTTP 409. Effects and
fog have independent revisions. Library stages resume their switches for the
exact saved snapshot. Presenting a draft starts from its authored values.
To guard an explicit draft presentation against intervening edits, pass
`expectedDraftRevision` to `POST /api/present`.

Use `node scripts/battlemap.mjs effect list`, `effect on LAYER_ID` or
`effect off LAYER_ID` to inspect and operate these switches from the CLI.
Launch the macOS app with `--show-console` to open the GM controls directly.

## Editing workflow

### Map library

`node scripts/battlemap.mjs library` reads the persistent catalog. Each map
has a stable ID, two localized names and captions, and an ordered `variants`
array. Each variant points to a complete saved project with its own artwork,
mask geometry, layer settings, camera and grid. `GET /api/library` returns
the same catalog. List entries include asset descriptors for previews.

For the editor's normal Save action, read `draftLibrarySource` from
`GET /api/state`. Opening a stage or saving a draft into the library sets its
`mapId`, `variantId`, `snapshotId` and `savedDraftRevision`. Edits retain the
destination across restarts. A standalone import starts with a null destination.
To save edits to the bound stage, send `variant.replace` with both IDs,
`expectedSnapshotId` from that binding, the catalog's `expectedRevision`, and
the current `expectedDraftRevision`. A changed destination or saved snapshot
returns a conflict. Reading a bundle into the library does not bind the editor.

Use `library-action PACKET.json` or `POST /api/library` with the most recently
read catalog `expectedRevision`. The operations are:

| Operation | Other fields |
| --- | --- |
| `map.create` | Map names and captions, optional `variantName`, `variantNameUk`, `variantCaption`, `variantCaptionUk` |
| `variant.add` | `mapId`, stage names and captions |
| `variant.replace` | `mapId`, `variantId`, stage content |
| `map.edit`, `variant.edit` | Target IDs and changed `name`, `nameUk`, `caption`, `captionUk` |
| `map.archive` | `mapId` of the existing card to remove from the active catalog |
| `variant.move` | Target IDs, zero-based destination `index` |
| `variant.open` | Target IDs, `expectedDraftRevision`. Opens in the editor with undo |
| `variant.present` | Target IDs and optional `displayId`. Shows this saved version in the player window |

`map.archive` removes the identified card from the active catalog in one
revision and retains its metadata, snapshots, media and fog progress on disk.
It returns `MAP_IN_USE` (409) if the editor or player currently links to that
card. Undo can recover the content of a previous draft from an archived card
as a standalone draft. After an ambiguous response, reread the catalog before
retrying. This operation targets a stable map ID, even when cards share a name.

When stepping from the currently displayed stage, include `expectedPresentation`
with `mapId`, `variantId`, `snapshotId` from `presentation.librarySource` and
the current `displayId`. A change to that output, blackout, or active ruler can
return `PRESENTATION_CHANGED`. Read the current output before choosing another
stage. Direct selection of a specific stage can omit this guard.

To create, add or replace from the applied draft, supply its
`expectedDraftRevision` from `read`. Alternatively, supply a portable
`.zargotamap` using `--bundle PATH` (HTTP field `bundle`). This lets an
agent file a prepared map during a session without changing either window.
For instance, after reading catalog revision 3 this packet appends one stage:

```json
{
  "op": "variant.add",
  "expectedRevision": 3,
  "mapId": "<ID from library>",
  "name": "Ночь",
  "nameUk": "Ніч",
  "caption": "Маяк после заката",
  "captionUk": "Маяк після заходу сонця"
}
```

Run `node scripts/battlemap.mjs library-action stage.json --bundle night.zargotamap`
then `library` again and verify the ID and position. After a conflict or
an ambiguous response, read the catalog before any retry. A library save and
a change to the players' screen are separate operations.

To bring a prepared card to the front on macOS, use its verified ID from
`library` with `open -n -a "/Applications/Zargota Battlemap.app" --args --library-map=MAP_UUID`.
Append `--library-stage=VARIANT_UUID` to select a specific variant within that card.
The running instance selects the card in the editor's library and preserves the draft
and player output. An open confirmation dialog takes precedence.

1. Read the current project and its revision, existing layers, image dimensions,
   grid calibration, and presentation state.
2. Inspect the **source image**, not a scaled editor screenshot, when computing
   image coordinates. A screenshot can still verify the resulting composition.
3. Build a narrow command batch. Use a new stable layer ID only when a new layer is
   intended. Add both `name` and `nameUk` if naming an object yourself.
4. Preview against the revision read in step 1. Preview must validate every
   command and asset before any mutation. Inspect the resulting mask and render.
5. Apply that preview at the same expected revision. If the project changed, read
   again and rebase the intended commands. Do not automatically replay a stale
   whole-scene operation over intervening user edits.
6. Read back and compare the target layer, mask, effect parameters, and revision.
   Save and/or present only when those actions belong to the user's request.

User authorization to prepare an entire scene can include applying the resulting
commands. A preview is a verification mechanism, not an additional consent gate.

`docs/project.schema.json` describes project JSON and its `$defs.commands`
describes command arrays. `src/model.mjs` is the authoritative validator and
reducer. Transport credentials stay outside Git.

## Connect and use the CLI

The desktop application must be running. Its private `connection.json` contains
the loopback `baseUrl` and a per-session bearer `token`. The service binds only to
`127.0.0.1`. The connection file is a credential: do not commit it, copy it into a
project bundle, paste it into a chat, or send it to a remote image/model service.

Run from the application source directory:

```sh
node scripts/battlemap.mjs status
node scripts/battlemap.mjs schema
node scripts/battlemap.mjs read
node scripts/battlemap.mjs import /absolute/path/source-map.png
node scripts/battlemap.mjs asset ASSET_ID --out /absolute/path/source-for-inspection.png
node scripts/battlemap.mjs preview /absolute/path/water-packet.json
node scripts/battlemap.mjs capture --target editor --out /absolute/path/water-preview.png
node scripts/battlemap.mjs apply PREVIEW_ID --revision 3 --request-id UNIQUE_REQUEST_ID
node scripts/battlemap.mjs read
node scripts/battlemap.mjs export /absolute/path/prepared-scene.zargotamap
```

The import command returns an Asset descriptor; import alone does not replace the
current image. A source-image import is followed by an explicit `map.set` command.
A mask import is followed by `mask.raster` for the intended layer.

`preview` reads a packet containing `expectedRevision` and `commands`, not a bare
command array. Replace the example revision and IDs with actual readback values:

```json
{
  "expectedRevision": 3,
  "commands": [
    {
      "type": "layer.update",
      "id": "water-main",
      "patch": { "params": { "speed": 0.25 } }
    }
  ]
}
```

Other CLI operations: `undo`, `redo`, `open FILE.zargotamap`, `show [DISPLAY_ID]`,
`blackout on|off`, `capture --target player --out FILE.png`, `demo`, and
`launch-url`. `show` changes the player presentation; `open` replaces the editor
project through the service's validated import path. `demo` is a project-changing
operation, not a read-only connectivity test. `launch-url` contains the session
credential and should not be shared.

Connection discovery can be overridden by `--connection /absolute/path/connection.json`
or the `ZARGOTA_BATTLEMAP_CONNECTION` environment variable. The default uses the
desktop application's user-data directory. A stale connection belongs to an older
run; reconnect to the currently running application rather than guessing a port.

## HTTP protocol

All API requests require `Authorization: Bearer <token>`. JSON writes use
`Content-Type: application/json`; asset upload uses raw raster bytes. Browser
media and event-stream URLs also accept the token as a query parameter because
those elements cannot attach a custom authorization header. Other API routes do
not accept a token in the URL.

| Method and route | Request / result |
| --- | --- |
| `GET /api/state` | Fresh `{project, presentation, preview, history, displays, connectionPath, epoch, sequence}`. |
| `GET /api/capabilities` | Command catalogue, coordinate conventions, routes and JSON Schema. |
| `POST /api/assets` | Raw PNG/JPEG/WebP bytes; optional URL-encoded filename in `X-File-Name`; returns Asset. |
| `GET /media/:id` | Original registered raster bytes for source-image inspection. |
| `POST /api/preview` | `{expectedRevision, commands, visible:true}` → `{previewId, baseRevision, project, state}`. |
| `POST /api/apply` | `{previewId, expectedRevision, requestId}` → `{appliedRevision, state}`. |
| `POST /api/cancel-preview` | Revoke the visible editor preview and its apply identifier. |
| `POST /api/undo` / `POST /api/redo` | `{expectedRevision}` → fresh state; revision increases. |
| `GET /api/bundle` | Portable JSON project bundle including registered asset bytes. |
| `POST /api/import-project` | `{expectedRevision, bundle}` → verified imported editor state. |
| `POST /api/present` | `{displayId}` → snapshot the applied editor project to player output. |
| `POST /api/fog-zone` | `{presentationId,expectedRevision,snapshotId,zoneId,hidden}` → fresh state with live fog progress. |
| `POST /api/blackout` | `{blackout:true}` or `{blackout:false}`. |
| `POST /api/close-presentation` | Close the player window and clear its presentation snapshot. |
| `POST /api/calibrate` | `{calibrating:true}` starts a ruler on the current player window. Read back `presentation.ruler.id`. Set false to dismiss. |
| `POST /api/calibrate-display` | `{rulerId,measuredMm}` applies the measurement immediately and saves the display scale for future stages on this Mac. The shown field must be unlocked. |
| `GET /api/capture?target=editor` | PNG screenshot of the editor; native desktop capture required. |
| `GET /api/capture?target=player` | PNG screenshot of player output; player window must exist. |
| `GET /api/events` | Server-sent events with fresh snapshots. |

An external AI preview is visible by default; the UI's own small edits use
`visible:false`. Applying persists the project before success is reported.
Previews expire after 15 minutes and are invalidated by intervening edits, undo,
redo or project import. The service keeps a bounded history and preview cache.

`sequence` orders all live-state changes within one `epoch`, including previews
and presentation changes which do not advance the project's revision. A client
must not overwrite a newer event snapshot with an older HTTP response. Project
`revision` remains the mutation precondition; sequence is not an edit revision.

Use a unique `requestId` for each apply, and reuse that exact ID when retrying the
same apply after a transport interruption. Within the same live session the
service returns an idempotent receipt instead of applying twice. A reused request
ID with different preview/revision data is rejected. Read back after a reconnect;
idempotency receipts are not a substitute for a persistent audit log.

## Coordinates and masks

Coordinates use the entire uncropped imported image, top-left `[0, 0]`,
bottom-right `[1, 1]`. Convert source pixel coordinates as:

```text
x = sourcePixelX / imageWidth
y = sourcePixelY / imageHeight
radius = brushRadiusInSourcePixels / imageWidth
```

Both stroke radius and polygon feather are fractions of image **width**, not the
current editor viewport. Zoom, pan, rotation and an HDMI display's physical size
do not change stored mask coordinates. The renderer accounts for aspect ratio.

A material mask has a raster baseline and ordered vector edits:

```json
{
  "strokes": [],
  "polygons": [],
  "raster": null
}
```

- A white raster pixel reveals the effect; black protects the original image.
  Raster masks use the full-image extent and must match its aspect ratio within
  0.5%, though their resolution can differ. Prefer lossless PNG for masks.
- `add` marks reveal the effect. `erase` marks remove it, including protected
  rocks, bridges, paths, and shorelines. Later additions may repaint an erased
  area; protection follows standard brush/eraser ordering.
- The reducer stamps an integer `order` on every stroke and polygon. The renderer
  merges both arrays by that order. Callers should omit `order` from commands;
  never infer chronology from the two arrays separately.
- `mask.raster` changes only the raster baseline and preserves vector edits.
  To deliberately replace the complete mask, use `mask.clear` followed by
  `mask.raster` in the same transaction.
- `mask.clear` clears the selected mask, including its raster. It preserves flow
  guides, effect parameters, all other layers, and the source image.
- Flow guides are directed polylines. They use the same normalized coordinates.
  Their `strength` is 0–1. `flow.clear` affects only the targeted layer.

## Example: add a water region, protect an island, and guide a current

This geometry is an illustrative API example, not an automatically correct mask
for any image. Inspect the actual image and replace these points before applying.

```json
[
  {
    "type": "layer.add",
    "layer": {
      "id": "water-main",
      "type": "water",
      "name": "Вода",
      "nameUk": "Вода"
    }
  },
  {
    "type": "mask.polygon",
    "layerId": "water-main",
    "polygon": {
      "mode": "add",
      "points": [[0.35, 0.05], [0.65, 0.05], [0.7, 0.95], [0.3, 0.95]],
      "feather": 0.003
    }
  },
  {
    "type": "mask.polygon",
    "layerId": "water-main",
    "polygon": {
      "mode": "erase",
      "points": [[0.47, 0.4], [0.56, 0.4], [0.56, 0.52], [0.47, 0.52]],
      "feather": 0.001
    }
  },
  {
    "type": "flow.add",
    "layerId": "water-main",
    "flow": { "points": [[0.42, 0.12], [0.4, 0.4], [0.38, 0.8]], "strength": 0.7 }
  },
  {
    "type": "layer.update",
    "id": "water-main",
    "patch": { "params": { "speed": 0.55, "strength": 0.65, "surfaceDetail": 0, "foam": 0 } }
  }
]
```

For an existing layer omit `layer.add` and use its actual ID. For a raster mask,
import that PNG first and supply the returned complete Asset descriptor to
`mask.raster`. Arbitrary `file:`, `http:`, `data:` and remote paths are not project
assets; the desktop host must register imported bytes under `/media/<id>`.

## Command catalogue

| Command | Fields | Scope |
| --- | --- | --- |
| `project.rename` | `name`, `nameUk` | Rename the draft only. |
| `map.set` | `asset` | A new image ID clears its old layers and resets the view. Retains grid calibration. Selecting the same unchanged image is harmless. |
| `layer.add` | `layer` with `id`, `type` | Add one material layer with defaults. Optional complete mask/flow and partial params are accepted. |
| `layer.update` | `id`, `patch` | Patch paired names, enabled, opacity, and/or individual params. Cannot alter ID or material type. |
| `layer.remove` | `id` | Remove only the named layer. |
| `mask.stroke` | `layerId`, `stroke` | Append a brush/eraser mark; one transaction is undoable as one action. |
| `mask.polygon` | `layerId`, `polygon` | Append a filled add/erase region. |
| `mask.fill` | `layerId`, `fill: {mode, seed, tolerance}` | Select a contiguous source color at a normalized [x,y] seed. Tolerance 0–1. It joins the same add/erase timeline as strokes and polygons. |
| `mask.raster` | `layerId`, `asset` or `null` | Replace/remove raster baseline; preserve vector edits. |
| `mask.clear` | `layerId` | Clear this mask only. |
| `flow.add` | `layerId`, `flow` | Add a local direction guide. |
| `flow.clear` | `layerId`, optional `kind` | Remove guides of the requested kind, or all guides on that layer when omitted. |
| `flow.reverseLast` | `layerId` | Reverse the most recently drawn water guide. |
| `grid.update` | `patch` | Change grid appearance/calibration when unlocked. |
| `view.update` | `patch` | Change camera or lock. Unlock in a prior command before camera changes. |
| `playback.update` | `patch` | Update paused and/or volume. |

Supported layer types: `water`, `grass`, `fire`, `smoke`, `fog`, `light`, `rain`, `snow`. Weather starts with a full-map polygon. Toggle a weather layer with `layer.update` and `enabled`. Erase regions of its mask to shelter interiors.

All layers store complete `params`: `speed`, `strength`, `foam`, `gust` are 0–1;
`scale` is 0.1–4; `direction` is degrees from −360 to 360. The renderer interprets
the relevant values for each material. Use narrow partial param updates to
preserve the rest. Optional `surfaceDetail` (0–1) controls water highlights or
the added atmospheric pass for fire, smoke and fog. When absent, it defaults
to 0.25 for water and 1 for the atmospheric materials. To inspect painted-water
transport alone, set both `surfaceDetail` and `foam` to zero and compare a
recognizable source detail before and after reversing its guide. Protect fixed
rocks with mask erasures. For the tall and reed profiles, paint discrete tufts down to their bases.
Each vertically connected mask span bends from its lower edge. A cut through
the mask establishes a separate root for the tuft above the cut.

## Portable brush profiles

Set `layer.params.profile` on water, grass, fog and light layers. Water accepts
`river`, `stream`, `sea` and `shore`. Grass accepts `tall`, `meadow`, `reeds`,
`conifer`, `blades`, `canopy` and `wildgrass`. Light accepts `glow`, `sunshaft`, `moonlight`, `pollen`
and `fireflies`, plus `beacon` for a rotating lantern. Omitting the profile selects `river`, `tall` or `glow`,
respectively. Changing a profile preserves the mask, guides, layer ID and
tuning. Use separate layers for different regions on the same artwork.

- For moving painted clouds, add a fog layer with `params.profile: "sky"` or
  use `skyPreset` from `src/brush-profiles.mjs`. Mask only the sky silhouette;
  cut out roofs, branches and the horizon. `speed` controls drift, `strength`
  sets the distance the source image travels, `direction` selects the downwind
  bearing and `gust` controls the shear between cloud banks. Assign
  `interactive: true` to switch the sky on and off during the presentation.
- For the editor's **Trees** or **Grass** brush, import `vegetationPresets`
  from `src/brush-profiles.mjs` when constructing a local packet. Send
  `{type:'layer.add',layer:{...vegetationPresets.canopy,id:'grove'}}`
  or use `vegetationPresets.wildgrass`. These supply the night coast's tuning.
  Paint each brush with ordinary `mask.stroke`, polygons or a raster mask.
  With `canopy`, separate crowns acquire their own stationary centre. Optional
  fork-to-tip guides refine specific branches while the other crowns keep
  moving. With `wildgrass` the same mask bends the painted grass and places
  tinted grass blades above it. Both passes share the layer's erase, wind,
  visibility and undo controls.

- `conifer` animates painted evergreen boughs. Mask visible foliage, erase
  trunks and foreground obstacles. Without guides, each separate mask island
  bends around its broad interior. For individual boughs, add one `flow.add`
  per limb, with normalized points from its fork along the branch to its tip,
  e.g. `{"points":[[0.22,0.17],[0.24,0.19],[0.26,0.20]],"strength":1}`
  as the command's `flow`. Once there are guides, only nearby painted boughs
  move. The first point is the pin. `params.direction` sets the wind.
- `blades` grows clusters of animated grass blades in the painted area.
  Place small islands around existing clumps and erase bare paths and props.
- `sunshaft` paints warm dappled sunlight. `moonlight` paints cool light through
  the canopy. Place these light layers above moving vegetation and paint soft
  pools across the surfaces that catch the light. Set `direction` in image
  space (0° right, 90° down), `scale` for the width of the openings, and `gust`
  for movement in the canopy shadows.
- `pollen` and `fireflies` draw independently moving specks. Paint a light
  layer where they can fly. Increasing `scale` makes them larger and further
  apart. `direction` sets the drift angle and `gust` varies their paths.
  In all four profiles, `speed` controls time, `strength` controls brightness,
  and the layer's `opacity` sets its contribution. Keep the lighting and
  particle masks on separate layers so the GM can toggle each cue.
- For a rotating `beacon`, send one `flow.add` guide from the lens to the
  initial beam tip, e.g. `{"points":[[0.190,0.029],[0.775,0.090]],"strength":1}`.
  The last current guide defines the source, reach and starting bearing.
  The beam rotates across the mask in image coordinates. Use `speed`
  for rotation, `scale` for aperture and `gust` for haze. A layer with
  no guide revolves about the center of its painted bounds. The editor's
  **F** gesture replaces the axis; applying it to an empty layer creates a
  soft circular mask. When authoring by API, supply the mask explicitly.
- `mask.fill` samples the immutable source artwork at the normalized seed on
  a reference raster capped at 640 pixels along the long side. Transparent
  pixels break connectivity. Adjust tolerance for a future fill, or undo and
  reapply. Use geometric masks for textures with ambiguous color boundaries.
- For a coastal strip, submit `mask.stroke` with `side: "left"` or `"right"`
  and at least two distinct points. The strip extends twice the stored brush
  radius from the line to the chosen side, relative to the drawing direction.
  Include a `flow.add` command with the same points, `strength: 1` and
  `kind: "shore"` in that batch. If the water mask already exists, adding the
  guide alone focuses the surf on that coast. Without a shore guide, the profile
  follows all boundaries between water and protected terrain.
- Set `params.shoreStyle` to `"rocky"` on the `shore` profile for localized
  wave impacts. Paint the wet area around the rock, including both flanks and
  its sheltered side, so painted foam can move right up to the waterline.
  Exclude the dry rock from both water masks. Mark the exposed side with a
  short, open shore guide to place the breaking crest. A current guide
  can steer the incoming swell along a particular coast. The ordinary surf
  remains available with `"standard"` or an omitted style.
- River and stream directions use guides with omitted kind or `kind: "current"`.
  `flow.reverseLast` reverses the latest current. `bankWidth` ranges from 0 to 1
  (default 0.45) and controls the reach of the shore behavior within the mask.
- Rain and snow accept `impact` between 0 and 1 (defaults 0.65 and 0.7).
  The union of active water masks distinguishes wet and dry contact. Erasing
  part of a weather mask shelters that region and its landing sites.

## Physical grid and locking

`cellMm` is the desired physical cell size. `pixelsPerMm` must be calibrated on
the actual television. The player uses a saved measurement for that display ID,
logical mode and rotation. A new display or mode uses the portable project value
until measured. Calibration changes the shown grid immediately and persists
locally across scene switches and restarts. Camera, grid spacing in millimetres
and offsets remain properties of the map. `referenceWidth` / `referenceHeight` are that display's
CSS-pixel bounds, not necessarily its hardware-pixel dimensions on HiDPI macOS.
`offsetX` / `offsetY` are reference-display CSS pixels. The editor scales the grid
preview to its own viewport. Image zoom is separate from cell size.

Changing camera geometry or grid while `view.locked` is true is rejected. To
deliberately adjust a fixed field, send a separate unlock command first; it can be
the first command in the same transaction. Effect mask and parameter edits remain
available while the field is locked. Publishing a new player snapshot is a
separate action from editing the draft.

## Validation and recovery

An invalid command aborts the entire transaction. Unknown fields, unsupported
commands, missing locale pairs, duplicate IDs, unregistered asset references,
out-of-range coordinates, nonfinite values, degenerate regions, prototype keys,
sparse arrays, and excessive geometry are rejected. The model accepts at most
32 layers, 256 commands per batch, 2048 strokes / 256 polygons / 256 flow guides
per layer, and 200,000 total points per project.

Failures expose a stable `code`, a technical `message` and `details.path`;
command validation also identifies `details.commandIndex`. Common codes:
`INVALID_VALUE`, `INVALID_FORMAT`, `INVALID_COMMAND`, `UNKNOWN_FIELD`,
`MISSING_TRANSLATION`, `NOT_FOUND`, `DUPLICATE_ID`, `NO_IMAGE`, `VIEW_LOCKED`,
`ASSET_CONFLICT`, `LIMIT_EXCEEDED`. Revision conflicts are checked by the live
service before applying, not by the pure reducer.

After apply, read back the resulting revision and the explicit target fields.
After undo or redo, read back again; do not assume a previous preview is still
valid. A model unit test, a generated JSON packet, or an image mockup does not
prove that a live scene was applied or presented.
