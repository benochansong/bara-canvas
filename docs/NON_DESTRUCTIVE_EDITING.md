# Non-destructive editing

Choose Layer → Effects, then edit the amount under Properties. A live drag changes the session preview. Pointer release, keyboard commit or blur records the result once. Escape cancels the current value. Copy and paste uses an internal property selection. New effect IDs are allocated on duplication and paste. Layer names, IDs and bitmap references are excluded.

## Compositing order

Read immutable RGB/8 source → run enabled point effects in order → sample the transform → multiply effective alpha by Fill and Opacity → blend into the parent. Styles and masks have no contribution in this version. A group first combines children, then applies its effects, Fill, Opacity and blend once to the combined result. The default Normal group is isolated. Pass Through draws directly into the parent so children interact with its backdrop. Only a normal group at full Fill and Opacity without group effects supports this mode. A nested isolated ancestor still sets the backdrop boundary.

Group moves and transforms use the existing world-space convention. Pre-multiply a single operation into each distinct bitmap descendant's matrix. The group record stays at identity. Separate editable local group matrices and transformation of constant canvas backgrounds are outside this model.

## Rasterization

Rasterize to new layer inserts a visible sibling above the unchanged original. Hide one copy for comparison. Rasterize Layer can replace a single layer or isolated group, including its subtree. Both offer visual or document bounds. Visual bounds enclose transformed geometry including off-canvas pixels. Document bounds may crop them. Fill is baked once. Layer opacity and blend stay on the raster, so a background-dependent blend still needs its backdrop. Rasterize Effects processes the bitmap at source size and keeps the transform. Transform-only requires an effect-free source. Invalid bounds, memory limits, unsupported pass-through combinations and protected branches reject the operation. Undo retains the old sources. Comps that referenced removed children or a different layer type require review.
