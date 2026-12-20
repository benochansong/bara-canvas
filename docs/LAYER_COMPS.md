# Layer Comps

Open Window → Layer Comps. Use + to capture a named design, optionally with a description. Capture visibility, position and transform, appearance (including Fill and group mode), and effects independently. Select a row to apply it. Update replaces the captured state using the original options. The menu restores the state before the last apply in this session. Modified compares captured fields. Version, ID, timestamps, revision, capture options and the state map are serialized. Preview references are derived from the comp and current layers and generated for visible rows.

Each apply is a single history command. Missing or type-changed layer IDs are reported and skipped. Newly added layers remain. Protected changes or incompatible combinations reject the entire edit. No bitmap data is copied. Structural and source changes such as rasterization, resampling or cropping can change how older comps render. Use a snapshot or a separate project to preserve the earlier image data.

File → Export → Layer Comps to Files supports checked designs, scale, quality, transparency, prefix, suffix, sequence and ZIP. PNG, JPEG and available WebP encoders process an independent state for each comp with shared pinned resources. JPEG uses a white matte. Names are sanitized and disambiguated. Browser permissions can limit multiple downloads. Cancellation releases resource pins. The selection, viewport, dirty marker and history cursor are untouched.

Limits are 100 comps, 14 MiB of UTF-8 comp JSON on edit, 256 MiB combined encoded output and the existing document and codec limits.

## Relationship capture

New comps enable link and clipping capture by default. Either can be skipped. Earlier records with absent flags leave relationships untouched. Applying a version resolves surviving IDs against the current sibling order, prunes short groups, reports missing or incompatible states and rejects locked changes. Comps preserve the current stack order. Use a snapshot to restore an entire prior tree.
