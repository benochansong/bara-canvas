# BARA CANVAS Native Project Format

Extension `.bcanvas`, format version `1.0.0`. Application releases are versioned independently. The authoritative schemas live in src/engines/file/project/validation.ts. The reader validates the internal identifier regardless of extension.

## ZIP profile

Single-disk ZIP32, contiguous local records in central-directory order, UTF-8 ASCII paths, stored or raw DEFLATE entries, no comments, extra fields, descriptors, encryption or ZIP64. No directories are emitted. Unknown or duplicate paths are rejected. The importer never extracts files to disk. JSON entries use UTF-8. The writer compresses JSON and stores existing PNG data without another compression pass.

| Path                     | Contents                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| manifest.json            | format = org.bara-canvas.project, formatVersion, applicationName, applicationVersion, projectId, projectName, createdAt, modifiedAt, requiredFeatures, optionalFeatures, assetCount, documentEntry and previewEntry                         |
| document.json            | Document and project UUIDs, name, integer pixel width and height, resolution and resolutionUnit (ppi), RGB 8, background and color, active layer ID, times in Unix milliseconds, revision, savedRevision, formatVersion and string metadata |
| layers.json              | Ordered bottom-to-top array with zero-based order, layer UUID and name, type, visible, opacity in [0,1], locked, blendMode, x/y, dimensions, affine transform, metadata, resourceId and background color where applicable                   |
| workspace.json           | Zoom scalar, center-relative CSS pixel pan and autoFit flag                                                                                                                                                                                 |
| preview.png              | Visible composite fitted into 512 × 512, preserving aspect ratio without enlargement                                                                                                                                                        |
| assets/raster/{uuid}.png | One lossless 8-bit RGB or RGBA PNG per referenced image resource                                                                                                                                                                            |
| checksums.json           | Map from every other exact path to the lowercase SHA-256 hex digest of its uncompressed bytes                                                                                                                                               |

The working color model is the browser-decoded raster. Source EXIF, original compressed bytes, invisible RGB under zero alpha and external color profiles are outside the format. Legacy projects begin with a background and optional images. Multiple layers may reference the same asset. Runtime handles, dirty flags, history, local paths and browser credentials are excluded.

## Reader and integrity

Before decoding, enforce a 320 MiB archive and aggregate expanded limit, 70 entries, 200:1 expansion per entry, 16 MiB for document.json, 8 MiB for layers.json and 2 MiB per other JSON and preview, up to 64 assets, 1024 layers, 384 MiB decoded raster payload and the device pixel limit. Walk the central directory and cross-check local headers, offsets, flags and sizes before inflating. Bound actual streamed output as well as declared sizes. Check CRC-32, JSON schema, unique layer IDs, order, active ID, finite affine transforms, recognized blend modes, referenced resources, PNG header dimensions and SHA-256. Decode previews and each bitmap before publishing a tab. A failure releases partial resources. Metadata is inert text. No embedded code, external references or automatic URL requests are supported.

Checksums detect damage. They do not establish authorship, provenance or trust. An author can recompute them. This format is unencrypted. Limits constrain resource use but cannot guarantee that the browser has enough free memory.

## Compatibility

Baseline required features are raster, rgb8 and normal. Non-normal modes add blendModes. Non-identity matrices add affine. These flags let older readers reject unfamiliar rendering semantics. The 1.0.0 reader rejects unknown required features, unrecognized payloads and other versions. migration.ts defines the copy-based migration contract. No historical conversion is claimed. A future converter must work on a separate copy, validate both versions, preserve unsupported content or refuse the conversion, and leave the source untouched until an explicit save.

## Layer tree extension

0.4 writers declare layerTree as required so earlier readers reject the extended payload safely. Each entry adds parentId, label, positionLock, pixelLock, alphaLock, createdAt, modifiedAt, contentRevision and thumbnailRevision. Older entries default to root, none, false and zero respectively. The document background describes creation settings. Its original layer can now move or be removed. New group nodes are untransformed document-sized isolation boundaries. A null raster reference represents a transparent blank. See [order and validation](LAYER_TREE.md).

