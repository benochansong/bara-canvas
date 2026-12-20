# Bevel and emboss

Sample normalized height from inward distance (inner), outward shoulder (outer), a centered slope (emboss), absolute distance (pillow), or the last enabled stroke profile (stroke emboss). Without a stroke the latter skips rendering and the editor explains the prerequisite. Smooth uses a sine, hard chisel a linear ramp, soft chisel a cubic. Shape the profile using the contour lookup. Optional pattern luminance modulates height before softening.

Central differences or Sobel gradients form normalized (−dx,−dy,1) normals scaled by signed depth. Lighting combines diffuse and a half-vector specular response with the flat-plane response subtracted. Gloss remaps magnitude. Positive and negative intensity select independent highlight and shadow paint, opacity and mode. This is a stylized 2.5D model.
