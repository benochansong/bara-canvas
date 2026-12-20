# BARA Transform Engine

src/engines/transform separates matrix and projection math, selection and alignment, pixel sampling, session state and pointer gestures. The MoveOverlay and Transform controls consume these APIs. A session has a UUID, source tab, original selection, current draft, quad, mode and pivot. Pointer capture retains the initial state per drag. Each animation frame derives a fresh candidate from the drag start. A stale tab or changed viewport cancels the gesture. Invalid candidates retain the last valid result.

The stage, thumbnails and Navigator see the draft through the display document. Save, export and other conflicting menu actions offer apply, cancel or return. Autosave reads committed data only. Applying creates one Command with before and after layer references. Repeated arrow events in one direction within 360 ms can merge subject to the existing saved-state barrier. Undo restores original resource IDs and transforms. Old and new bounds invalidate the render cache. The independent DOM overlay cannot enter output.

See [matrix](TRANSFORM_MATRIX.md), [perspective](PERSPECTIVE_TRANSFORM.md), [selection](MOVE_TOOL.md), [snapping](SNAPPING_SYSTEM.md) and [arrangement](ALIGNMENT_SYSTEM.md). Edit → Transform Diagnostics shows the last synchronous hit, geometry preview, snap and commit durations and sampled buffer counts. Browser frame scheduling and GPU memory are separate.

## Motion groups

[Linked targets](LAYER_LINKING.md) expand before root reduction, snapping and lock checks. A shared transform pre-multiplies the stored world matrix of each leaf. Auto-select samples source alpha at the inverse-mapped point, tests base coverage, then accounts for group opacity and visibility. An isolated mask used solely as a coverage input is excluded from picks.
