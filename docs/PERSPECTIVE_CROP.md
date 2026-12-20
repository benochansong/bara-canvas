# Perspective Crop

Enable Perspective Crop in the crop bar. Drag four corners over a sign or other planar object. The grid follows the quadrilateral. A small live composite and settings preview show the rectified frame. Automatic width and height average opposite-edge lengths. They are estimates. Enter known output dimensions for an accurate physical ratio.

Reuse the [homography](TRANSFORM_MATRIX.md) from the source quad to the target rectangle. The common mapping premultiplies each layer transform, including rotated images and solid backgrounds. All original sources, group isolation and blend modes are retained. The inverse pixel mapper samples the result. No flattening occurs. Edge crossing, zero area, non-intersection, horizon crossings over any source rectangle, nonfinite values and unsupported output sizes are rejected. A severe perspective may be invalid for the full source even when the inner crop is convex.
