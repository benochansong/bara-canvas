# BARA CANVAS · Digital Image Studio · 5.1.0-alpha

## 051 · BARA CHROMA

Open Window → Color Studio or Color Inspector. Foreground and background chips open the same editor. Edit → Preferences → Color Management controls the RGB coordinates, sampling, gamut mapping and gradient interpolation. New document color operations and sampler points require the chromaV1 reader. Save a separate project copy when working with older versions. See [051](PHASE_051_REPORT.md).

## 050 · Integrated web alpha

Keep .bcanvas originals and separate copies of recovery downloads. This build corrects group-source luminosity refresh, adds selected-area raster insertion, physical size controls and a recovery shortcut. [Release criteria](RELEASE_READINESS.md) · [QA](QA_TEST_REPORT.md) · [Limits](KNOWN_ISSUES.md).

## 4.9.0-alpha · Composite Studio

Use overlapping images, set a reference and inspect the alignment before exporting. Keep an editable group in your project, or create a new document to use the entire panorama. [Measurements](PHASE_049_REPORT.md)

## 4.8.0-alpha · Luminosity Studio

Choose a region by its tone, narrow it with a color or a selection, and save a weighted mask. Create a new adjustment over **Layers Below** for live updates. Exposure Blend saves three inputs and a composite in one group. [Results and limits](PHASE_048_REPORT.md)

## 4.7.0-alpha · Channels and Texture Lab

Paint one RGB component or use a duplicate as a mask. Mix sources from open documents, extract packed maps and inspect a material on five shapes. Save a separate .bcanvas with **Apply settings** to keep the inputs and mapping. Use **Import data PNG** for raw game textures. Material ZIP includes a proposed BARA_CANVAS_MATERIAL v1 manifest. Engine integration remains unverified. [Results and limits](PHASE_047_REPORT.md)

## 4.6.0-alpha · Smart Filters

Build a stack with Filter → Filter Gallery. Compare, reorder and tune each effect without changing the source. The gallery supports pixel masks, vector paths, 30 starting looks and reusable custom presets. Save a separate .bcanvas to retain editable settings. Earlier builds do not understand the new stack feature. [Implementation and checks](PHASE_046_REPORT.md)

## 4.5.0-alpha · Editable adjustments

Use Window → Adjustments to add tone, color and creative edits. Properties supports comparison and presets. Save a new .bcanvas copy before exchanging files with older editors. [Verification](PHASE_045_REPORT.md)

## 4.4.0-alpha · Clipping stacks and group masks

Use **Layer → Clipping Stack** to position content, duplicate the complete stack or convert it to a group. The new Group Mask commands include a hidden raster copy that preserves the editable original. Masked Pass Through now mixes the result of the children with their incoming backdrop. A clipped pass-through base supplies its own silhouette.

Save a .bcanvas master. Older readers may reject the new group compositing feature. Files from 4.3 or earlier open with isolated rendering where an enabled mask previously forced isolation. A recovered clipping reference opens as a dirty copy. Review and save separately.

Read the [phase report](PHASE_044_REPORT.md) for measurements, supported layer types and test limits.

## 4.3.0-alpha · Vector paths and masks

Draw a work path with P. Click the first point to close it and choose Add Vector Mask. Use Shift+A to edit individual points or A to move contours. Separate grayscale and diamond thumbnails let one layer use two masks. Save the layered original as .bcanvas. Projects using paths or vector masks require a reader with vectorsV1.

[Phase 043 validation](PHASE_043_REPORT.md) covers rendering, editable contours, conversion limits and project compatibility.

## 4.2.0-alpha · Mask precision

Use the mask thumbnail's context menu for a transform, a gradient or edge refinement. Compare both sides in the options bar, then apply once. Density and feather are reversible. A mask move between layers and its replacement are one history step. New projects can require maskPropertiesV1. Keep the layered original when sharing with older readers.

See [Phase 042 validation](PHASE_042_REPORT.md).

