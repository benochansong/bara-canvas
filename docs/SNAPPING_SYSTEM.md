# Guides and snapping

At pointer start capture the document edges and center, visible layer and group envelopes, excluding every moving branch and any containing group. snapTargets accepts additional x and y coordinates for future guide and grid providers. The default tolerance is six CSS pixels divided by zoom. Per axis, compare edge, center and far edge offsets. Strictly smaller absolute distance wins, so document targets win exact ties. Pixel rounding is a fallback. Ctrl or Cmd temporarily bypasses snapping. Independently switch the guide overlay and snapping. Color, pixel fallback and tolerance live in Move Settings.

Guides are one CSS pixel. Move readouts indicate delta and closest nonnegative axis distances. Matching gaps display an equals sign. Scaling uses the dragged point for candidates. Ratio locking can constrain a second axis.
