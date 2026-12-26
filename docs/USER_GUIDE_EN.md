# BARA CANVAS 5.1.0-alpha · Getting started

## 051 · BARA CHROMA

- Open Window → Color Studio or click a foreground or background chip. Right-click a native color input in a dialog for the precision editor. X swaps the chips and D restores black and white.
- Pick a field at the left. Switch numeric models beside HEX. Drag a channel label, use the arrow keys with optional Shift or enter a value. Check the mapped sRGB result before pressing OK. Cancel leaves the current target unchanged.
- Select a format and use the clipboard icon. You can also paste text into the value field and press Paste. Use + to add a swatch, then select a chip to manage it.
- In Window → Color Inspector choose a source, size and average. Click Freeze, click the image and set a reference. Resume to compare. Enable Color Sampler and click repeatedly, then press Esc. Use Move and click the new location. Points are part of the saved project.
- Edit → Preferences → Color Management controls the working composite. Assign keeps the numbers. Convert keeps the displayed color. Use a separate .bcanvas copy. For packed bytes and hidden RGB use Texture Lab data PNG.

## 050 · Start, edit and recover

1. Choose **File → New Document**. Set the unit, dimensions and PPI. A3 and A4 start at 300 PPI. Swapping dimensions preserves PPI. Verify pixel dimensions before creating the RGB 8-bit document.
2. Choose **File → Open** or drop an image or .bcanvas file. Reselect the original if a recent entry has lost access. Each tab keeps independent history.
3. Open **Gradient Tool**, **Type Tool** or **Shape Tool** on the left. Set position and colors. Choose **New Layer** to rasterize. Selection strength limits the output. An empty active selection prevents insertion. Use Ctrl+D to deselect.
4. Focus a panel tab, then use Left or Right to switch. The down arrow lists panels. The MiB readout estimates decoded pixels and counts shared images once.
5. Use **File → Save As** to keep an editable copy and **File → Export As** for delivery. Set a local autosave interval in **Preferences**. Open **Recovery Center** from the welcome screen, recover a copy and save it under a new name. Clearing browser storage can erase recovery copies.

[Keys](SHORTCUTS.md) · [Project format](FILE_FORMAT.md)

## 049 · Composite Studio

1. Select the source layers, or open **Image → Composite Studio** and add files or open documents. Select the row to edit. The radio sets the reference. Try **Auto-Align Layers** on overlapping images. Check the error and the Difference view. For four-corner placement, select a numbered corner in Transform, then click its destination.
2. Select Panorama, Focus Stacking, Exposure Fusion, Manual or Seamless Cloning. Set the projection before cropping. Use Prefer source or Exclude source to paint corrections. Green prefers, red excludes and mid gray restores automatic weights. Manual mode places other images over the reference. A black depth value is near by default.
3. Select **Editable group** and apply. Reopen from the group or a member. Replace a source to retain its four corners. **New layer** and PNG flatten the result. Smart Object placement uses only the planar transform. Cancel discards the draft. The local Undo and Redo controls act on the draft.

## 048 · Select by brightness

1. Open **Image → Luminosity Studio**. Choose a document and a layer, then H3 for bright detail, S2 for shadows or M2 for midtones. Shift selects a span of zones. Ctrl or Command toggles a zone. Click the image to sample a range. Alt-drag to pan.
2. Use **Color Range** and **Spatial selection** to exclude unrelated details. Check **False Color**, the histogram and **Exact stats** before saving a channel. Export personal presets as .bluma files.
3. Choose **Adjustment → Layers Below** as destination and source respectively, then **Dynamic Mask**. After applying, edit the adjustment. Reopen the studio on the layer for **Freeze Mask**. Choose Dodge or Burn and paint strokes to limit a new correction layer.
4. In **Image → Exposure Blend**, set dark, normal and bright inputs. Check alignment in Difference. Select a mask to favor the reference in moving regions. Create a group and save as .bcanvas. Select that group to reopen it. PNG stores the flattened result.

## Make a mask from a color channel