## 4.1.0-alpha · Layer masks

Add a mask from the Layers footer and switch editing targets with the thumbnails. Use Layer → Layer Mask for reveal, hide, transparency transfer, selection operations, fills, linking and application. The editable master keeps grayscale tiles losslessly. Inspection views are excluded from image exports.

Apply and transfer require an unlocked, untransformed pixel layer with a native image, integer position and no dependent clipping or effects. Review the confirmation and save a separate master. Keep the hidden source from a transfer for recovery. See [the validation report](PHASE_041_REPORT.md).

## 4.0.0-alpha · Painting and restoration integration

Use I to sample foreground, Alt-click for background and X to swap. K and O option bars have navigation arrows when space runs out. A single tap keeps its size after a tapered preset. Patch and filter duplicates hide their original in one undoable action to preserve partial transparency. Keep the original hidden while editing the copy.

Desktop alpha. Local, synthetic and simulated pen tests have limits. Review detailed textures, embedded color profiles and exports before relying on results. Keep separate native backups.

K opens Blur, Sharpen and Smudge. Use Window → Filter Brush Settings to compare the result with the original. Local Filter Mask stores editable blur and sharpen settings. Save a new master before working in this alpha. Earlier readers cannot render the required localFilterV1 feature. Large brushes can take seconds. See [Phase 039](PHASE_039_REPORT.md).

Alpha channel for local evaluation. Open the web app from a local HTTP server. See README.md in the extracted folder and the English or Korean user guide.

- Edit RGB/8 images in multiple tabs. Arrange and group layers, adjust opacity and blend, reposition panels, edit shortcuts and switch languages.
- Move, align, transform, crop, straighten, resize and resample images. Compare real export previews, export individual layers and prepare game textures or batch conversions.
- Keep editable masters as .bcanvas 1.0.0. Save layouts separately as .bworkspace 1.0.0. New layer features use required feature flags. Open linked or clipped projects in version 1.2.0-alpha or later.
- Link layers for common motion and transform, clip a texture above a silhouette with Ctrl+Alt+G, preview coverage and export alternate designs from Layer Comps. PSD output flattens clipped documents and omits links.
- This build includes editable effects, Fill, isolation and locks. It fixes native saves and common raster exports in the tested WebKit engine, retries local storage failures, keeps large export controls within the viewport and adds keyboard menu navigation, local diagnostics, help and panel recovery.
- Use PNG or JPEG for routine exchange. Verify PSD, TIFF, GIF, SVG, AVIF and WebP results before sharing. Read KNOWN_ISSUES.md. Confirm downloaded files on disk. Keep originals and make frequent manual saves. Recovery depends on the browser profile.

No public deployment or installer accompanies this build.

## PHASE 013

Added 27 verified blend modes, conditional channel ranges, coverage previews, local presets and background-aware export.

## PHASE 014

Added independent layer styles, gradient and pattern editors, reusable .bstyle libraries and per-document lighting.

## PHASE 015

Enabled seven advanced effects, 40 professional presets, custom curves, interactive shadow placement and worker previews.

## PHASE 016

Smart objects support shared and independent copies, editable nested projects, cached external sources, replacement, smart filters and portable packages.

## PHASE 017

Editable clipboard entries, cross-document transfer, selection masks, transform repetition and linear, grid and radial arrays.

## PHASE 018

Adds rulers, saved guides, layout and grid presets, measurement and dimension tools, calibrated scales, print frames, snapping, Info and Navigator controls.

## PHASE 019

Added the Align dock, immutable layout solver, live move, spacing, path and circular previews, overlap diagnostics and indexed smart guides. Fixed duplicate viewport keys and preserved single selection in the layer list.

## PHASE 020

Protect nested content recovery until its parent is durable. Validate library rows independently, isolate transient renders and bound sparse effect passes. Added end-to-end design, recovery, display and load checks.

## PHASE 021

