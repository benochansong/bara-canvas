# Non-destructive crop

C starts at the document border. Drag the interior to move or draw from outside. Ctrl-drag inside starts another rectangle. Scale via four corners and four edges. Alt fixes the center and Shift inverts the ratio constraint for a drag. The circle rotates. X exchanges dimensions. Use the settings icon for numeric frame coordinates, fixed output, reference orientation, shield and guide settings. A ratio constrains the shape. Fixed output separately specifies the resulting dimensions, PPI and render interpolation. The latter uses the transform renderer and keeps source pixels.

The shield defaults to 60%. O cycles thirds, grid, diagonal, triangle, golden ratio, golden spiral, center and off. Shift+O changes orientation. Paths are transformed from the unit square. The overlay lives outside the compositor. Press Enter, click the check or double-click inside to apply. Escape restores the initial view. Drawing and dragging do not create commands. Switching tools or invoking a conflicting file action prompts for a choice. Only committed data enters auto save.

Straighten takes a line of at least eight screen pixels. Its signed angle relative to horizontal or vertical determines the orientation of the sampling frame. The inverse correction appears in the result preview. Choose full extent, valid area, original ratio or original canvas. See [perspective](PERSPECTIVE_CROP.md).

The final command updates document bounds and leaf matrices together. A no-op is discarded. Delete cropped pixels is disabled. Use Reveal All to expose retained external content. A separate [canvas guide](CANVAS_SIZE_ENGINE.md) explains extension colors and trim.
