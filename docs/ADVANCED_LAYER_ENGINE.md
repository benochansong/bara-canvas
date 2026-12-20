# Advanced Layer Engine

The active model is a canonical postorder array. Every layer has a stable ID, schemaVersion 1, immutable source reference or constant color or children, transform, appearance and six locks. LayerTree derives sibling and ancestor indexes. LayerRegistry in src/core/layer/registry.ts validates image, raster, background and group records and routes rendering and persistence. Reserved types have no editable tool.

## Data flow

1. Create a candidate from a selection of roots, excluding descendants already selected by an ancestor. Resolve [capabilities](LAYER_CAPABILITIES.md) in the active tab.
2. Validate a complete operation before publishing a Command. Unchanged layer objects and bitmap references survive the edit.
3. Build a display document for [isolation](LAYER_ISOLATION.md) and temporary values. Export and project workers consume committed state.
4. Compute damage using old and new visible extents. Propagate to dependent groups. Composite tiles in document coordinates and thumbnails at their own target resolution.
5. Use [layer comps](LAYER_COMPS.md) for alternate designs. Use snapshots to keep a prior tree and sources in the session.

See [pipeline](NON_DESTRUCTIVE_EDITING.md), [effects](LAYER_EFFECT_STACK.md), [resources](LAYER_RESOURCES.md), [relations](LAYER_DEPENDENCIES.md) and [evidence](PHASE_011_REPORT.md).

## Linked and clipped designs

The [relationship model](LAYER_DEPENDENCIES.md) distinguishes movement from rendering. Isolated group output can supply a base or clipped content. A Pass Through endpoint has no independent surface. Change its composition before clipping. [Comps](LAYER_COMPS.md) can restore links and base references by ID.