Document alpha selections, marquee input, saved masks, feather, transform handles, overlays and selection-aware raster edits with undo.

## PHASE 022

Added freehand, polygonal and hybrid selection tools with path editing, saved paths, stabilization, winding rules, 15 presets, and cancellable rasterization. Magnetic tracing remains a future extension.

## PHASE 023

Right-click Lasso and choose Magnetic Lasso. Click once and follow the edge with the pointer up. Ctrl-click for an exact anchor. Alt-click or Alt-drag after starting to correct a segment. Enter closes, Q previews and Esc cancels. Use Edit Selection Path to lock or redraw sections and save the path before applying.

## PHASE 024

Press W for Magic Wand. Click a color or drag horizontally for tolerance. Toggle Contiguous or choose Lab. Live Preview keeps a draft until Apply. Select → Similar, Grow and Background by Color use the same sampling settings. Invert a background and use Ctrl+J to preserve the subject on a new layer.

## PHASE 025

Press W for the last color selection tool, Shift+W to cycle, or right-click its icon. Choose Quick Selection and brush well inside the subject. After New Selection, the brush switches to Add by default. Hold Alt to subtract. Use [ and ] for size, Shift with either for hardness. Right-click the canvas for pressure, spacing, texture, maximum expansion, Graph Cut and mask cleanup. Refine Selection opens a draft. Use Enter to apply, Esc to cancel, Q for a quick mask. Enable Preview before applying to inspect each stroke. Starting the next stroke accepts a ready preview. Save Selection stores the mask with its brush history.

## PHASE 026

Select → Color Range opens a local image and mask preview. Click in the preview or drag the title to expose the document. Shift adds a color and Alt excludes one. Adjust Fuzziness, the sampled area, spatial reach, hue, tone or alpha. Switching to a family or tone keeps samples on file but turns off sample matching until enabled again. The Analysis tab extracts a palette. Drag histogram limits to restrict the mask, and reset the histogram to remove that restriction. OK calculates the full-resolution mask in one history step. Save Selection stores the settings and samples with the mask.

## PHASE 027

Select → Modify Selection opens a non-destructive stack of mask operations. Add a step or use Select → Modify, Cleanup or Cleanup Selection. Adjust the kernel and boundary rules, protect seeds and inspect the difference or trimap. Apply writes one history entry. Layer → Matting creates a separate raster layer for Defringe or known white / black matte correction. Start with a transparent subject and check the edge on both light and dark backgrounds.

## PHASE 028

Open **Select → Select and Mask** or press Ctrl+Alt+R (Cmd+Option+R). Start with a selection or paint with Quick Selection or Brush. Use Refine Edge Brush along an edge, check the result on black, white or a split view, and tune Smooth, Feather, Contrast and Shift Edge. Use Protect Foreground and Protect Background to constrain later passes. Apply returns a selection, adds a layer mask, creates a raster layer or document with or without a mask, or downloads a transparent PNG. Click an active layer’s mask thumbnail to edit it or Shift-click to toggle it. Existing masks can be replaced or multiplied. Use a new layer, document or PNG for color correction. Cancel discards the local history.

## PHASE 029

Open Select and Mask, then use Refine Hair on a selection or paint with the Hair Refinement Brush to restrict the region. The local CPU engine estimates alpha from multiple foreground and background samples in linear RGB. Refine hints with foreground, background, unknown, detail protection and eraser brushes. Inspect confidence and the trimap before applying. Balanced previews and High Quality output are the defaults. Export Alpha Mask, Trimap or the diagnostic Confidence Map as PNG. Choose a new layer, document or PNG for restored RGB. Estimates depend on the visible color evidence.

## PHASE 030

Select a masked layer. In Layer, load its mask as a selection, toggle it, invert it or delete it. Use Edit Layer Mask to refine the original mask. Select and Mask queues rapid strokes, keeps essential actions visible at narrow widths and reuses alpha, trimap and confidence views. Reselect and Duplicate Document retain the layer origin of a transparency selection. Save an editable .bcanvas before exporting PNG. See the feature matrix and QA report.

