# Architecture

## 050 · Data flow and ownership

- App routes a document session to the editor. Stores own the active layer, immutable command history, saved state ID and viewport. Dialog drafts carry a session and state ID. Luminosity and Composite Studio are loaded on demand. Changing the active session invalidates the draft. Workers use request identifiers, AbortSignal and validation before publishing.
- Raster and smart sources use shared resource IDs. Brush history keeps changed tiles. Retained resources are held by open tabs, history, snapshots or in-flight pins. The status estimate counts distinct layer pixels at four bytes per pixel. It excludes browser, GPU, caches, history and temporary buffers.
- The postorder layer list feeds the tree and clipping chain. Raster content passes through local effects and filter masks, mapping to document space, raster and vector coverage, fill, styles and blend conditions. Layer opacity acts on the combined contribution. Filters mix input with output through their own masks. Adjustments sample the accumulated backdrop. Isolated groups composite their children on a separate surface. Pass Through interpolates the change to the existing backdrop. Clipped colors share the base silhouette. See [coverage](CLIPPING_COMPOSITION.md) and [mask tests](../e2e/clipping-pixels.spec.ts).
- Live mask inputs are limited by dependency order. An unchanged root group can have changed children, so the contiguous descendant range is compared as well. Source snapshots in Composite Studio are explicit inputs. Projection sampling uses premultiplied interpolation, with an independent output copy on the untransformed path.
- Project workers validate the archive before storage. IndexedDB writes replace a session atomically. Conditional deletion checks the state ID. Normal exports and Texture Lab data PNGs have separate handling for hidden RGB. See [project details](FILE_FORMAT.md).

## Boundaries

React renders the shell and dialogs in app, components and workspace. Hooks bridge DOM events and layout. Zustand owns a list of independent tabs, the active ID, viewport size and tool selection. The i18n store reads a local language preference. The domain under core has no React or DOM dependency.

Each tab owns a RasterDocument, command timeline and View. Documents have IDs, timestamps, name, dimensions, RGB depth, background, ordered layers, selection, dirty flag, project and format IDs, resolution metadata, edit revision and saved revision. Layer variants share visibility, opacity, lock, normal blending and bounds. A solid or transparent base carries a color. Image layers refer to an immutable decoded ImageBitmap by ID. The resource service closes unreferenced bitmaps on tab disposal. Changes copy only metadata. Undo and redo replay reversible changes against IDs and never record navigation.

## Drawing

See [render engine](RENDER_ENGINE.md), [coordinate conventions](COORDINATE_SYSTEM.md) and [tile policy](TILE_RENDERING.md). RenderEngine owns presentation and schedules Canvas2DRenderer work. The store holds per-session navigation. Shared bounded caches are released at session close.

The viewport maps the document center to the CSS viewport center plus pan. Pointer zoom preserves the document point under the cursor. ResizeObserver measures the canvas. A resolution media query refreshes device-pixel scaling. A scheduled frame redraws changed views and cancels superseded work. The Renderer contract accepts document, view, viewport, scale and an optional isolated layer for thumbnails. Future GPU adapters should preserve this mapping.

The Canvas 2D compositor draws visible layers bottom to top. Transparency checks are display-only. Export uses the same compositor on a separate native-size canvas and discards that backing store after encoding. JPEG places a white matte behind the composed result. Files are checked for raster signatures and dimensions before decode and again after decode. JPEG headers beyond the first MiB may be rejected. Browser decoding determines orientation, color conversion and the still frame of animated images.

## Projects and persistence

- The store tracks one session per tab. History uses stable state IDs and a monotonic document revision. Rendering and navigation are independent of serialization. Refer to [document lifecycle](DOCUMENT_LIFECYCLE.md).
- services/lifecycle.ts coordinates asynchronous reads, writes, prompts and closing. File handles are runtime-only. services/files.ts is the browser picker and writable stream adapter. The download fallback asks for confirmation before selecting a saved baseline.
- engines/file/project owns the [format](PROJECT_FORMAT.md), metadata validation, previews, compression and project IO. The worker handles ZIP work and SHA-256 checks away from the UI. A separate worker uses an independent bitmap handle for large PNG encodes on supported browsers. Decoded images are registered after archive checks. Validation or decode failure releases partial registrations.
- services/resources.ts owns immutable bitmaps, reference counts and cached PNG Blobs. Tabs, undoable insertions and temporary serialization pins determine lifetime. A duplicate shares pixels and copies metadata.
- services/autosave.ts coordinates browser-local copies. services/storage owns IndexedDB records, library lists and preferences. See [storage behavior](AUTOSAVE_RECOVERY.md).

## Extension points

Add concrete layer variants with corresponding commands, compositor behavior and tests. Future selection, brush, chroma, AI or desktop integration belongs behind tested domain or service interfaces when needed. Keep pixel buffers outside React state. Replace the temporary text component in src/assets/brand when official artwork is supplied.