1. Open **Image → Channels**. Click Red, Green or Blue to compare edge contrast. The eye buttons change visibility. **Restore RGB** returns to the composite.
2. Choose **Duplicate Channel**. Open **Paint channel**, use Levels or the curve midpoint, and paint white to select or black to remove. Each stroke creates an undo step. Select an editable raster layer for direct RGB painting. Check the target name and enabled components in the editor.
3. Use **Load Channel as Selection** or Ctrl/⌘-click the thumbnail. Choose **Create mask from channel** for a layer or filter stack. Use **New Channel** to sample a mask or store a selection.
4. **Channel Calculations** combines two inputs, including other open documents. **Apply Image** writes to a chosen editable target. Review the destination and transparency setting before applying.

## Pack a game texture

Open **Image → Texture Lab**. Choose ORM. Drop the AO, roughness and metallic PNGs onto R, G and B. Each drop starts with the red component of that file. Pick the input channel explicitly for packed sources. For **Unpack**, switch it on before importing the combined PNG on the left. Choose the desired output planes, then **Extract channels**.

Check the size policy and each filter. Choose nearest for hard masks. Inspect RGB or a single plane, then try **3D** and vary lighting. Connect base color and normal maps on the left. Set the normal convention to match the final green direction. **Export Texture** writes raw PNG or a material ZIP with its proposed manifest. Use this path for hidden RGB. **Apply settings** saves the mapping and assets to the document. Use **File → Save As** for a reusable .bcanvas.

## Filter part of an image

Select an image and open **Filter → Filter Gallery**. Pick a filter or apply a preset. An existing selection limits a new filter. For a local correction, use **Hide all**, choose **Paint mask**, then paint white on the preview. Gray gives a weaker effect. Choose the stack mask to affect the whole sequence.

Drag the comparison divider and check detail at 100%. Apply commits the session in one undo step. Cancel discards it. In Layers, open the Filter Stack badge. Drag a row to reorder it, Alt-drag to duplicate it or double-click to edit. Use Filter to copy the stack and paste it onto another selected layer. Save a .bcanvas copy for future editing. Export an image to share the composite.

## Adjust a photograph

1. Select an image and optionally a region for the mask. Choose Window → Adjustments → Curves.
2. Click to add points. Drag or type Input and Output. Right-click to remove an interior point. Drag on image samples lower layers. Escape cancels a drag.
3. Select Vertical split and All adjustments. Drag the divider. Comparison stays out of exported pixels.
4. Click the adjustment icon in Layers for Properties or the mask thumbnail to paint. Use Layer → Layer Mask to add a mask. Ctrl+Alt+G clips the adjustment to the underlying image.
5. Expand Auto Adjustment for a distribution-based edit. Use My presets to save settings. Apply edits the same kind or adds layers. Export a selected preset or clear the selection to export all user presets. Save As .bcanvas for later editing.

## Fit a photograph into a silhouette

1. Place the silhouette underneath the photograph in the same folder. Select the photograph. Use **Layer → Create Clipping Mask**, Ctrl+Alt+G (Command+Option+G) or Alt/Option-click the bottom edge of its row.
2. Open **Layer → Clipping Stack → Edit Clipped Content**. Fit keeps the entire image inside the visible base bounds. Fill covers the bounds. Center preserves scaling. Restore Original Size centers one source at its native dimensions. For a linked base, pause the link before positioning the photograph independently.
3. In Properties, enable **Preview Outside** to see the rest of the photograph dimmed. Use the transform controls or arrow keys. Enter commits the session as one operation. Escape cancels. **Layer → Clipping preview** offers a grayscale base, a cyan overlay and a before/after split. Export always uses the saved layer relationships.
4. Drag the base row to move the stack in Layers. Alt/Option copies. Ctrl/Command requests clipping to the sibling underneath. Shift detaches a member or moves the base alone. To copy all members from any row choose **Duplicate Clipping Stack**. Releasing a middle member makes it the new base of the members above it.
5. Choose **Convert Stack to Group** and open **Layer → Group Mask**. Add a white raster mask, then a vector mask. For selection-based masks and existing paths use the Layer Mask or Vector Mask commands. Shift-click a thumbnail to toggle it, Alt-click for a solo view, or Ctrl-click to load coverage. Drag the mask thumbnail to transfer it. Hold Alt to copy it. Unlink before moving a mask independently.
6. Choose **Render Group to Hidden Raster Copy** for a standalone, isolated output. Turn off the original group before showing the result. A Pass Through group interacting with lower layers can look different in isolation.

