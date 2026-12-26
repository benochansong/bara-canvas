# Changelog

## 5.9.0-alpha · PHASE 059

- Added Scope Studio and live paired monitors for grades and LUTs. Linked signal ranges to coverage-aware selections and masks.
- Added local layouts, test patterns and SDR analysis reports. See the [validation notes](docs/SCOPE_VALIDATION.md).

## 5.8.0-alpha · PHASE 058

- Added LUT Studio, editable 1D and 3D tables, grade baking, 138 creative looks, portable stacks and embedded project resources.
- Added CPU, WebGL2 and WebGPU preview paths, HALD PNG, CUBE, SPI and a limited 3DL interchange workflow. See [interoperability notes](docs/LUT_COMPATIBILITY.md).

## 5.7.0-alpha · PHASE 057

- Added a cinematic grading workspace with primary and secondary corrections, eight wheels, curves, local masks, reference matching and film effects.
- Added 83 original looks, editable grading stacks, version snapshots and portable grade files.
- Kept the existing color picker entry and isolated the Theme Studio comparison canvases from workspace positioning. See [verification](docs/PHASE_057_REPORT.md).

## 5.6.0-alpha · PHASE 056

- Added Theme Studio, 75 presets, reference-based color editing, shared gradients and document/group themes.
- Added reversible raster color replacement, optional palette snapshots and native theme and token exchange.
- Preserved legacy projects without automatic color linking. See [the verification report](docs/PHASE_056_REPORT.md).

## 5.5.0-alpha · PHASE 055

- Added the Gradient Editor (G), independent color and opacity curves, nine color spaces, Bézier easing, seeded noise, freeform fields and curved Coons meshes.
- Connected editable fills, raster painting, masks, map adjustments, overlays and strokes to history and project storage.
- Added 171 gradients, project and local libraries, palette and image sampling, native gradients and packs, PNG and bounded CSS, SVG and GGR exchange.
- See the [055 report](docs/PHASE_055_REPORT.md) for measured limits.

## 5.4.0-alpha · PHASE 054

- Window → Image Color Analyzer adds local extraction, weighted statistics, preview maps, image comparison and batch analysis.
- Create selections, masks and 053 palettes. Send colors to Harmony Studio or export reports and data.
- Added worker cancellation, bounded caching, local analysis summaries and regression fixtures. Existing project and palette formats remain unchanged.
- [Report](docs/PHASE_054_REPORT.md) · [Usage](docs/IMAGE_COLOR_ANALYSIS.md)

## 5.3.0-alpha · PHASE 053

- Add Color Library with 116 curated palettes, nested groups, search by color, virtualized swatches, brand and project scopes, role previews and local interchange.
- Keep user undo separate from project commands. Add versioned palette files, prior snapshot recovery and project library validation.

## 5.2.0-alpha · PHASE 052

- Add Harmony Studio, 48 built-in palettes, 12 live design previews, color difference analysis, contrast suggestions, simulated vision and palette export.
- Save versioned harmonies in projects. Preview style color mapping and masked gradient maps before a single history commit.

## 5.1.0-alpha · PHASE 051

- Add BARA CHROMA conversion, gamut mapping, hue interpolation, comparison, sampling, history and swatches.
- Add non-destructive sRGB and linear composite assignment and conversion, sampler points, and a cancellable histogram. Preserve earlier selection Lab and rendering paths.
- Add OKLab distance, gradient interpolation options and raster shape strokes. Keep Texture Lab data independent.

## 5.0.0-alpha · PHASE 050

- Fixed stale dynamic masks after editing a source group's descendants and unbounded single-column luminosity previews. Discard stale dialogs and lazy-load both studios.
- Preserved print resolution on orientation changes. Added physical dimensions, PPI, Quad HD, A3, 4096², welcome recovery access and a 15-minute interval.
- Added selection-aware text, ellipse, rectangle and gradient insertion on new pixel layers. Improved panel focus, overflow feedback, disabled command hints and decoded image memory estimates.
- Reduced identity resampling and per-pixel allocation overhead in image fusion. Added integration coverage and bilingual key auditing. Project format stays 1.0.0.