## 007 · Move and transform

The 1.0.0 envelope adds required capability transformV1 when a layer carries transformVersion 1, transformRevision, projection [g,h], document-space pivot or interpolation. Earlier readers reject this capability. Legacy affine position and coefficients remain readable. Width and height are original asset dimensions. See [matrix](TRANSFORM_MATRIX.md).

## 008 · Image processing and crop

Version 1.0.0 retains the original source dimensions. canvasGeometry is required for transformed solid backgrounds whose extents can differ from document bounds. Their projected outlines are filled in document coordinates. The visible origin is always (0,0). Each leaf already includes the change of origin. Metadata geometryVersion, lastMapping, lastCrop and displayUnit annotate edits only. Never reapply these values. Missing resolution and unit default to 72 and ppi. Pending crop and resampling jobs stay outside project data.

## 009 · File import, export and interoperability

Format 1.0.0 remains unchanged. Image and PSD imports produce normalized RGB8 images and optional string metadata. Cropped bounds and source geometry remain editable in native documents. See [metadata](IMAGE_METADATA.md) and [color](COLOR_PROFILES.md). Exported raster and PSD copies cannot substitute for native saves.

## Advanced layers in 1.1.0-alpha

The container remains 1.0.0. Legacy layers receive schemaVersion 1, Fill 1, false transformLock and effectLock, empty effects and isolated group behavior. Neutral projects omit new layer keys. Non-default data and saved comps require advancedLayerV1. Older readers can reject that requirement before loading. Unknown effects, versions and malformed records fail validation. Keep the source and reopen in a compatible build.

layers.json stores fillOpacity, locks, optional composition and ordered effects. document.json stores optional comps and activeComp. Comps use layer UUID keys and carry no bitmap payload. Missing historical IDs remain admissible. Strict schema, duplicate ID, matrix, feature and resource checks run before tab creation. Isolation, effect bypass, numeric drafts, caches, property clipboard and previous-comp view stay session-only.

## layerRelationsV1

App 1.2.0-alpha retains .bcanvas and .bworkspace 1.0.0. The manifest requires layerRelationsV1 for links in document.json, clip records in layers.json or new relation capture keys in comps. The reader validates UUIDs, membership, references, sibling contiguity and supported versions. The flag lets older readers reject unsupported records before editing. Legacy files open without relationships. Recovery uses the same codec. Cache tiles, temporary bypass and preview flags are excluded. See [link fields](LAYER_LINKING.md) and [clip rules](CLIPPING_MASK.md).

## Phase 013

The 1.0.0 envelope requires advancedBlendV1 if layers or appearance comps use a new mode or a blending record. Old records default to neutral output and full ranges. Validate the [versioned ranges](BLEND_IF.md) before opening. No layout migration.

## Phase 014

layerStyleV1 covers layer and comp styles and document globalLight. The archive version stays at 1.0.0. Embedded pattern data is validated before rendering.

## 020 · Recovery is local

The 1.0.0 file contract remains in place. Optional fields absent from older files use their existing defaults. Unknown required structures and invalid references fail during validation before publication. Recovery metadata belongs to IndexedDB. A child saved into a parent can still need its recovery snapshot until a parent save succeeds.

[검증 시나리오, 측정값과 제한](PHASE_020_REPORT.md)

## 021 · selectionV1

The optional marquee field references checksummed alpha tiles by UUID for active, previous and named selections. Multiple slots can reference a single asset. Loading rebuilds derived statistics and validates dimensions, ordered tile indices, content length and aggregate memory. Recovery uses the same codec. See [binary layout](SELECTION_MASK.md).

[검증 시나리오, 측정값과 제한](PHASE_021_REPORT.md)

## 022 · lassoV1

An optional marquee.paths array holds saved path version 1 records. Each closed path has ordered points with an incoming edge kind, fill rule, feather, anti-alias setting, identity and bounds. The loader skips malformed individual records after archive integrity validation. Previous files without paths still load. See [path records and limits](SELECTION_PATH.md).

