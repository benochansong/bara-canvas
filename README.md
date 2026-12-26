# BARA CANVAS

**DIGITAL IMAGE STUDIO** · Imagine. Create. Transform.

Desktop browser raster editor · 5.9.0-alpha · Alpha channel. The app processes images locally.

Choose Window → Scope Studio for source and signal analysis. See [Scope Studio](docs/SCOPE_STUDIO.md) and the [059 verification report](docs/PHASE_059_REPORT.md).

Open a document and choose Window → LUT Studio to preview a look, bake a color grade, edit a color cube or save a reusable stack. See [LUT Studio](docs/LUT_ENGINE.md) and [Phase 058](docs/PHASE_058_REPORT.md).

## PHASE 055 · Gradient Editor

With a document open, press **G** or use **Window → Gradient Editor**. Drag an axis, edit colors and opacity independently, or select Freeform or Mesh. Apply a Fill and double-click its layer thumbnail to reopen the definition. See the [editor guide](docs/GRADIENT_EDITOR.md), [exchange formats](docs/GRADIENT_FILE_FORMATS.md) and [055 results](docs/PHASE_055_REPORT.md).

## PHASE 054 · Image Color Analyzer

Open **Window → Image Color Analyzer** to extract a weighted palette, inspect maps and statistics, compare references or save a report. See [Using the analyzer](docs/IMAGE_COLOR_ANALYSIS.md), [performance](docs/COLOR_ANALYSIS_PERFORMANCE.md) and [054 results](docs/PHASE_054_REPORT.md).

## PHASE 053 · Color Library

Open **Window → Color Library** for 116 palettes, nested groups, search, comparison, preview and local exchange. See [Using the library](docs/COLOR_LIBRARY.md), [File support](docs/COLOR_FILE_FORMATS.md) and [053 results](docs/PHASE_053_REPORT.md).

## PHASE 052 · Harmony Studio

Open **Window → Harmony Studio** for interactive RGB, RYB, HSL, HSV and OKLCH wheels, role-based previews, contrast suggestions, presets and selected layer recoloring. See [Harmony Studio](docs/COLOR_HARMONY.md) and [052 results](docs/PHASE_052_REPORT.md).

## PHASE 051 · BARA CHROMA

Use **Window → Color Studio** for precise color editing and **Window → Color Inspector** for live measurements. See [Color management](docs/COLOR_MANAGEMENT.md), [Accuracy](docs/COLOR_ACCURACY_REPORT.md) and the [051 results](docs/PHASE_051_REPORT.md).

## PHASE 050 · Integrated desktop web alpha

Create a print document in physical units, open local backups from the welcome screen, or insert a gradient, text or a shape on a new raster layer. Keep an editable .bcanvas copy before exporting. See the [audit](docs/PHASE_050_MASTER_AUDIT.md), [test evidence](docs/QA_TEST_REPORT.md), [shortcuts](docs/SHORTCUTS.md), [limits](docs/KNOWN_ISSUES.md) and [release decision](docs/RELEASE_READINESS.md).