## 4.9.0-alpha

- Added local feature registration, three projections, panorama cuts and multiband blending.
- Added focus stacking, exposure fusion, reference protection and gradient-domain cloning.
- Added corner placement, matching, silhouette effects, depth, atmosphere, 30 presets and editable groups.

## 4.8.0-alpha

- Added 18 tonal masks, zones 0–X, tone curves, source sampling, color and spatial constraints, and 36 presets.
- Added dynamic masks with dependency checks, history, freezing and project persistence.
- Added exposure alignment, reference protection, linear RGB blending and editable groups.

## 4.7.0-alpha · Phase 047

- Added Channels, independent tiled planes, RGB painting, selection and mask conversion, Calculations and Apply Image.
- Added Texture Lab with 24 presets, normal map tools, a WebGL 2 preview, 8-bit PNG data I/O and material bundles.
- Added optional channelsV1 project data, history accounting, worker cancellation and pixel-level regression tests.

## 4.6.0-alpha · Phase 046

- Added 22 editable Smart Filters, a searchable Filter Gallery with split previews, and 30 built-in presets.
- Added individual and stack masks, stack vector paths, depth inputs, layer controls and per-instance Smart Object settings.
- Added versioned .bcanvas persistence, worker cancellation, strip rendering, prefix caching, and regression tests.

## 4.5.0-alpha · Phase 045

- Add 15 adjustment types, input sampling, weighted histograms and six automatic adjustments.
- Add 30 looks, 20 photographic filters, 20 gradient maps and portable presets.
- Integrate comparison, masking, clipping stacks, pass-through groups, history and native projects.

## 4.4.0-alpha · Phase 044

- Add clipping stack transforms, mask-based placement, drag feedback, whole-stack duplication and group conversion.
- Composite masked Pass Through against the incoming backdrop. Cache isolated groups and resolve coverage independently of external styles.
- Preserve legacy masked group appearance and open repairable clipping references in a separate unsaved copy.
- Add bilingual group commands, comparison previews, synthetic scenes, native archive checks and a [validation report](docs/PHASE_044_REPORT.md).

## 4.3.0-alpha · Phase 043

- Added Pen, Curvature Pen, selection and anchor tools, editable work paths, transforms and compound fill operations.
- Added vector masks alongside raster masks, coverage and contour conversion, thumbnail transfers, history and vectorsV1 project checks. [Report](docs/PHASE_043_REPORT.md).

## 4.2.0-alpha · Phase 042

- Added mask density, document-space feather, mask-only transform handles, gradients, edge refinement, comparison views and presets.
- Added mask copy, guarded drag transfers and an effective-selection path. Extended project compatibility checks and regression coverage. [Report](docs/PHASE_042_REPORT.md).

## 4.1.0-alpha · Phase 041

- Added editable grayscale layer masks, thumbnails, keyboard and pointer gestures, properties, isolated views, overlays and selection operations.
- Added reversible transparency transfer with a hidden original, guarded application and deletion, linked and independent movement, sparse fill workers and projection of legacy masks.
- Added round trips, alpha and fringe checks, input coverage and worker cancellation tests.

## 4.0.0-alpha · Phase 040

- Added foreground and background sampling with I, overflow controls for retouch and filter settings, and fractional filter radii.
- Preserved partial alpha outside duplicate-layer edits and corrected single taps after an ink preset. Added brush inventory, recovery, display, material and session regressions.

## 3.9.0-alpha · PHASE 039

- Added five local blur modes, signed detail sharpening, noise and halo controls, six smudge modes, distance-based foreground paint and 14 presets.
- Added editable filter masks, direct mask filtering, duplicate output, a separate static retouch output and Worker detail previews. Projects with editable filters declare `localFilterV1`.

## 3.8.0-alpha · PHASE 038