## Cut out an object with a vector mask

1. Pick one visible, unlocked image. Press P. Click for corners and drag to set curve handles. Shift constrains the angle. Alt/Option separates the handles. Shift+P cycles the pen tools. The Curvature Pen estimates tangents and a double click changes a corner. Backspace removes the last point during drawing. Enter ends the open contour. Resume at its last anchor or click the first anchor to close a contour with at least three points.
2. In Paths, name and save your Work Path. Starting another path preserves the previous nonempty work in Saved Paths. Add Vector Mask uses a copy. If a contour is open, choose Close Path or Cancel. Select the diamond thumbnail to edit the mask, or the grayscale thumbnail to paint its raster partner.
3. Use A for contours or Shift+A for anchors, then click, Shift-click or drag a selection rectangle. Drag a segment to bend it. Use the subpath list for overlapping components. Change the fill rule for winding contours or explicitly choose Combine, Subtract, Intersect or Exclude in list order. Merge Components replaces supported contours with editable line segments. Keep a copy of curves you want to retain.
4. Transform Path opens numeric controls. Drag the outline to move, the center for the origin, a square for scale or the outer circle for rotation. Alt on a side skews. Apply with Enter or cancel with Escape. Arrow keys move 1 px, Shift moves 10. Browser shortcuts can take precedence over Ctrl/Command+T.
5. Under Properties, adjust Density and Feather in document pixels. Shift-click the thumbnail to toggle the mask, Ctrl/Command-click for its effective selection or Ctrl/Command+Enter for the path. Drag to move to a layer, Alt/Option-drag to copy. Replace requires confirmation.
6. Make Work Path thresholds the selection and reports sampled contour error. Keep the selection for soft alpha. Rasterize can preserve the vector by disabling it. Choose Multiply, Replace or output to a selection when a pixel mask exists. Undo restores the previous masks. Save a .bcanvas before exporting a flattened PNG.

## Edit a layer mask

Select the grayscale thumbnail, then Properties. Lower Density to restore hidden areas. Feather uses document pixels and leaves the original bytes intact. Enter commits a numeric entry and Escape cancels the preview. Use Mask Preset to save these two settings in this browser. Restore Default Presets applies Hard Edge and keeps your saved entries.

- Right-click the thumbnail and choose Transform Mask Only, or use the frame button on the canvas. Drag the outline to move, squares to resize, center to change origin or the round outer handle to rotate. Hold Shift for 15° increments, Alt on a side to skew or Ctrl/Command when moving to bypass snapping. Arrow keys move one pixel, Shift moves ten. Apply or cancel in the top bar. The browser may reserve Ctrl/Command+T.
- Gradient Mask uses the current selection. Draw a line or drag its points. Shift snaps angles. Refine Mask Edges combines edge edits, inversion and appearance in one transaction. Choose an isolated background or split the preview and drag the divider. Hold for Original temporarily shows the starting mask.
- Move the thumbnail to another layer, or hold Alt/Option to duplicate. Confirm before replacing a mask. Copy Mask and Paste Mask also support fitting and centering. Copy Mask Properties transfers density and feather. Load Original excludes feather and density. Load Effective includes them.
- Reset Transform returns to the initial matrix. Reset Properties also re-enables and links the mask, removes inversion, and resets appearance. Neither clears the pixels. Apply Layer Mask bakes coverage into eligible raster alpha. Save an editable .bcanvas before applying.

## Editing a layer mask in 4.1

