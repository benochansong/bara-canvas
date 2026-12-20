# Layer management

The document owns one ordered [tree](LAYER_TREE.md). Layers have UUIDs, names, source rectangle, transform, blend, opacity, lock flags, labels, parent references, metadata, timestamps and content / thumbnail revision fields. Image and materialized raster layers reference immutable ImageBitmap resources. A blank raster uses a null reference. Backgrounds use a nullable fill. A group holds no pixels. Unsupported kinds fail schema validation. To extend the type union, add a payload validator, capability checks, rendering and required feature before exposing creation commands.

The panel in workspace/panels/layers renders a window of rows with overscan and keeps its scroll anchor in the ordered model. Search includes ancestor paths. Filtering disables drag. Ctrl or Cmd toggles IDs, Shift ranges from the anchor and both add a range. Alt-click the eye for a temporary isolated view. This overrides presentation only. Save, export, recovery and merging read the committed model. A document has an active layer even with empty selection.

The renderer schedules isolated previews at low priority, tracks group dependencies, caches surfaces by session and discards evicted buffers. Render bounds include off-canvas storage only inside the document clip. Import preserves the full bitmap and centers it. Shift-drop places files, ordinary drop opens documents. Changing selection, labels, names or locks has no paint damage.

A tab owns one reference per unique bitmap across current layers and reachable [commands](LAYER_COMMANDS.md). Duplicating layers shares the reference. Changing pixels requires a new ID and a reversible replacement. Duplicating documents and asynchronous serialization retain separate references. Branch changes and closing a tab release obsolete references.

## Phase 011 · Advanced layers

See [advanced model](ADVANCED_LAYER_ENGINE.md), [capabilities](LAYER_CAPABILITIES.md), [isolation](LAYER_ISOLATION.md) and [comps](LAYER_COMPS.md). The conservative visual envelope unions transformed group members. Transparent margins remain part of the geometric bounds. Use export trim for actual alpha bounds.

## Relationships

Select at least two members to [link movement](LAYER_LINKING.md). The chain icon pauses a group. A [clipping arrow](CLIPPING_MASK.md) locates the base. A count on the base describes the run above it. Select the whole chain before a move that should preserve every reference. Properties shows the group and base. The relationship diagnostics section reports live counts and timing samples.