- Added Dodge, Burn and Sponge with smooth tonal weighting, pressure control, linear-light exposure, adaptive saturation and protected color samples.
- Added editable local adjustment masks and procedural neutral gray layers, saved under the localRetouchV1 feature flag.
- Added retouch presets, split views, histogram, new clipping warnings and bilingual controls. See the [Phase 038 report](docs/PHASE_038_REPORT.md).

## 3.7.0-alpha · PHASE 037

- Added Source and Destination patches with selection operations, transforms, sampling and interactive previews in the healing group.
- Added a local Content-Aware Fill workspace with sampling and protection masks, multiscale exemplar search, weighted patch reconstruction, confidence and source usage maps and alternative results.
- Added five raster output choices, transactional history, local cancellation, Korean and English controls, reconstruction tests and performance measurements. See the [Phase 037 report](docs/PHASE_037_REPORT.md).

## 3.6.0-alpha · PHASE 036

Press J for the Healing Brush and Alt-click a clean source. Shift+J switches to Spot Healing. Use Window → Healing Settings for source matching, edge protection, grain, quality and output. Select Retouch Layer to keep the original intact. Turn on Preview Before Applying to compare up to three local candidates. Enter accepts, Escape cancels. A red or yellow area on the confidence map indicates a weaker local match. The score is heuristic. Large strokes can exceed the local solver or search budget.

[Korean validation report](docs/PHASE_036_REPORT.md)

## 3.5.0-alpha · PHASE 035

Press S or choose Clone Stamp Tool. Alt-click a source (Option-click on macOS), then paint. Use Window → Clone Source to manage five independent slots, transform the source or switch off Aligned to repeat the same starting point. Choose Retouch Layer to keep the original and enable Current and Below, then toggle that layer to compare. Select a source in one open document and paint in another. Source slots are session-only. Save a .bcanvas project to retain the painted pixels.

[Korean validation report](docs/PHASE_035_REPORT.md)

## 3.4.0-alpha · PHASE 034

Open Window → Brushes for 49 built-in brushes, search, favorites and recent choices. Paint on a raster layer, select a shape and use Edit → Define Brush Preset or Define Pattern. You can also drop a PNG, JPEG or WebP into the library. Choose a mask or full color, adjust the tip and dynamics, then Save and Use. Texture also contains Pattern and Dual Brush controls. Ctrl-click to select several brushes, then Export Brushes. Use Backup Library to save all brushes, a category or user brushes. Import shows a preview and collision choices before writing. Data stays in this browser profile and site. Keep a separate backup.

[Korean validation report](docs/PHASE_034_REPORT.md)

## 3.3.0-alpha · PHASE 033

Choose Window → Brush Dynamics. Pick Inking Pen for pressure, or Mouse Drawing for speed. Expand Size, Angle, Roundness, Spacing, Opacity or Flow to set a source. Enabled controls take precedence over the older pressure switches. Open Edit → Preferences → Tablet for a response curve and Calibrate. Use light, typical and comfortably firm pen strokes, then test the suggested range before applying. Tablet Diagnostics shows received events per second. The isolated test area never edits the document. Profiles stay in local browser storage. Use Export for a portable JSON copy.

[Korean validation report](docs/PHASE_033_REPORT.md)

## 3.2.0-alpha · PHASE 032

Press B for the last brush or pencil, Shift+B to cycle. Press E for the last eraser, Shift+E to cycle through regular, background and magic erasers. Right-click a group to choose a tool. Select Pencil, zoom to 1600%, then choose View → Show → Pixel Grid. The Brush Settings button opens presets, tip shape, sampling and angle constraints. On a pixel layer, click the background with Magic Eraser to remove a connected color. Use Create Mask and Erase for a reversible cutout, then Restore Mask to reveal hidden pixels. Export transparent PNG and keep a layered .bcanvas master.

[Korean validation report](docs/PHASE_032_REPORT.md)

## 3.1.0-alpha · PHASE 031