[검증 시나리오, 측정값과 제한](PHASE_022_REPORT.md)

## PHASE 023

Saved magnetic paths require magneticV1. The optional magnetic field stores version 1, ordered anchor indices, mode, confidence, lock flags, smoothing and tracking options. An anchor references its incoming segment. The first represents the closing segment. Edge tiles and search arrays stay transient.

## PHASE 024

The optional recipe on an active or saved selection requires colorSelectionV1. It includes version 1, kind wand, up to eight RGBA samples and validated settings. Mask bytes remain authoritative. User presets stay in local storage.

## PHASE 025

Quick selections declare colorSelectionV1 and quickSelectionV1. The version 1 quick recipe contains settings and at most 512 signed brush strokes with at most 60,000 total points. Masks remain authoritative. Edge maps, worker caches and previews are never written.

## PHASE 026

A range selection requires colorSelectionV1 and colorRangeV1. Its version 1 recipe includes dimensions, settings and up to 64 named RGBA samples in source coordinates. Saved masks are authoritative. Only re-opening the range editor requests new classification. User presets use a separate validated local JSON format.

## PHASE 027

selectionModificationV1 declares marquee.modification version 1. It stores the last applied plan and up to 64 custom presets with names, settings and favorites. Active and saved masks still use selectionV1 and derive bounds during decoding. Distance fields, preview, trimap, intermediate rasters and transient protection points stay outside the archive.

## PHASE 028

Optional layerMaskV1 extends the existing pasteMaskV1 record to individual layers and adds enabled and linked flags. A linked transform maps mask coordinates to layer coordinates. A missing enabled flag means active, and a missing linked flag means document coordinates. Selection and saved selection records can carry alphaSource to identify an existing source alpha. New files declare the additional required feature when using these fields. Older files keep the existing mask behavior. Temporary trimaps, color patches, previews and local undo frames stay out of the archive.

## PHASE 029

Final coverage uses the existing selection and linked layer mask records. Recovered color is materialized on a new image resource when requested. Session estimates, hints and analysis caches are ephemeral. One optional custom preset uses a versioned local storage key. No new archive feature is needed.

## PHASE 030

The optional previousAlphaSource field in marquee is written with the selectionOriginV1 requirement when reselect would recover a final alpha. Older documents omit it. Document duplication remaps current, previous and named layer references to the new layer IDs. Raster mask dimensions must agree with their pixel resource. The mask stays in its original coordinate frame when a layer is transformed.

## PHASE 031

Brush strokes are materialized as lossless image resources or alpha masks in the current schema. Settings, custom preset and ink live in local browser preferences. The stroke queue, cursor, preview and cache stay out of the project. Saving during a stroke uses the last committed document.

## PHASE 032

The 3.2 editing tools use the existing lossless raster and layer mask entries. Newly created masks and the first removal form one command. Restore Mask reveals original pixels retained behind a mask. Deleted layer pixels require history or a saved original. Tool profiles, saved presets and Pixel Grid preferences live in browser storage.

## PHASE 033

Document storage retains rendered pixels and masks. Pressure profiles and input diagnostics are outside .bcanvas. JSON export version 1 carries one named pressure profile with pressure mapping and tool-specific dynamics. Input events and pointer IDs are excluded.

## PHASE 034

Brushes are kept in the browser library, outside document data. Applied paint stays in document tiles even when a preset is deleted. Standalone and pack exchange use [BARA Brush v1](BBRUSH_FORMAT.md) and [BARA Brush Pack v1](BBRUSHPACK_FORMAT.md).

## PHASE 035

Cloned pixels, mask tiles, layer placement and visibility use existing .bcanvas fields. Source session references, transient snapshots, thumbnails and overlay controls are excluded. Opening a saved target requires no external source file. No project schema bump.

## PHASE 036

Healing commits RGB and alpha to ordinary raster tiles. Layer names, transforms and masks keep the existing project schema. Pending repairs, previews, sampled patches, confidence maps, worker messages and source slots are excluded from project and image output.
