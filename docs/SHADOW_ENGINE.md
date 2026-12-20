# Shadows

Positive X points right and positive Y down. The shadow vector is distance × (−cos(angle), sin(angle)). Use the direct placement control, drag to add a document-space displacement, Shift to snap or Escape to restore. Global mode changes all connected angles in this document. Only the current effect distance changes.

Spread transfers a fraction of size to dilation and leaves the rest for blur. At 0%, 50%, 100% the shares are 0, half and all. Inner shadows erode and invert instead. The separable small kernel uses sigma = radius / 3, clamping edge samples. Above 12 pixels, three sliding box pairs approximate the Gaussian. A bilinear offset, curve, deterministic noise and optional shape knockout follow. Transparent RGB never enters mask blur.