The [layer engine](LAYER_SYSTEM.md) plans immutable operations in core/layer, derives hierarchy in LayerTree, stages asynchronous merges in services/merge and commits reversible changes through the workspace timeline. [Command protocol](LAYER_COMMANDS.md).

The [command registry and transactions](COMMAND_ENGINE.md) stage edits before [timeline](HISTORY_ENGINE.md) publication. Session-only snapshots share immutable resources. History and workspace preferences use different local keys.

## Studio shell

[Studio](WORKSPACE_ENGINE.md) separates persistent UI layouts and transient gestures from document timelines. The central ResizeObserver is the only bridge from docking geometry into the renderer. [Panels](PANEL_REGISTRY.md) read the active session.

## 007 · Move and transform

The [transform engine](TRANSFORM_ENGINE.md) previews immutable geometry separately from committed history. Projective rendering uses the shared compositor.

## 008 · Image processing and crop

[Image processing](IMAGE_SIZE_ENGINE.md) uses pure geometry and explicit transactional worker jobs. The [crop](CROP_ENGINE.md) and transform sessions share matrix, viewport and history infrastructure. Raster batch work is isolated from open documents.

## 009 · File import, export and interoperability

[BARA File Engine](FILE_ENGINE.md) owns detection, bounded decoders and exported copies. Keep native saves in the existing project lifecycle. [Image import](IMAGE_IMPORT.md) · [Image export](IMAGE_EXPORT.md) · [Registry](FILE_FORMAT_REGISTRY.md).

## Alpha integration

The app shell routes file, workspace and help dialogs through React lazy imports. Commands still own mutations. A panel boundary isolates each docked, floating or peeked panel. Retry drops disposable render caches. The workspace store and its document sessions live above the React subtree. An emergency recovery write serializes committed, dirty tabs. Modal previews stay outside persistence.

File jobs use module workers. In environments without OffscreenCanvas, the shared surface adapter creates a detached HTML canvas and uses toBlob. The resize worker receives transferred row data and returns ImageData for bitmap creation. The fallback needs full-size readback and may be slower. Native project archives and workspace envelopes have separate, unchanged schemas.

The IndexedDB adapter retries failed connections and closes obsolete handles. Where a transaction rejects Blob storage with UnknownError, the adapter retries with typed payloads stored as ArrayBuffers and restores the Blob types when reading. The session abort signal is checked before retrying a write. Diagnostics retain up to 40 transient entries with stable message keys and exception classes. No raw stack, image content, filenames or external telemetry are added.

The static import audit covers local TS/TSX edges. Dynamic imports, callback direction and runtime ownership require browser checks. For Phase 011, separate layer geometry and referenced image ownership from derived appearance. Include new appearance in damage detection, thumbnails, snapshot lifetime and format capability checks before accepting it into saved documents.

## Phase 011 · Advanced layers

[Advanced layer engine](ADVANCED_LAYER_ENGINE.md) describes the registry, dependency indexes, appearance, snapshot ownership and display projections. src/services/advanced.ts plans atomic recordable edits. src/services/rasterize.ts owns the async pixel handoff. src/engines/file/comps.ts builds independent export documents.

## Layer relationships

The document owns motion groups and the layer stores an optional base reference. Link expansion precedes transform planning. The sibling index resolves [visual chains](CLIPPING_MASK.md) during composition. Relationship services publish validated Commands. The workspace projects alpha, isolation and independent editing without mutating project state. See [linked editing](LAYER_LINKING.md) and [tile math](CLIPPING_COMPOSITION.md).

## Phase 013

[Blend Engine](BLEND_ENGINE.md) owns source/backdrop math and dispatch. [UI drafts](ADVANCED_BLENDING.md) and [presets](BLEND_PRESETS.md) feed typed commands.

## 020 · Drafts, record boundaries and recovery

App subscribes to document presence and modal targets. Canvas and Navigator read temporary changes. Stable panels update on commit. Compositing skips disjoint 512 px software blocks for bounded sources. Purge discards derived surfaces and lookup tables without releasing pinned source ownership. Recovery is ordered by owner depth and guarded by state IDs in IndexedDB.

[검증 시나리오, 측정값과 제한](PHASE_020_REPORT.md)

## 021 · Pixel selections

The document owns immutable alpha tiles. Selection gestures live outside the layer tree. services/selection.ts validates state and session, commits through history, and supplies the clipboard adapter. services/selectedPixels.ts applies destructive pixel edits only after checking the active mask. The viewport owns its preview and outline surfaces.

[검증 시나리오, 측정값과 제한](PHASE_021_REPORT.md)

## 022 · Editable lasso paths

The viewport hosts a separate path surface. The input controller buffers samples in document coordinates, the editor keeps local history, and services/lasso.ts runs a validated rasterization job. Only the final mask or an explicit path save creates document history. See [lasso engine](LASSO_ENGINE.md).

[검증 시나리오, 측정값과 제한](PHASE_022_REPORT.md)

## PHASE 023