Windows PowerShell with Node.js ≥22.13 and pnpm 11.25.0

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd dev --host 127.0.0.1
```

For verification with local Chrome, stop the development server first if it occupies port 5187.

```powershell
pnpm.cmd list --depth 0
pnpm.cmd qa:audit
pnpm.cmd lint
pnpm.cmd format:check
pnpm.cmd test --maxWorkers=3
$env:BARA_BROWSER = "chrome"
pnpm.cmd test:e2e --workers=4 --output=.tmp/full50
pnpm.cmd build
pnpm.cmd package:web
pnpm.cmd preview --host 127.0.0.1
```

Build runs the strict TypeScript check before Vite. Use one worker for isolated timing runs. The ZIP is local and requires an HTTP server. Data and recovery storage are per browser and origin.

## PHASE 049

**Image → Composite Studio** combines 2–20 local inputs. **Edit → Auto-Align Layers** and **Auto-Blend Layers** open the same session for registration and mixing. Keep the editable group to revisit inputs. [Measurements and limitations](docs/PHASE_049_REPORT.md)

## PHASE 048

**Image → Luminosity Studio** builds reusable tonal selections, channels and local adjustments. **Image → Exposure Blend** combines three exposures in linear RGB and keeps an editable source group. [Tests, measurements and limits](docs/PHASE_048_REPORT.md)

## PHASE 047

Open **Image → Channels** to compare a color plane, save it as an independent channel and paint a mask. **Image → Texture Lab** packs 8-bit data maps, previews a material and exports a PNG or ZIP. Use the lab’s PNG importer for textures with meaningful RGB under transparent pixels.

[Channel and texture report](docs/PHASE_047_REPORT.md) · [English guide](docs/USER_GUIDE_EN.md) · [한국어 안내](docs/USER_GUIDE_KO.md)

## PHASE 046

Choose an image layer and open Filter → Filter Gallery. Combine 22 editable filters, paint a mask, and compare the result before applying. [Smart Filter tests and measurements](docs/PHASE_046_REPORT.md)

## PHASE 045

Open Window → Adjustments or Layer → New Adjustment Layer. Edit curves, sample the underlying colors, compare, then save masks and settings in .bcanvas. [Tests and measurements](docs/PHASE_045_REPORT.md)

[English guide](docs/USER_GUIDE_EN.md) · [한국어 사용법](docs/USER_GUIDE_KO.md) · [Alpha release notes](docs/ALPHA_RELEASE_NOTES.md) · [Known limitations](docs/KNOWN_ISSUES.md) · [Phase 011 validation](docs/PHASE_011_REPORT.md) · [Phase 012 validation](docs/PHASE_012_REPORT.md)

Keep a .bcanvas master and verify downloads. This web candidate targets desktop editing and layered RGB/8 projects. Advanced PSD, TIFF, color management, animation and GPU support have limitations. See the [feature matrix](docs/FEATURE_MATRIX.md) before relying on an exchange format.

## PHASE 044

Use Ctrl+Alt+G to clip a photograph to a masked base. Open Layer → Clipping Stack to fit or fill the visible shape, duplicate the stack or turn it into a group. Group masks now support backdrop-aware Pass Through blending.

[클리핑 및 그룹 검증](docs/PHASE_044_REPORT.md) · [사용법](docs/USER_GUIDE_KO.md) · [조정 레이어 준비](docs/PHASE_045_PREPARATION.md)

## PHASE 043

Press P to start a path. Drag to curve, close the outline, then add a vector mask. Use A for contours and Shift+A for individual anchors. Edit the vector and raster masks independently on one layer.

[벡터 마스크 검증](docs/PHASE_043_REPORT.md) · [사용법](docs/USER_GUIDE_KO.md) · [클리핑 마스크 준비](docs/PHASE_044_PREPARATION.md)

## PHASE 042

Adjust mask strength, feather, transform and edge shape, draw gradients and compare the result before committing. Drag the thumbnail to transfer a mask or Alt/Option-drag to duplicate.

[마스크 정밀 편집 검증](docs/PHASE_042_REPORT.md) · [사용법](docs/USER_GUIDE_KO.md) · [벡터 마스크 준비](docs/PHASE_043_PREPARATION.md)

## PHASE 041

[레이어 마스크 검증](docs/PHASE_041_REPORT.md) · [지원 범위](docs/FEATURE_MATRIX.md) · [다음 단계 준비](docs/PHASE_042_PREPARATION.md)

Select one image and click Add Layer Mask in Layers. Paint black to hide, X to swap to white and restore. Alt-click the mask to isolate it or Shift-click to compare. Save a .bcanvas master before applying a mask.

## PHASE 040

[통합 검증](docs/PHASE_040_REPORT.md) · [기능 감사](docs/IMPLEMENTATION_AUDIT_040.md) · [그리기와 사진 보정](docs/USER_GUIDE_PAINTING_RET0UCH.md) · [QA](docs/QA_4_0_0_ALPHA.md)

Press I to pick colors, B to draw, S to clone, J for restoration, O for tone and K for local filters. Shift cycles grouped tools. Work on a copy and keep an editable .bcanvas master.

## PHASE 013

Open Layer → Blending Options. Choose a mode, split either slider with Alt-drag, inspect Combined Coverage and apply. Save advanced settings in .bcanvas. Shift + plus or minus cycles modes.

[한국어 검증 보고서](docs/PHASE_013_REPORT.md)

## PHASE 014

Open Layer → Layer Style or use ƒx in the Layers panel. Click a preset or add an overlay, then compare with Preview. OK records one edit. Layer Style Tools copies, pastes and scales effects. A .bstyle file includes custom tiles.

[한국어 검증 보고서](docs/PHASE_014_REPORT.md)

## PHASE 015

Use Layer Style to add strokes, lighting and shadows. Drag a shadow on the canvas with Shift for 15° increments. Choose a contour, add texture or set Fill to zero to keep the outline alone.

[한국어 검증 보고서](docs/PHASE_015_REPORT.md)

## PHASE 016

Use Layer → Smart Objects to convert a layer or adjacent siblings. Double-click its thumbnail, edit in the new tab, and press Ctrl+S. Save the parent project separately. Ctrl+J shares a source. New Smart Object via Copy starts an independent document. File → Place Embedded or Place Linked opens a placement preview. Use Window → Assets to inspect, export or repair sources.

[한국어 검증 보고서](docs/PHASE_016_REPORT.md)

## PHASE 017

Edit → Copy preserves the selected layer structure in Window → Clipboard History. Use Select → Pixel Selection to define a feathered rectangle, ellipse or polygon. Paste Into and Paste Outside create an isolated group with a fixed mask. Edit → Duplicate Array previews a layout, and Apply records one operation. Step and Repeat counts additional copies.

[한국어 검증 보고서](docs/PHASE_017_REPORT.md)

## PHASE 018

Open View → Ruler Settings to set PPI, units and origin. Drag guides from either ruler. Use View → Guides or Grids for layout and grid presets. Choose Measure Tool, drag a distance or click vertices. Window → Info shows the sampled composite. Save in .bcanvas. View → Measurements → Export PNG with Dimensions includes only explicit dimensions over the image.

[한국어 검증 보고서](docs/PHASE_018_REPORT.md)

## PHASE 019

Open Window → Align. With Move active, click an already selected object on the canvas to pin it, or choose a key in Align or Properties. Use a blank gap for equal spacing, or enter a length such as 24px or 5mm. Object opens precision movement, arc, path, group layout, matching, pixel alignment and snap settings. Alt hover measures and Ctrl during a drag bypasses snapping by default. Shift constrains the angle. Escape cancels the preview.

[한국어 검증 보고서](docs/PHASE_019_REPORT.md)

## PHASE 020

Use Help to clear derived caches. Save embedded edits back to the parent and save the parent project to disk. On recovery open the parent before a nested edit. A startup error offers a retry, workspace reset and recovery bypass. Bypassing leaves backups in storage.

[한국어 검증 보고서](docs/PHASE_020_REPORT.md)

## PHASE 021

Press M to draw, Shift+M to cycle shapes, Q for a mask preview. Ctrl-click a layer thumbnail to load alpha. Use Select → Save Selection and Window → Selections to reuse a mask. Edit → Adjust Selected Pixels applies supported adjustments to the selected area.

[한국어 검증 보고서](docs/PHASE_021_REPORT.md)

## PHASE 022

Press L to resume the lasso or Shift+L to cycle tools. Drag for freehand, click corners for a polygon, or combine clicks and drags in Hybrid Lasso. Close with Enter or the starting point. Enable Edit Before Apply to move or insert points, preview the result with Q, or save an editable path. Select → Selection Paths opens saved geometry. Save Selection keeps the alpha mask.

[한국어 검증 보고서](docs/PHASE_022_REPORT.md)

## PHASE 023

Right-click Lasso and choose Magnetic Lasso. Click once and follow the edge with the pointer up. Ctrl-click for an exact anchor. Alt-click or Alt-drag after starting to correct a segment. Enter closes, Q previews and Esc cancels. Use Edit Selection Path to lock or redraw sections and save the path before applying.

[한국어 검증 보고서](docs/PHASE_023_REPORT.md)

## PHASE 024

Press W for Magic Wand. Click a color or drag horizontally for tolerance. Toggle Contiguous or choose Lab. Live Preview keeps a draft until Apply. Select → Similar, Grow and Background by Color use the same sampling settings. Invert a background and use Ctrl+J to preserve the subject on a new layer.

[한국어 검증 보고서](docs/PHASE_024_REPORT.md)

## PHASE 025

Press W for the last color selection tool, Shift+W to cycle, or right-click its icon. Choose Quick Selection and brush well inside the subject. After New Selection, the brush switches to Add by default. Hold Alt to subtract. Use [ and ] for size, Shift with either for hardness. Right-click the canvas for pressure, spacing, texture, maximum expansion, Graph Cut and mask cleanup. Refine Selection opens a draft. Use Enter to apply, Esc to cancel, Q for a quick mask. Enable Preview before applying to inspect each stroke. Starting the next stroke accepts a ready preview. Save Selection stores the mask with its brush history.

[한국어 검증 보고서](docs/PHASE_025_REPORT.md)

## PHASE 026

Select → Color Range opens a local image and mask preview. Click in the preview or drag the title to expose the document. Shift adds a color and Alt excludes one. Adjust Fuzziness, the sampled area, spatial reach, hue, tone or alpha. Switching to a family or tone keeps samples on file but turns off sample matching until enabled again. The Analysis tab extracts a palette. Drag histogram limits to restrict the mask, and reset the histogram to remove that restriction. OK calculates the full-resolution mask in one history step. Save Selection stores the settings and samples with the mask.

[한국어 검증 보고서](docs/PHASE_026_REPORT.md)

## PHASE 027

Select → Modify Selection opens a non-destructive stack of mask operations. Add a step or use Select → Modify, Cleanup or Cleanup Selection. Adjust the kernel and boundary rules, protect seeds and inspect the difference or trimap. Apply writes one history entry. Layer → Matting creates a separate raster layer for Defringe or known white / black matte correction. Start with a transparent subject and check the edge on both light and dark backgrounds.

[한국어 검증 보고서](docs/PHASE_027_REPORT.md)

## PHASE 028

Open **Select → Select and Mask** or press Ctrl+Alt+R (Cmd+Option+R). Start with a selection or paint with Quick Selection or Brush. Use Refine Edge Brush along an edge, check the result on black, white or a split view, and tune Smooth, Feather, Contrast and Shift Edge. Use Protect Foreground and Protect Background to constrain later passes. Apply returns a selection, adds a layer mask, creates a raster layer or document with or without a mask, or downloads a transparent PNG. Click an active layer’s mask thumbnail to edit it or Shift-click to toggle it. Existing masks can be replaced or multiplied. Use a new layer, document or PNG for color correction. Cancel discards the local history.

[한국어 검증 보고서](docs/PHASE_028_REPORT.md)

## PHASE 029

Open Select and Mask, then use Refine Hair on a selection or paint with the Hair Refinement Brush to restrict the region. The local CPU engine estimates alpha from multiple foreground and background samples in linear RGB. Refine hints with foreground, background, unknown, detail protection and eraser brushes. Inspect confidence and the trimap before applying. Balanced previews and High Quality output are the defaults. Export Alpha Mask, Trimap or the diagnostic Confidence Map as PNG. Choose a new layer, document or PNG for restored RGB. Estimates depend on the visible color evidence.

[한국어 검증 보고서](docs/PHASE_029_REPORT.md)

## PHASE 030

Select a masked layer. In Layer, load its mask as a selection, toggle it, invert it or delete it. Use Edit Layer Mask to refine the original mask. Select and Mask queues rapid strokes, keeps essential actions visible at narrow widths and reuses alpha, trimap and confidence views. Reselect and Duplicate Document retain the layer origin of a transparency selection. Save an editable .bcanvas before exporting PNG. See the feature matrix and QA report.

[한국어 검증 보고서](docs/PHASE_030_REPORT.md)

## PHASE 031

Create a transparent layer and press B. Click the foreground chip, enter a HEX color and confirm. Drag to paint, then Shift-click for a line. Open Brush Settings next to the tool name for six presets, pen size, stroke preview and sampling. In Layers, click the active mask thumbnail to paint luminance and the image thumbnail to return to color. Black hides and white reveals. Save the layers in .bcanvas or export a PNG.

[한국어 검증 보고서](docs/PHASE_031_REPORT.md)

## PHASE 032

Press B for the last brush or pencil, Shift+B to cycle. Press E for the last eraser, Shift+E to cycle through regular, background and magic erasers. Right-click a group to choose a tool. Select Pencil, zoom to 1600%, then choose View → Show → Pixel Grid. The Brush Settings button opens presets, tip shape, sampling and angle constraints. On a pixel layer, click the background with Magic Eraser to remove a connected color. Use Create Mask and Erase for a reversible cutout, then Restore Mask to reveal hidden pixels. Export transparent PNG and keep a layered .bcanvas master.

[한국어 검증 보고서](docs/PHASE_032_REPORT.md)

## PHASE 033

Choose Window → Brush Dynamics. Pick Inking Pen for pressure, or Mouse Drawing for speed. Expand Size, Angle, Roundness, Spacing, Opacity or Flow to set a source. Enabled controls take precedence over the older pressure switches. Open Edit → Preferences → Tablet for a response curve and Calibrate. Use light, typical and comfortably firm pen strokes, then test the suggested range before applying. Tablet Diagnostics shows received events per second. The isolated test area never edits the document. Profiles stay in local browser storage. Use Export for a portable JSON copy.

[한국어 검증 보고서](docs/PHASE_033_REPORT.md)

## PHASE 034

Open Window → Brushes for 49 built-in brushes, search, favorites and recent choices. Paint on a raster layer, select a shape and use Edit → Define Brush Preset or Define Pattern. You can also drop a PNG, JPEG or WebP into the library. Choose a mask or full color, adjust the tip and dynamics, then Save and Use. Texture also contains Pattern and Dual Brush controls. Ctrl-click to select several brushes, then Export Brushes. Use Backup Library to save all brushes, a category or user brushes. Import shows a preview and collision choices before writing. Data stays in this browser profile and site. Keep a separate backup.

[한국어 검증 보고서](docs/PHASE_034_REPORT.md)

## PHASE 035

Press S or choose Clone Stamp Tool. Alt-click a source (Option-click on macOS), then paint. Use Window → Clone Source to manage five independent slots, transform the source or switch off Aligned to repeat the same starting point. Choose Retouch Layer to keep the original and enable Current and Below, then toggle that layer to compare. Select a source in one open document and paint in another. Source slots are session-only. Save a .bcanvas project to retain the painted pixels.

[한국어 검증 보고서](docs/PHASE_035_REPORT.md)

## PHASE 036

Press J for the Healing Brush and Alt-click a clean source. Shift+J switches to Spot Healing. Use Window → Healing Settings for source matching, edge protection, grain, quality and output. Select Retouch Layer to keep the original intact. Turn on Preview Before Applying to compare up to three local candidates. Enter accepts, Escape cancels. A red or yellow area on the confidence map indicates a weaker local match. The score is heuristic. Large strokes can exceed the local solver or search budget.

[한국어 검증 보고서](docs/PHASE_036_REPORT.md)

## PHASE 037

Press J and then Shift+J twice to use Patch Tool. Draw or reuse a selection, then drag to sample a clean area or move a copy. Window → Patch Settings controls scale, rotation, feather and output. Edit → Content-Aware Fill offers local sample editing, protection, multi-scale patch matching, comparison and separate layers.

[한국어 검증 보고서](docs/PHASE_037_REPORT.md) · [기술 문서](docs/CONTENT_AWARE_FILL_ENGINE.md)

## PHASE 039

Use K and Shift+K for local blur, detail sharpening and directional smudge. Window → Filter Brush Settings includes 14 presets, paint pickup, pressure, selection-aware masks and synchronized comparisons.

[한국어 검증 보고서](docs/PHASE_039_REPORT.md) · [국소 필터](docs/LOCAL_FILTER_ENGINE.md) · [문지르기](docs/SMUDGE_ENGINE.md)

## PHASE 038

Press O for the last local retouch tool. Shift+O cycles through Dodge, Burn and Sponge. Use Window → Retouch Settings to set a tonal range, add protected color samples, compare results and inspect clipping. Choose Adjustment Mask for editable exposure or saturation. Save the master as .bcanvas. Projects with editable adjustments require a reader supporting localRetouchV1.

[한국어 검증 보고서](docs/PHASE_038_REPORT.md) · [색상 처리와 마스크](docs/LOCAL_RETOUCH_ENGINE.md)

## Layer workflow

Select multiple members and choose Layer → Link Layers. Use V or Free Transform to move them together. To clip a texture, select it above a silhouette and press Ctrl+Alt+G. Layer → Clipping preview shows the base alpha and the isolated result. Press Escape to leave the preview. PSD export flattens clipped documents and omits motion links.

[Linked editing](docs/LAYER_LINKING.md) · [Clipping masks](docs/CLIPPING_MASK.md) · [Composition](docs/CLIPPING_COMPOSITION.md)

Open an image. Layer → Effects adds editable brightness, contrast, grayscale or invert. The Layers panel offers Fill, advanced locks, an expandable effect stack and isolation. Window → Layer Comps captures design variants. File → Export → Layer Comps to Files writes individual images or ZIP. Keep an editable .bcanvas copy before rasterizing or exporting PSD.

[Layer engine](docs/ADVANCED_LAYER_ENGINE.md) · [Effects](docs/LAYER_EFFECT_STACK.md) · [Layer Comps](docs/LAYER_COMPS.md)

## Run locally

Use Node 24 LTS and pnpm 11.25.0. From the repository root run

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Open the localhost URL printed by Vite. Use a current desktop Chrome browser for the verified path. Web Crypto, workers, IndexedDB, Canvas 2D and raw DEFLATE streams are required for the complete workflow. Use localhost or a secure origin. Use a desktop viewport at least 1280 × 720. English is the default. Switch to Korean in the title bar or Preferences.

## Workflow

- Window → History opens the timeline. Click an entry or use arrows and Enter. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. Use Edit to make a session snapshot. Closing or recovering a tab starts fresh. [History](docs/HISTORY_ENGINE.md) · [Phase 005](docs/PHASE_005_REPORT.md).

- Create a document from File or choose one of seven size presets. RGB 8-bit pixels only. Each side is 1–8192 px, reduced to 4096 when a device reports 2 GB RAM or less. A buffer of 128 MiB or more triggers a warning. Browser and GPU limits still apply.
- Open or drop .bcanvas or [supported image files](docs/FILE_COMPATIBILITY.md). Each opens in a separate tab. Use H or Space to pan, Z to zoom, Alt-click to zoom out, or the wheel. View includes fit and actual size. Help lists shortcuts. Browser-reserved shortcuts may require the menu.
- Select layers, double-click to rename, toggle visibility, undo or redo. Export visible layers at native resolution or set a separate output size in Export As.
- Layer → Import Image as Layer or Shift-drop places images at the center of the current document. Ctrl/Cmd-click toggles selection. Shift-click selects ranges. Use Ctrl/Cmd + G to group, J with Ctrl/Cmd to duplicate and Alt-click an eye for Solo. Use the layer menu for labels, merging and thumbnail size. [Layer guide](docs/LAYER_SYSTEM.md) · [Phase 004](docs/PHASE_004_REPORT.md). File → Duplicate Document creates an independent copy.
- Save with Ctrl/Cmd + S. Save As uses Ctrl/Cmd + Shift + S. On supporting browsers the file picker selects a target and subsequent saves request overwrite confirmation. Other browsers download a .bcanvas file. Confirm the download only after it succeeds. Save All processes dirty tabs in order and stops on cancellation.
- Auto saves run every minute by default in this browser. Preferences controls the interval, recovery prompt and recent list. Recovery copies do not update your manual project. Recent entries may need you to select the original file again.
- File → Document Information shows dimensions, resolution metadata, revision and a preview. Browser export flattens visible pixels. Save keeps layers and workspace navigation.
- Painting, adjustment layers, other color modes, filters, native file associations, AI and desktop installers remain planned. The wordmark is temporary.

## BARA Render Engine

Use View to change preview quality, center the document, show the Navigator or inspect Render Diagnostics. Preferences → Display & Performance controls the grid, canvas color, wheel behavior, tile policy and cache budget. The active renderer is Canvas 2D. See [renderer](docs/RENDER_ENGINE.md), [measurements](docs/PERFORMANCE.md) and [Phase 003](docs/PHASE_003_REPORT.md).

## Project documentation

Read [file format](docs/PROJECT_FORMAT.md), [document lifecycle](docs/DOCUMENT_LIFECYCLE.md), [auto save and recovery](docs/AUTOSAVE_RECOVERY.md), [Phase 001](docs/PHASE_001_REPORT.md) and [Phase 002](docs/PHASE_002_REPORT.md).

## Workspaces

Use the title bar to switch profiles. Drag a panel tab to the center for a floating palette, to another tab to regroup, or to an edge to dock. Window → Manage Workspaces saves a named layout and exchanges .bworkspace files. Edit → Keyboard Shortcuts changes bindings. [Workspace guide](docs/WORKSPACE_ENGINE.md) · [Phase 006](docs/PHASE_006_REPORT.md).

## Move and transform

Use V for canvas selection, drag, duplication, snapping and alignment. Edit → Free Transform edits geometry, pivot, interpolation and perspective. Press Enter to apply or Escape to cancel. [Phase 007](docs/PHASE_007_REPORT.md).

## Image processing and crop

Use Image for image and canvas dimensions, resolution, rotation, Trim and Reveal All. C starts a non-destructive crop with straightening and perspective correction. File → Batch Resize processes local files sequentially. [Phase 008](docs/PHASE_008_REPORT.md).

## File import, export and interoperability

Open layered PSD, TIFF pages, SVG and icons. Export As compares real encoded bytes with the source. File → Automate handles conversion. Export layers and [game assets](docs/GAME_ASSET_EXPORT.md) individually or in ZIP files. See the [format matrix](docs/FILE_COMPATIBILITY.md), [file engine](docs/FILE_ENGINE.md) and [license inventory](docs/THIRD_PARTY_LICENSES.md). [Phase 009](docs/PHASE_009_REPORT.md).

## Verification

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e --workers=1
pnpm build
pnpm preview
```

With Chrome already installed, use `$env:BARA_BROWSER='chrome'` in PowerShell before running browser tests instead of installing Chromium. Static output goes to `dist/`. See [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [development rules](docs/DEVELOPMENT_RULES.md) and [third-party notices](public/THIRD_PARTY_NOTICES.txt).

## Local Alpha candidate

Run `pnpm build` and then `pnpm package:web`. Extract `release/BARA-CANVAS-5.0.0-alpha-web.zip` and run `python -m http.server 4173 --bind 127.0.0.1 --directory app` from the extracted folder. Visit [localhost](http://127.0.0.1:4173/). Opening the HTML file directly can block module workers. The package contains no installer. ZIPs, build output and test profiles stay local.

For browser coverage and reproducible visual checks see the [QA report](docs/QA_REPORT.md) and [browser results](docs/BROWSER_COMPATIBILITY.md).
