# Docking system

The root has one document rectangle. Each side is empty, a tab group or a binary row/column with a ratio. An ordered float array represents in-app z order. Drag a tab to move one panel or its grip to move a group. The four outer edge bands dock. An inner group edge splits, the body combines, and a tab marks insertion. Free space creates or moves a floating group. The preview is a candidate layout. Releasing outside or pressing Escape discards it.

relocate extracts IDs, collapses empty branches and validates the replacement. solve allocates rails on constrained screens and clamps floating frames to the available region. Compact mode temporarily reveals a panel. Drag a separator, use its arrow keys or double-click to reset. The panel menu offers non-drag actions. gesture.ts coalesces pointer moves with animation frames and releases capture and listeners on end, cancellation, blur or resize. Storage sees committed operations only.

Frames use app-local CSS pixels. A future desktop host could map display identifiers and screen-relative bounds into this coordinate space on restore. No second OS window opens.
