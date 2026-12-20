# Advanced layer effects · 015

![Forty rendered BARA presets](STYLE_ATLAS.png)

Add or duplicate entries independently. Drag in the expanded layer drawer to reorder, Alt-drag to copy within the list. Move across layers with style copy/paste. The editor also has name and order controls. External shadow and glow passes precede the Fill-scaled body. Color, gradient, pattern, satin, inside strokes, inner shadows, inner glow and inner bevel operate on the body. The original shape alpha clips that result once. Outside and centered strokes and remaining bevels run over it. Relative list order operates within each phase. A stroke emboss reads a stroke profile without depending on the rendered bevel.

The same typed array renderer runs in editor samples and document tiles. Styles retain the layerStyleV1 envelope. Final layer blending, channel switches, Blend If and opacity are outside the style group. Effect blend modes act on that group's accumulated color. Foreign application backdrop-specific appearance can differ. Use layered native masters. See [timing](EFFECT_PERFORMANCE.md).

Satin takes the absolute difference of two oppositely displaced alpha masks, smooths it, applies the contour and optional inversion, and shades only the interior.