1. Select one visible, editable image. Click **Add Layer Mask** below Layers. With a selection, this reveals the selected portion. Otherwise the whole layer stays visible. Hold Alt to reverse either result.
2. Click the mask thumbnail. Check the target in the status bar. Press D for black and white, then B to paint. Black hides and white restores. X swaps colors. Enter 128 in Layer Mask Properties for roughly half coverage. A selection limits the stroke.
3. Shift-click the mask to disable it temporarily. Alt or Option-click to isolate it. Ctrl or Command-click to load a selection. Right-click for refinement or a colored overlay. Views stay out of the exported image.
4. Unlink the mask, select it, then drag with V or use the arrow keys. Relinking keeps the position. Click the image thumbnail to return to your original colors.
5. Under Layer → Layer Mask, loading transparency makes a selection. Transferring transparency moves recoverable alpha to an editable mask and keeps a hidden original. View one copy at a time. Fully lost color cannot be reconstructed.
6. **Apply Layer Mask** changes layer alpha. **Delete Mask** leaves the pixels intact. The Delete key fills the mask with black. Use Ctrl+Z to undo. Save a separate .bcanvas before applying if you need to edit the mask later.

## Sampling and duplicate output in 4.0

Press I and click for foreground, Alt-click for background and X to swap. Press B to paint. The O and K option bars have scroll arrows on narrow screens. Duplicating a layer for a patch or local filter hides the original to preserve partial transparency. Compare with one copy visible at a time.

## Local filter brushes

Press K and cycle Blur, Sharpen and Smudge with Shift+K. Open Window → Filter Brush Settings for 14 presets, brush tips, pressure, output and comparison controls. Use brackets for size, Shift with brackets for hardness and Shift-click for a straight segment. Hold Alt for one opposite blur or sharpen stroke. Esc cancels a stroke or closes comparison.

- Invert a subject selection and brush Gaussian Blur over the background. Auto sigma is about one third of the radius. Surface and Edge Preserving reduce mixing across strong boundaries. Start with a low threshold.
- For eyes and architecture try Unsharp Mask at 1.5 px and 30% strength. Inspect at 100% with Noise Protection and Halo Reduction. Detail and edge maps are previews.
- Drag Smudge from one color toward the other. Low pickup carries the first color farther. Enable Finger Painting or hold Alt to load the foreground color. Adjust wetness, mixing and fade. To spread onto transparency choose Affect Transparency and unlock alpha.
- Local Filter Mask affects the composite below a blur or sharpen layer. Select it and use Load Filter Settings, edit the values, then Apply Filter Settings before painting again. Different settings create a new mask when you paint. Layer Mask edits an existing mask. Smudge can hide the original and paint a duplicate. Switch to Current Layer to keep working on that copy. Save editable layers in .bcanvas and export PNG for sharing. See [validation](PHASE_039_REPORT.md).

Use a current desktop browser at 1280 × 720 or larger. Keep the original files. Alpha works locally and stores recovery copies in this browser profile.

1. Choose **File → New Document**. Choose a preset, size and background. A4 starts at 300 PPI. Other presets start at 72 PPI.
2. Choose **File → Open** or drop an image onto the center to open another document tab. If a file has multiple supported pages, check which one you import.
3. Use **File → Place Image** or Shift-drop to add layers to the active document.
4. Select an unlocked image and press **V**. Drag to move or use arrows to nudge. **Edit → Free Transform** offers handles and numeric controls. Enter applies and Esc cancels.
5. Drag a layer row to change the stacking order. Click its eye to hide it. Ctrl+J duplicates, Ctrl+G groups and Ctrl+Shift+G ungroups. Check opacity and blend mode before export.
6. Press **C** and adjust the edges. Set the aspect ratio as needed. Enter applies and Esc cancels. Check the crop and use Reveal All to show content outside the document where retained.
7. **Ctrl+Z** undoes and **Ctrl+Shift+Z** redoes. On macOS use ⌘ for Ctrl. Browser shortcuts may take precedence. Use the menus if needed. History and snapshots belong to the open session.
8. **Ctrl+S** saves a layered .bcanvas project. Use Save As for another copy. If prompted to download, check the file on disk before confirming File saved. Reopen the project before discarding an original.
9. Choose **File → Export → Export As**. Compare the preview, dimensions and file size. Use PNG for transparency or choose JPEG quality and a matte. Image export leaves the project save state unchanged.
10. Set auto save in **Preferences**. Recovery Center opens local copies separately after an interruption. Edits since the last backup may be missing. Use Save As immediately. Clearing site data can remove all local backups.
11. Choose a workspace at the top. Use Window to restore panels or manage layouts. Export a .bworkspace for another browser profile. It contains layout settings only, with optional shortcuts.
12. Use the language selector at the top for English or Korean. Names you entered stay unchanged. **Help** includes the shortcut editor, format guide, diagnostics, licenses and limitations.

