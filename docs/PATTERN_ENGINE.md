# Pattern library

Sixteen procedural 64² tiles ship locally. For personal patterns, select a PNG, JPEG or WebP up to 16 MiB or sample the current layer. The longer side is limited to 256 px. Validate decoded dimensions and exact base64 RGBA byte count. Pattern records in projects and presets are self-contained. Deleting a library item does not break an applied style. A separate arbitrary pixel selection source is unavailable.

Linked coordinates follow the transformed layer bounding box. Unlinked coordinates follow the page. Inverse rotation and scale precede positive modulo. Interpolate four wrapped neighbors using premultiplied coverage, then return straight color. Snap resets signed offsets.
