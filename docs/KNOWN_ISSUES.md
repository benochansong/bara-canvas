# BARA CANVAS 2.9.0-alpha · Known limitations

- **Persistence**. Download confirmation requires a manual disk check. Recent entries may require reselecting the file. Browser profile, origin, quota, permissions and private mode affect local backups. Last unsaved edits, undo stacks and session snapshots may be lost on reload. Save a separate .bcanvas before closing.
- **Compatibility**. Desktop localhost or HTTPS is required for the complete workflow. Browser chrome can intercept shortcuts. Access to clipboard, fullscreen and direct file writes varies. Use menus, file input and downloads. Windows Playwright WebKit coverage does not establish Safari compatibility.
- **Scale**. The editor targets at least 1280 × 720. Some settings scroll inside the panel. Bars and dialogs cap scaling to keep actions reachable. Small mobile screens, assistive technology conformance and all custom font/theme combinations remain unverified.
- **Size**. RGB 8-bit, up to 8192 px per side or 4096 on devices reporting 2 GB RAM or less. Independent full-size layers, history and temporary conversion buffers can exhaust memory sooner. Project limits include 64 unique raster assets, 320 MiB archive and 384 MiB decoded resources. Some codecs cap sides at 4096 px. A successful sparse 8192 test cannot establish a universal memory bound.
- **Formats**. PSD v1 RGB/8 is experimental. Preserve source files for text, effects, masks, clipping, profiles and smart objects. No Photoshop or PSB fidelity claim. TIFF is limited to supported 8-bit strips. GIF is static. SVG imports a restricted subset as pixels. AVIF and WebP use runtime capability checks. Advanced color management, animation and HDR editing are unavailable.
- **Rendering**. Canvas 2D, tiled rendering and approximation for projected pixels. WebGL/WebGPU backends, advanced painting and AI tools are outside this build. Interpolation and color management may differ between browsers.
- **Distribution**. This candidate contains a web build. No installer, external hosting, automatic updates, direct BARA ENGINE import or general third-party licensing clearance is provided.

## Phase 011

Large uncached point effects run synchronously. 8192² filtering can noticeably delay interaction. Cache storage and browser working memory are separate. Pass Through requires neutral group settings. Comp states share live content, so they cannot restore removed pixels or the old document geometry. Transform-only baking requires no effects. Rasterizing to a new layer leaves both copies visible. PSD bakes leaf effects and fill. Advanced group effects, fill and Pass Through require a flattened PSD. See the [report](PHASE_011_REPORT.md).

## Phase 012

Pass Through cannot be a chain endpoint. Full-chain baking requires a visible Normal base and keeps the sources visible, so stacked translucent duplicates can increase composite alpha. Clipped-content export alone can differ from blending against the base. Use full-chain export for interaction with base colors. A changed stack can invalidate comp references. PSD omits link metadata and flattens clipping. Point sampling near resampled edges can differ from filtered display alpha. Large CPU composites can stall interaction. See [measured limits](PHASE_012_REPORT.md).

## PHASE 013

RGB/8 sRGB only. Native canvas noise and rounding vary by platform. Exclusion failed the tested Chrome probe and uses software. No dedicated GPU backend. PSD may bake the full visible result. A BARA Dissolve seed cannot be exchanged with other applications.

## PHASE 014

Custom pattern imports fit within 256×256 px. Store an external .bstyle backup before clearing browser storage. Isolate a group before styling it. PSD copies of styled projects are flattened.

## PHASE 015

Extreme effect halos use lower-resolution masks. Style effects blend within an isolated source before final layer blending. Large composites may block interaction. Only sample previews are offloaded. Use .bcanvas to retain editable effects.

## PHASE 016

Link checks run on demand. Browsers without durable handles require reselection. Source files are never overwritten on child save. Placement stores the selected bytes, while conversion starts from decoded pixels. Limit 8,192 px per side, 16 nested levels, 64 bitmap IDs, 64 smart assets per archive and 320 MiB per project. PSD exports the rendered appearance of smart content. See [Phase 016](PHASE_016_REPORT.md) for limits.