## PHASE 031

Create a transparent layer and press B. Click the foreground chip, enter a HEX color and confirm. Drag to paint, then Shift-click for a line. Open Brush Settings next to the tool name for six presets, pen size, stroke preview and sampling. In Layers, click the active mask thumbnail to paint luminance and the image thumbnail to return to color. Black hides and white reveals. Save the layers in .bcanvas or export a PNG.

## PHASE 032

Press B for the last brush or pencil, Shift+B to cycle. Press E for the last eraser, Shift+E to cycle through regular, background and magic erasers. Right-click a group to choose a tool. Select Pencil, zoom to 1600%, then choose View → Show → Pixel Grid. The Brush Settings button opens presets, tip shape, sampling and angle constraints. On a pixel layer, click the background with Magic Eraser to remove a connected color. Use Create Mask and Erase for a reversible cutout, then Restore Mask to reveal hidden pixels. Export transparent PNG and keep a layered .bcanvas master.

## PHASE 033

Choose Window → Brush Dynamics. Pick Inking Pen for pressure, or Mouse Drawing for speed. Expand Size, Angle, Roundness, Spacing, Opacity or Flow to set a source. Enabled controls take precedence over the older pressure switches. Open Edit → Preferences → Tablet for a response curve and Calibrate. Use light, typical and comfortably firm pen strokes, then test the suggested range before applying. Tablet Diagnostics shows received events per second. The isolated test area never edits the document. Profiles stay in local browser storage. Use Export for a portable JSON copy.

## PHASE 034

Open Window → Brushes for 49 built-in brushes, search, favorites and recent choices. Paint on a raster layer, select a shape and use Edit → Define Brush Preset or Define Pattern. You can also drop a PNG, JPEG or WebP into the library. Choose a mask or full color, adjust the tip and dynamics, then Save and Use. Texture also contains Pattern and Dual Brush controls. Ctrl-click to select several brushes, then Export Brushes. Use Backup Library to save all brushes, a category or user brushes. Import shows a preview and collision choices before writing. Data stays in this browser profile and site. Keep a separate backup.

## PHASE 035

Press S or choose Clone Stamp Tool. Alt-click a source (Option-click on macOS), then paint. Use Window → Clone Source to manage five independent slots, transform the source or switch off Aligned to repeat the same starting point. Choose Retouch Layer to keep the original and enable Current and Below, then toggle that layer to compare. Select a source in one open document and paint in another. Source slots are session-only. Save a .bcanvas project to retain the painted pixels.

## PHASE 036

Press J for the Healing Brush and Alt-click a clean source. Shift+J switches to Spot Healing. Use Window → Healing Settings for source matching, edge protection, grain, quality and output. Select Retouch Layer to keep the original intact. Turn on Preview Before Applying to compare up to three local candidates. Enter accepts, Escape cancels. A red or yellow area on the confidence map indicates a weaker local match. The score is heuristic. Large strokes can exceed the local solver or search budget.

## PHASE 037

The healing group now includes Patch Tool. Shift+J cycles through the three tools. Select an area, drag to a source or destination, and transform it in Patch Settings. Edit → Content-Aware Fill searches local image patches, reconstructs missing regions and supports protected areas, source editing, confidence visualization, alternate results and separate layers. The default preview uses Balanced. Review the High Quality pass before committing. No external image service is involved.

## 3.8 · Local retouch

Open Window → Retouch Settings. Use O and Shift+O to select Dodge, Burn or Sponge. Direct Adjustment writes RGB pixels. Adjustment Mask stores coverage and parameters separately from source layers. Neutral Gray Layer applies Soft Light by default. Save editable layers in .bcanvas with a compatible 3.8 reader. The histogram, comparison and warnings stay in the editor. Very large tips can take seconds. See the [validation report](PHASE_038_REPORT.md).
