# BARA CANVAS roadmap

The sequence is a development proposal. Check CHANGELOG for shipped behavior. Each phase includes migration review, regression tests and documentation.

1. Desktop browser workspace · shipped in 0.1.0-alpha
2. Native projects and recovery · shipped in 0.2.0-alpha
3. BARA Render Engine · shipped in 0.3.0-alpha
4. Professional Layer Management System · shipped in 0.4.0-alpha
5. Advanced Command and History Engine · shipped in 0.5.0-alpha
6. Professional Workspace and Docking System
7. Move and transform tools
8. Layer masks
9. Additional blend modes
10. Brush and stroke history
11. Rectangle selection
12. Ellipse selection
13. Freehand lasso
14. Polygon selection
15. Selection combine operations
16. Feathering
17. Color range selection
18. Quick mask
19. Selection persistence
20. Selection edge refinement
21. Move tool
22. Crop and straighten
23. Canvas resize and anchors
24. Image resampling
25. Rotate and mirror
26. Free transform
27. Perspective transform
28. Warp mesh
29. Alignment and distribution
30. Snap guides and rulers
31. Eyedropper
32. Color wheel
33. Swatch libraries
34. Brush dab rasterizer
35. Brush interpolation
36. Pressure and tilt
37. Eraser
38. Brush presets
39. Gradient fill
40. Flood fill
41. Clone stamp
42. Healing brush
43. Blur and sharpen tools
44. Dodge and burn
45. Smudge
46. Levels
47. Curves
48. Hue and saturation
49. White balance
50. Histogram
51. Color profile import
52. Color-managed display
53. Adjustment layers
54. Gaussian blur
55. Sharpen filters
56. Noise filters
57. Filter previews
58. Non-destructive filters
59. Smart objects
60. Linked assets
61. Vector paths
62. Pen tool
63. Shape layers
64. Text layout
65. Type tool
66. Font management
67. Multilingual shaping
68. Path text
69. Vector mask
70. SVG interchange
71. TIFF import
72. PSD compatibility study
73. PSD layer import
74. WebP export
75. JPEG encoding controls
76. Batch export
77. Print layout
78. Metadata controls
79. Project packaging
80. Archive compatibility suite
81. Tile cache
82. Offscreen worker rendering
83. GPU capability probing
84. WebGL2 compositor
85. WebGPU feasibility
86. Large image tiling
87. Performance diagnostics
88. Plugin permissions
89. Plugin API
90. Local inference interface
91. Opt-in subject selection
92. Opt-in image fill
93. Accessibility audit
94. Shortcut customization
95. Workspace layouts
96. Windows desktop packaging
97. macOS desktop packaging
98. Native file associations
99. Cross-platform recovery tests
100. Release qualification

## 006 delivered

Docking, profile exchange and interface customization are available. The next milestone adds selection and affine editing on the central canvas.

## 007 · Move and transform

Canvas selection and source-preserving affine and perspective transforms delivered. Next are document sizing, resampling and crop.

## 008 · Image processing and crop

Document sizing, print units, resampling, crop, straightening, perspective correction, trim and batch resizing delivered. Phase 009 should extend file import, export, metadata and validated format support.

## 009 · File import, export and interoperability

Phase 010 should exercise cross-engine workflows, large and malformed files, resource disposal, shortcuts, browser compatibility and recovery before an alpha candidate.

## 010 · Alpha integration

See the [candidate report](PHASE_010_REPORT.md), [coverage matrix](FEATURE_MATRIX.md) and [limitations](KNOWN_ISSUES.md). Keep public distribution separate from local validation.

## 011 · Advanced Layer Architecture & Non-Destructive Editing

Delivered [advanced layers](ADVANCED_LAYER_ENGINE.md) and their [validation report](PHASE_011_REPORT.md).

## 012 · Professional Layer Linking & Clipping

Delivered [linked editing](LAYER_LINKING.md), [clipping](CLIPPING_MASK.md) and the [validation report](PHASE_012_REPORT.md).

## 013 · Advanced Blend Modes & Blend If Engine

Proposed work includes reference pixels for blend families, per-channel controls, split ranges, live previews and fallback checks across browsers. Keep legacy Normal, group isolation and clip coverage fixtures.

## 013 · RGB compositing

27 modes and split ranges shipped for RGB/8. Next, isolate style coverage from Fill and expand bounds for effects.