## PHASE 017

System clipboard access requires browser support and permission. Choose Clipboard History for an explicit internal copy if a paste cannot be identified. Clipboard history is session-only. Selection masks use editable parameters at creation and stay fixed on the pasted group. Cut protects smart and styled pixels. Browser-reserved shortcuts may require remapping. See [Phase 017](PHASE_017_REPORT.md).

## PHASE 018

A single calibration assumes uniform scale across the image. Perspective guides are construction lines. Verify real dimensions independently. Guides and marks are stored at absolute document coordinates. Advanced presets retain descriptive English names. Very dense grids skip intermediate lines. No simulated bleed pixels are generated.

## PHASE 019

Flow places group children once. Key, repeat and sampled snap path are temporary. Visible bounds use the source alpha extent and conservative effect padding. Occlusion by other layers, full filter compositing, skewed local scale and text baselines are outside that model. Curve spacing uses an adaptive polyline. Dense guides and distant spacing candidates are limited for interaction. The 5000-record benchmark covers spatial queries, not a 5000-layer project.

## PHASE 020

Startup and native write failures use fault injection. No physical power loss, real linked drive, system-wide clipboard, DPI or multi-hour soak certification. Shared layer counts are distinct from full-resolution bitmap counts.

## PHASE 021

Selection edits are saved to .bcanvas and mark the document dirty. Pixel writing on smart objects requires a separate raster layer. Complex contours are capped for display. Quick Mask is a preview. Large copies and some shape operations run on the main thread.

## PHASE 022

Lasso paths support 100,000 input points each, up to 64 closed paths and 150,000 saved points per document. Save a path before leaving the tool. Unsaved input strokes have no crash recovery. Very complex or intersecting paths can bypass smoothing or simplification. The preview fill during drawing uses vector geometry. Q after placing points computes the combined mask. Stylus and multitouch coverage uses simulated events. No magnetic tracing in this version.

## PHASE 023

Magnetic Lasso can follow reflections, miss weak boundaries or bridge gaps. Use manual pins. The 24 MiB budget covers feature tiles only. Long traces use local refinement with a time budget. Saved magnetic paths require a reader with magneticV1 support.

## PHASE 024

Color matching uses 8-bit sRGB and D65. Border colors may include parts of the subject. Keep the original and inspect the mask. Projects with color sample metadata require colorSelectionV1. Large noisy images and CIEDE2000 can take longer.

## PHASE 025

Local expansion defaults to 512 document pixels. Add another stroke or increase Maximum Expansion for long objects. Similar foreground and background colours, translucent hair and narrow gaps can require manual correction. Very large, dense paths are bounded. Saved masks survive reframing. Non-uniform or clipped strokes lose editable seed geometry. Pending previews are transient.

## PHASE 026

The range editor downsamples large previews and their statistics. Fine features and colors can differ from the final full-resolution calculation. Similar colors in foreground and background require manual samples or a spatial constraint. Spill preview only flags potential contamination. Dense photos and many CIEDE2000 samples can be slow. Samples cut off during reframing leave the mask without editable range settings.

## PHASE 027

Mask analysis covers up to 8192². Large non-binary disks scan one horizontal chord per row offset. Use smaller radii for interactive feedback. Matting reads a rendered non-group layer up to 33,554,432 pixels. It depends on nearby opaque samples. Thin-detail protection estimates axial widths. It can miss diagonal hairs. Validation uses synthetic imagery.

## PHASE 028

Local edge estimation needs distinct foreground and background samples. Hair and fine detail maps are candidate diagnostics. Large grayscale filters, wide analysis radii, densely textured edges and full-resolution raster output can be slow. Document and PNG dimensions including padding and scaling must fit within 8192 px per axis. The profile option copies supported document metadata. Color management and physical pen hardware were not validated.

## PHASE 029

Sampling needs local color separation and visible sample pixels. Similar colors retain the starting mask. Hair candidates can include texture. Confidence is relative. Refraction, reflections and transmission through glass remain ambiguous. Hints and local history are session-only. One custom preset is stored per browser. Very large dense regions may exceed working memory limits.