When the editor reports a storage failure, save a file immediately. For memory limits, close unused documents after saving them or use smaller images. Keep a .bcanvas master when exchanging PSD files.

## Linked and clipped layers

Select two layers and choose Layer → Link Layers for shared motion. Select a texture above a silhouette and press Ctrl+Alt+G to clip it. Use Layer → Clipping preview to inspect the coverage and Escape to exit. Save a .bcanvas master to retain both relationships.

## PHASE 013

Open Layer → Blending Options. Choose a mode, split either slider with Alt-drag, inspect Combined Coverage and apply. Save advanced settings in .bcanvas. Shift + plus or minus cycles modes.

## PHASE 014

Open Layer → Layer Style or use ƒx in the Layers panel. Click a preset or add an overlay, then compare with Preview. OK records one edit. Layer Style Tools copies, pastes and scales effects. A .bstyle file includes custom tiles.

## PHASE 015

Use Layer Style to add strokes, lighting and shadows. Drag a shadow on the canvas with Shift for 15° increments. Choose a contour, add texture or set Fill to zero to keep the outline alone.

## PHASE 016

Use Layer → Smart Objects to convert a layer or adjacent siblings. Double-click its thumbnail, edit in the new tab, and press Ctrl+S. Save the parent project separately. Ctrl+J shares a source. New Smart Object via Copy starts an independent document. File → Place Embedded or Place Linked opens a placement preview. Use Window → Assets to inspect, export or repair sources.

## PHASE 017

Edit → Copy preserves the selected layer structure in Window → Clipboard History. Use Select → Pixel Selection to define a feathered rectangle, ellipse or polygon. Paste Into and Paste Outside create an isolated group with a fixed mask. Edit → Duplicate Array previews a layout, and Apply records one operation. Step and Repeat counts additional copies.

## PHASE 018

Open View → Ruler Settings to set PPI, units and origin. Drag guides from either ruler. Use View → Guides or Grids for layout and grid presets. Choose Measure Tool, drag a distance or click vertices. Window → Info shows the sampled composite. Save in .bcanvas. View → Measurements → Export PNG with Dimensions includes only explicit dimensions over the image.

## PHASE 019

Open Window → Align. With Move active, click an already selected object on the canvas to pin it, or choose a key in Align or Properties. Use a blank gap for equal spacing, or enter a length such as 24px or 5mm. Object opens precision movement, arc, path, group layout, matching, pixel alignment and snap settings. Alt hover measures and Ctrl during a drag bypasses snapping by default. Shift constrains the angle. Escape cancels the preview.

## PHASE 020

Use Help to clear derived caches. Save embedded edits back to the parent and save the parent project to disk. On recovery open the parent before a nested edit. A startup error offers a retry, workspace reset and recovery bypass. Bypassing leaves backups in storage.

## PHASE 021

Press M to draw, Shift+M to cycle shapes, Q for a mask preview. Ctrl-click a layer thumbnail to load alpha. Use Select → Save Selection and Window → Selections to reuse a mask. Edit → Adjust Selected Pixels applies supported adjustments to the selected area.

## PHASE 022

Press L to resume the lasso or Shift+L to cycle tools. Drag for freehand, click corners for a polygon, or combine clicks and drags in Hybrid Lasso. Close with Enter or the starting point. Enable Edit Before Apply to move or insert points, preview the result with Q, or save an editable path. Select → Selection Paths opens saved geometry. Save Selection keeps the alpha mask.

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

Open **Select → Select and Mask** or press Ctrl+Alt+R (Cmd+Option+R). Use Ctrl+Alt+Shift+R for rulers. Start with a selection or paint with Quick Selection or Brush. Use Refine Edge Brush along an edge, check the result on black, white or a split view, and tune Smooth, Feather, Contrast and Shift Edge. Use Protect Foreground and Protect Background to constrain later passes. Apply returns a selection, adds a layer mask, creates a raster layer or document with or without a mask, or downloads a transparent PNG. Click an active layer’s mask thumbnail to edit it or Shift-click to toggle it. Existing masks can be replaced or multiplied. Use a new layer, document or PNG for color correction. Cancel discards the local history.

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

