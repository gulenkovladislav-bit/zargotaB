# Battlemap Studio implementation contract

New standalone offline desktop application. Do not modify the parent VTT. No code
from the supplied reference HTML is reused. All product text is RU/UK.

## Project model (version 1)

`{format:'zargota-battlemap',version:1,id,name,nameUk,revision,asset:null|Asset,
 layers:Layer[],grid,view,playback}`.

Asset: `{id,name,mime,width,height,src}`. `src` is `/media/<id>`; host owns assets.
Layer: `{id,type,name,nameUk,enabled,opacity,mask:{strokes:[],polygons:[],raster:null},
 flow:[],params}`. Types: water, grass, fire, smoke, fog, light, rain, snow.
Stroke: `{mode:'add'|'erase',points:[[x,y],...],radius,softness}`. Coordinates are
normalized to the full source image, origin top-left. Radius is fraction of source
image width. Polygon: `{mode:'add'|'erase',points:[[x,y],...],feather}` (feather is
fraction of width). Raster optional Asset: white reveals, black protects. Erase
regions remove movement; the renderer must respect islands and protected banks.
Flow: `{points:[[x,y],...],strength}`. Points define local direction. Params:
`{speed,strength,scale,direction,foam,gust}` with 0..1 normalized controls except
scale 0.1..4 and direction in degrees. Optional `surfaceDetail` (0..1) controls
the added water highlights or atmospheric layer. Legacy projects omit it.
Optional brush-specific fields are `profile`, `bankWidth` (water) and `impact`
(rain/snow). A mask can also contain `fills` with `seed`, `tolerance`, `mode`
and chronological `order`. A stroke can name its water-facing `side`, and
`kind: "shore"` guides are independent from direction arrows.
Layer defaults are supplied by the model.
Grid: `{enabled,cellMm,pixelsPerMm,referenceWidth,referenceHeight,opacity,color,
 offsetX,offsetY}`. Calibration pixelsPerMm is output display CSS pixels per mm;
referenceWidth/Height are output bounds in CSS pixels. Grid is independent of map
zoom. At editor width W the grid spacing is cellMm*pixelsPerMm*W/referenceWidth.
View: `{zoom,panX,panY,rotation,locked}`. Pan is fraction of viewport dimensions;
zoom relative to contain fit. Rotation 0/90/180/270. Changing the view while locked
is rejected (unlock first). Grid changes while locked are rejected too.
Playback: `{paused,volume}`. Effects use a shared session clock.

Commands: `{type,...}`:
- `project.rename` name/nameUk
- `map.set` asset (resets layers/view for the NEW image; documented destructive scope)
- `layer.add` layer (at least id and type), `layer.update` id/patch, `layer.remove` id
- `mask.stroke` layerId/stroke; `mask.polygon` layerId/polygon;
  `mask.raster` layerId/asset; `mask.clear` layerId
- `flow.add` layerId/flow; `flow.clear` layerId; `flow.reverseLast` layerId
- `grid.update` patch; `view.update` patch; `playback.update` patch

## Modules / ownership

- `src/model.mjs`: pure exports `createProject()`, `createLayer(type,id)`,
  `validateProject(project)` (throws on invalid), `applyCommands(project,commands)`
  (atomic clone, validates, returns new project revision+1), `CommandError`.
- `src/renderer.mjs`: exports `BattlemapRenderer`. Constructor `(canvas,options={})`,
  options `{resolveAsset:(asset)=>url,onError:fn}`. Methods async `setProject(project)`,
  `render(timeSeconds)`, `resize(width,height,dpr=1)`, `destroy()`,
  `screenToImage(x,y)` and `imageToScreen(x,y)` in canvas CSS coordinates.
  `setProject` caches assets/masks; no asynchronous reloading every frame. Renderer
  includes grid, honors masks, local flow and read-only playback. Does NOT draw
  editor overlays/cursors. `getImageRect()` optional utility for overlay transform.
- `src/app.mjs`, `index.html`, `src/style.css`, `src/i18n.mjs`, `src/icons.mjs`:
  UI agent ownership. Root owns `src/client.mjs` transport helper.
- Desktop host, local service, CLI, packaging and integration tests: root.

## Client interface used by app.mjs

`import {connect} from './client.mjs'`; `const api=await connect()`.
`api.read()` => `{project,presentation:{project:null|Project,blackout,displayId},
 preview:null|{id,project},history:{canUndo,canRedo},displays:[],connectionPath}`.
`api.onChange(callback)` subscribes, callbacks receive same snapshot.
`api.execute(commands)` validates and applies commands atomically using current
revision; returns readback snapshot. Revision conflict must surface, not auto-retry.
`api.undo()`, `api.redo()`, `api.cancelPreview()`, `api.acceptPreview()`.
`api.importImage(file)` => Asset (HTTP upload; File input). UI then map.set or mask.raster.
`api.save()` opens native save dialog and saves a portable project bundle;
`api.open()` opens native project dialog; `api.demo()` opens supplied demo.
`api.present(displayId)` snapshots current project into player output (editing
draft afterwards does not change the visible player scene until present again).
`api.blackout(bool)`; `api.closePresentation()`; `api.displays()` returns display
descriptors `{id,label,width,height,primary}`. With no external display a separate
preview window still works (not automatically fullscreen on laptop).
`api.resolveAsset(asset)` returns authenticated URL usable by renderer/image.
`api.time()` returns monotonic shared session seconds for consistent animation.
`api.mode` is `'editor'|'player'` from URL. Player page must contain ONLY canvas,
blackout layer, and optional calibration ruler while calibrating, never editor UI.
`api.calibrate(bool)` toggles a visible 100 mm ruler on player output.

UI catch/display all errors with localized messages. Import map with existing work
must not silently discard: native project save is available and app should confirm
replacement. Every brush stroke is one undoable transaction. Show preview proposed
by AI distinctly, with accept/cancel; API callers may apply without user approval
when the user has authorized the work. No natural-language model bundled: existing
agents use the documented structured API/CLI and can supply polygon/raster masks.