Create a transparent layer and press B. Click the foreground chip, enter a HEX color and confirm. Drag to paint, then Shift-click for a line. Open Brush Settings next to the tool name for six presets, pen size, stroke preview and sampling. In Layers, click the active mask thumbnail to paint luminance and the image thumbnail to return to color. Black hides and white reveals. Save the layers in .bcanvas or export a PNG.

[Korean validation report](docs/PHASE_031_REPORT.md)

## 3.0.0-alpha · PHASE 030

Select a masked layer. In Layer, load its mask as a selection, toggle it, invert it or delete it. Use Edit Layer Mask to refine the original mask. Select and Mask queues rapid strokes, keeps essential actions visible at narrow widths and reuses alpha, trimap and confidence views. Reselect and Duplicate Document retain the layer origin of a transparency selection. Save an editable .bcanvas before exporting PNG. See the feature matrix and QA report.

[Korean validation report](docs/PHASE_030_REPORT.md)

## 2.9.0-alpha · PHASE 029

Open Select and Mask, then use Refine Hair on a selection or paint with the Hair Refinement Brush to restrict the region. The local CPU engine estimates alpha from multiple foreground and background samples in linear RGB. Refine hints with foreground, background, unknown, detail protection and eraser brushes. Inspect confidence and the trimap before applying. Balanced previews and High Quality output are the defaults. Export Alpha Mask, Trimap or the diagnostic Confidence Map as PNG. Choose a new layer, document or PNG for restored RGB. Estimates depend on the visible color evidence.

[Korean validation report](docs/PHASE_029_REPORT.md)

## 2.8.0-alpha · PHASE 028

Open **Select → Select and Mask** or press Ctrl+Alt+R (Cmd+Option+R). Start with a selection or paint with Quick Selection or Brush. Use Refine Edge Brush along an edge, check the result on black, white or a split view, and tune Smooth, Feather, Contrast and Shift Edge. Use Protect Foreground and Protect Background to constrain later passes. Apply returns a selection, adds a layer mask, creates a raster layer or document with or without a mask, or downloads a transparent PNG. Click an active layer’s mask thumbnail to edit it or Shift-click to toggle it. Existing masks can be replaced or multiplied. Use a new layer, document or PNG for color correction. Cancel discards the local history.

[Korean validation report](docs/PHASE_028_REPORT.md)

## 2.7.0-alpha · PHASE 027

Select → Modify Selection opens a non-destructive stack of mask operations. Add a step or use Select → Modify, Cleanup or Cleanup Selection. Adjust the kernel and boundary rules, protect seeds and inspect the difference or trimap. Apply writes one history entry. Layer → Matting creates a separate raster layer for Defringe or known white / black matte correction. Start with a transparent subject and check the edge on both light and dark backgrounds.

[Korean validation report](docs/PHASE_027_REPORT.md)

## 2.6.0-alpha · PHASE 026

Select → Color Range opens a local image and mask preview. Click in the preview or drag the title to expose the document. Shift adds a color and Alt excludes one. Adjust Fuzziness, the sampled area, spatial reach, hue, tone or alpha. Switching to a family or tone keeps samples on file but turns off sample matching until enabled again. The Analysis tab extracts a palette. Drag histogram limits to restrict the mask, and reset the histogram to remove that restriction. OK calculates the full-resolution mask in one history step. Save Selection stores the settings and samples with the mask.

[Korean validation report](docs/PHASE_026_REPORT.md)

## 2.5.0-alpha · PHASE 025

Press W for the last color selection tool, Shift+W to cycle, or right-click its icon. Choose Quick Selection and brush well inside the subject. After New Selection, the brush switches to Add by default. Hold Alt to subtract. Use [ and ] for size, Shift with either for hardness. Right-click the canvas for pressure, spacing, texture, maximum expansion, Graph Cut and mask cleanup. Refine Selection opens a draft. Use Enter to apply, Esc to cancel, Q for a quick mask. Enable Preview before applying to inspect each stroke. Starting the next stroke accepts a ready preview. Save Selection stores the mask with its brush history.

