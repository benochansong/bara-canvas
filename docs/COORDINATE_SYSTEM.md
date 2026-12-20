# Coordinates and view navigation

Document coordinates measure source pixels from the document's top left. Viewport coordinates measure CSS pixels from the editor's canvas origin. Client coordinates include the element's position and CSS scaling. screenToViewport subtracts the bounding rectangle origin and multiplies by the logical area divided by the displayed size. Canvas backing coordinates are viewport coordinates multiplied by DPR once. They are also the device-pixel coordinates used by the rasterizer.

At 100%, one document pixel occupies one CSS pixel. A 2× display uses two backing pixels along each axis. ResizeObserver and the resolution media query refresh the backing store and automatic fit. Actual size and fit center the document. Center Document keeps the current scale. Reset View restores centered automatic fit.

For document size D, viewport size V, zoom z and pan P, the top left is (V − zD)/2 + P. Project a point by multiplying it by z and adding that origin. Subtract the origin and divide by z to invert. For zoom factor k around viewport point A, new pan equals kP + (A − V/2)(1 − k). Pan is limited to keep a strip of up to 24 CSS pixels reachable. Bounds take priority at a navigation limit.

The model keeps floating point precision. The renderer snaps integer device magnification to device pixels. The preview fit uses the actual panel scale, even below the editor's 1% minimum. New interactive zoom is limited to 1–3200%. The 1.0.0 file reader still accepts 6400% workspaces created by older versions. Zoom, pan, display preferences and selection do not add edits.
