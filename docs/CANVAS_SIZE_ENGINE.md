# Canvas boundaries

Image → Canvas Size changes bounds without changing source resolution. Relative inputs add signed deltas in the selected unit. Positive final integer sides are required. For each axis the displacement is the size difference times 0, ½ or 1 according to the anchor. Truncation toward zero assigns an odd extra pixel to the far edge and gives the opposite offset on reversal. The default anchor is center. Identity groups follow the document dimensions. Each leaf and its pivot move once.

A transparent extension adds no fill. Other colors create up to four solid rectangles beneath the layer stack, restricted to new strips. Existing transparency inside the old bounds is untouched. Previously clipped images can become visible over these strips. Shrinking only clips the composite.

Trim scans composited 128-row bands with selectable alpha threshold or maximum per-channel RGBA difference to the top-left, bottom-right or chosen color. Toggle individual sides and padding. Empty results are rejected. Reveal All unions current bounds with the transformed extents of nonempty resources and solid layers, optionally including hidden content. A partly transparent layer contributes its full source rectangle. Pixels removed by a previous destructive edit cannot be reconstructed.

Image Rotation acts on the whole document. A rotation about its center maps to the center of the new frame. Expand uses the ceiling of the rotated bounding dimensions. Keep clips to the original frame. Valid Area fits an inscribed rectangle and rounds inward. A selected fill adds a backing layer.