[Korean validation report](docs/PHASE_025_REPORT.md)

## 2.4.0-alpha · PHASE 024

Press W for Magic Wand. Click a color or drag horizontally for tolerance. Toggle Contiguous or choose Lab. Live Preview keeps a draft until Apply. Select → Similar, Grow and Background by Color use the same sampling settings. Invert a background and use Ctrl+J to preserve the subject on a new layer.

[Korean validation report](docs/PHASE_024_REPORT.md)

## 2.3.0-alpha · PHASE 023

Right-click Lasso and choose Magnetic Lasso. Click once and follow the edge with the pointer up. Ctrl-click for an exact anchor. Alt-click or Alt-drag after starting to correct a segment. Enter closes, Q previews and Esc cancels. Use Edit Selection Path to lock or redraw sections and save the path before applying.

[Korean validation report](docs/PHASE_023_REPORT.md)

## 2.2.0-alpha · PHASE 022

Added freehand, polygonal and hybrid selection tools with path editing, saved paths, stabilization, winding rules, 15 presets, and cancellable rasterization. Magnetic tracing remains a future extension.

[Korean validation report](docs/PHASE_022_REPORT.md)

## 2.1.0-alpha · PHASE 021

Document alpha selections, marquee input, saved masks, feather, transform handles, overlays and selection-aware raster edits with undo.

[Korean validation report](docs/PHASE_021_REPORT.md)

## 2.0.0-alpha · PHASE 020

Protect nested content recovery until its parent is durable. Validate library rows independently, isolate transient renders and bound sparse effect passes. Added end-to-end design, recovery, display and load checks.

[Korean validation report](docs/PHASE_020_REPORT.md)

## 1.9.0-alpha · PHASE 019

Added the Align dock, immutable layout solver, live move, spacing, path and circular previews, overlap diagnostics and indexed smart guides. Fixed duplicate viewport keys and preserved single selection in the layer list.

[Korean validation report](docs/PHASE_019_REPORT.md)

## 1.8.0-alpha · PHASE 018

Adds rulers, saved guides, layout and grid presets, measurement and dimension tools, calibrated scales, print frames, snapping, Info and Navigator controls.

[Korean validation report](docs/PHASE_018_REPORT.md)

## 1.7.0-alpha · PHASE 017

Editable clipboard entries, cross-document transfer, selection masks, transform repetition and linear, grid and radial arrays.

[Korean validation report](docs/PHASE_017_REPORT.md)

## 1.6.0-alpha · PHASE 016

Smart objects support shared and independent copies, editable nested projects, cached external sources, replacement, smart filters and portable packages.

[Korean validation report](docs/PHASE_016_REPORT.md)

## 1.5.0-alpha · PHASE 015

Enabled seven advanced effects, 40 professional presets, custom curves, interactive shadow placement and worker previews.

[Korean validation report](docs/PHASE_015_REPORT.md)

## 1.4.0-alpha · PHASE 014

Added independent layer styles, gradient and pattern editors, reusable .bstyle libraries and per-document lighting.

[Korean validation report](docs/PHASE_014_REPORT.md)

## 1.3.0-alpha · PHASE 013

Added 27 verified blend modes, conditional channel ranges, coverage previews, local presets and background-aware export.

[Korean validation report](docs/PHASE_013_REPORT.md)

## 1.2.0-alpha · PHASE 012

- Added cross-group movement, shared transforms, temporary link suspension, member selection, partial unlink and independent duplicates.
- Added editable clipping chains, group clipping, alpha and source previews, coverage-aware picking, selected export modes and chain rasterization.
- Saved links and clip references in projects, recovery and layer comps using layerRelationsV1. PSD export warns before flattening clipped documents and omitting motion links.
- [Korean validation report](docs/PHASE_012_REPORT.md) · [Linked editing](docs/LAYER_LINKING.md) · [Clipping](docs/CLIPPING_MASK.md)