For spots on skin, choose Skin Retouch and cover the whole blemish with a slightly larger brush. For scans, try Dust Removal for small isolated dots and Scratch Repair for narrow marks. Paint along a scratch or Shift-click a straight segment. If no source fits, shorten the stroke, reduce the diameter or select a manual source. Preview lets you choose another candidate or retry before applying. Save a layered .bcanvas master.

## PHASE 037 · Patch and Content-Aware Fill

Press J and then Shift+J twice or right-click the healing group and choose Patch Tool. In Source mode, select the defect and drag inside it to clean texture. In Destination mode, select good texture and drag to its new location. Reuse a selection or draw a freehand, polygon, rectangle or ellipse. Start outside with Shift to add, Alt to subtract or both to intersect. Double-click to close a polygon. Backspace removes its last point. Inside, Shift constrains a drag. Arrow keys nudge by 1 px or 10 with Shift. Use Ctrl+T or Window → Patch Settings for independent scales, rotation, flips and interpolation. Enter accepts the preview. Esc cancels.

Select an unwanted object and choose Edit → Content-Aware Fill. Orange includes the expansion margin. Green indicates possible samples. Use the sampling brush, eraser and lassos to include clean pixels and exclude distractions. Custom starts empty. Red protection can block writes, reads or both. Enable Fill Transparent Areas to create pixels in holes. Compare with a draggable split, inspect confidence and source reuse, then generate up to three distinct candidates. Select weak areas and recalculate them. Review the final pass when output quality differs from preview quality and apply again to commit. Inspect any red unresolved pixels first.

New Layer preserves your original. New Layer with Mask stores coverage on an editable mask. For continued work above the original choose Current and Below or All Layers. To heal blank pixels on a retouch layer explicitly turn off Protect Transparency for that stroke. Undo and redo operate locally during fill. After applying, each repair is one document edit. Save a layered .bcanvas master. Transient candidates and source masks are discarded.

## Local exposure and saturation

1. Open a photo. Press O for the last retouch tool, initially Dodge. Shift+O cycles through Dodge, Burn and Sponge. Right-click the tool or use **Window → Retouch Settings** to select a tool and a preset.
2. Choose **Adjustment Mask** before painting to keep the underlying layers editable. The first stroke creates a layer. Painting with different settings starts another mask. Direct Adjustment writes to the active pixel layer.
3. Start with Soft Dodge on midtones, Shadow Recovery for a backlit subject or Eye Highlight for small reflections. Use Soft Burn or Portrait Contour for shadows. Hold Alt or Option at the start of a stroke to reverse direction. Enable Protect Tones and reduce Exposure when channel detail is at risk. Neutral Gray Layer shapes contrast around a 50% gray Soft Light source.
4. Select the sky and paint with Sponge, Saturate and Vibrance. To neutralize a background, select it and set Desaturate, Adjustment Strength, Flow, Opacity and coverage to 100%. With Protect Skin Tones on, choose Sample Color and click on the image. Repeat for more colors. Click a swatch to remove it.
5. Select an adjustment and choose **Load Layer Settings**. Change exposure or strength, then choose **Apply Settings to Layer**. Use Erase Mask for local changes and Reset Adjustment Mask to clear the entire effect. Layer visibility and opacity also apply.
6. Choose a reference in Before and After. Drag either divider, hold for Original or use Side by Side for synchronized viewing. Side by Side pauses painting. Clipping Warning shows bright loss in red and dark loss in blue. Threshold 0 flags exact endpoints. Enable RGB or new clipping as needed. Estimated histograms use reduced samples.
7. Use brackets for size, Shift with brackets for hardness, digits 1–0 for 10–100% intensity, Shift-click for a line, Space to pan, Caps Lock for precision, Escape to cancel, Ctrl+Z to undo and Ctrl+Shift+Z to redo. Keep an editable .bcanvas master and export the composite as PNG or JPEG.