Magnetic Lasso reads rendered regions, runs tiled edge detection and a local shortest-path tree in a session worker, and hands an ordered outline to the existing rasterizer. See [Magnetic Lasso](MAGNETIC_LASSO.md).

## PHASE 024

Wand jobs use shared color sampling and conversion, bounded stripe caches and a worker with per-request cancellation. See [Magic Wand](MAGIC_WAND.md).

## PHASE 025

Quick Selection uses the shared sampling and worker protocol. The quick engine reduces a bounded region, learns signed colour and texture models, optionally cuts a superpixel graph and refines the connected mask at source resolution. See [Quick Selection](QUICK_SELECTION_ENGINE.md).

## PHASE 026

Range queries share the color sampling and cancellation layer. Source strips, bounded exact-color records, analytical bands, spatial membership, histograms and weighted median cut live outside React. The modal keeps its own preview. See [Color Range](COLOR_RANGE_ENGINE.md).

## PHASE 027

engines/modify separates typed operations, the tile crop, morphology, distance, topology, matte color estimation and view sampling. services/modify schedules color/tasks workers and guards the session, state ID and settings revision. Only Apply calls record or publish. Preview sampling is capped at 2048 px on the long side, while computation uses document pixels.

## PHASE 028

The Select and Mask dialog owns a Zustand session bound to the original tab revision. Local edits share immutable mask tiles. The worker requests rendered source windows and uses padded 256 px tiles for gradient, trimap, confidence and RGB estimates. Global filters share the Phase 027 pipeline. A temporary downsampled result for eligible sliders is kept separate from the final analysis. Outputs validate the source revision and publish a single command, open a new document, or download a PNG. Mask transforms compose with the layer transform at render time.

## PHASE 029

The CPU matting pass executes through the Select and Mask worker. It computes a structure tensor, adaptive trimap, bounded foreground and background candidates, linear-light projection, confidence-weighted joint bilateral refinement and optional foreground correction. Results retain separate masks and sparse color patches. No model or external image service is involved. Export re-evaluates when output quality differs.

## PHASE 030

Document selection tiles drive the clipboard adapter, named slots, on-canvas overlay, local refinement and masks. The refine service subscribes to tab validity before mounting the dialog and discards queued strokes on cancellation. Worker failure during an old read cannot detach the new worker. Display modes consuming stored evidence bypass the solver. Tile reads visit the intersecting range and a narrow uniform strip of a mixed tile no longer triggers an unnecessary matting block.

## PHASE 031

A stroke snapshots settings and target. Distance resampling emits procedural ellipses. Inverse mapping finds candidate 256 px tiles. Local centers project to document space to evaluate coverage and selection. An immutable tile map shares the source bitmap and untouched tiles between revisions. Only completed commands enter the timeline. Raster views are disposable.

## PHASE 032

Pencil and erasers share the brush input and tile transaction. Integer paths hold one pending cell for corner removal. Direct erasure reduces straight alpha, while mask erasure and restoration operate on effective visibility. Background samples use the pre-stroke source and iterative connectivity within the tip. Magic removal uses the wand Worker and a separate removal mask. A private compositor view may transfer to the next raster revision, leaving immutable history tiles and externally acquired surfaces intact.

## PHASE 033

The per-stroke Pipeline holds a Tracker, Stabilizer, resampler and deterministic dab evaluator. The pressure profile and per-tool settings are captured once at pointer down. A WeakMap caches 1025 values per pressure curve. Changing direction or size does not bypass the bounded tip cache. Each dab moves coverage toward its current cap only if the cap exceeds previous coverage. Selection and base opacity are applied once during composition. Release taper clears provisional tiles and replays recorded dabs against original pixels. History retains the committed output.

## PHASE 034

The library store selects a brush definition and lazy asset set. A worker converts image or selection pixels. The stamp sampler supplies coverage and optional straight RGB to the existing brush tile pipeline. Seeded previews and painted strokes share the renderer. IndexedDB holds a versioned catalog plus immutable pixel records. Each transaction updates references before retired assets are dropped. File validators share the project ZIP reader under a separate path and size policy.

## PHASE 035

The Clone Source store retains five reference records. prepare resolves a document session and layer, builds an immutable source view and a reverse transform, and optionally plans an uncommitted retouch layer. The sampler fetches 256 px source tiles on demand through the compositor. Stroke integrates shape and flow, samples RGB and alpha per document pixel, and writes through the ordinary fork and mask paths. Commit publishes a single history entry with target selection and pixel resources. Replaying history requires no source document or current brush. Preview draws to a separate element.

## PHASE 036

Healing records brush coverage in document coordinates. services/healing pins the target revision and optional manual slot. services/healingTiles reads a bounded snapshot, then maps the accepted patch through the layer transform into a new raster fork. engines/healing/engine drives a cancellable generator inside healing.worker or on the calling thread. Proposals, confidence, progress and preview stay transient. Only a successful tile write reaches the existing command timeline.