## 1.1.0-alpha · PHASE 011

- Added editable RGB effects, Fill, transform and effect locks, view isolation, property transfer, rasterization, layer diagnostics and neutral Pass Through groups.
- Added a dockable Layer Comps panel, selectable exports, versioned records and old-project defaults. New data is protected by the advancedLayerV1 feature flag.
- [Korean validation report](docs/PHASE_011_REPORT.md) · [Rendering and editing](docs/NON_DESTRUCTIVE_EDITING.md)

## 1.0.0-alpha · PHASE 010

- Restored project saves, resize, JPEG/PNG export and backup storage on the tested Windows WebKit build. Retry failed IndexedDB opens.
- Constrain scaled export dialogs and menus. Added keyboard menu traversal, local diagnostics, recoverable panel boundaries, bilingual in-app guides and build information.
- Load export, batch, workspace and help dialogs on demand. Keep .bcanvas and .bworkspace at 1.0.0. Added five-browser, visual, data integrity and disposal checks and local web packaging.
- [Alpha report](docs/PHASE_010_REPORT.md) · [Known issues](docs/KNOWN_ISSUES.md)

## 0.9.0-alpha · PHASE 009

- Open layered PSD, TIFF pages, SVG and icons. Export As compares real encoded bytes with the source. File → Automate handles conversion. Export layers and [game assets](docs/GAME_ASSET_EXPORT.md) individually or in ZIP files. See the [format matrix](docs/FILE_COMPATIBILITY.md), [file engine](docs/FILE_ENGINE.md) and [license inventory](docs/THIRD_PARTY_LICENSES.md).

## 0.8.0-alpha · PHASE 008

- Use Image for image and canvas dimensions, resolution, rotation, Trim and Reveal All. C starts a non-destructive crop with straightening and perspective correction. File → Batch Resize processes local files sequentially.

## 0.7.0-alpha · PHASE 007

- Use V for canvas selection, drag, duplication, snapping and alignment. Edit → Free Transform edits geometry, pivot, interpolation and perspective. Press Enter to apply or Escape to cancel.

## 0.6.0-alpha · PHASE 006

- Added split docks, grouped and floating panels, compact rails, six workspaces, named layouts, recovery and .bworkspace exchange.
- Added screen modes, customizable toolbar, keyboard editor, scaling, themes and layout diagnostics.

## 0.5.0-alpha · PHASE 005

- Added a document command registry, transactions and multi-file placement, timeline navigation, snapshot management, memory limits, diagnostics and a private RGBA patch foundation.
- Added editable document name and PPI. Saved projects and recovery still contain committed document content only.

## 0.4.0-alpha · PHASE 004

- Added raster and nested group editing, isolated composition, selection, reorder, locks, labels, search, preview, sixteen blend modes and reversible merges.
- Added layerTree project capability, defaults for previous flat files and a windowed layer panel.

## 0.3.0-alpha · PHASE 003

- Added a Canvas 2D backend contract, demand-driven frame scheduling, dirty areas, tiles, bounded cache and render diagnostics.
- Added display controls, eight blend operations, layer opacity and Navigator viewport navigation. Preserved the .bcanvas 1.0.0 container.

## 0.2.0-alpha · PHASE 002

- Added .bcanvas format 1.0.0, ZIP workers, schema validation, checksums, previews and lossless assets.
- Added Save, Save As, Save All, multi-file opening, duplicate, import as layer, document details, recent projects and guarded close operations.
- Added browser-local auto save, a recovery center, storage preferences, persistent bilingual settings and revision-aware undo and redo.
- Corrected actual-size sampling on odd viewport dimensions. Moved large raster encoding to an OffscreenCanvas worker when supported.

## 0.1.0-alpha · PHASE 001

- Created a bilingual desktop browser workspace and a strict TypeScript toolchain.
- Added document presets, separate tabs, reversible layer rename and visibility commands, Canvas 2D navigation, raster import and PNG/JPEG export.
- Project persistence and painting remain future work at this version.
