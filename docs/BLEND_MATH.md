# RGB/8 conventions

Use encoded sRGB divided by 255. Clamp after evaluation. For Soft Light, D is ((16b−12)b+4)b up to .25 and sqrt(b) thereafter. For [non-separable modes](https://www.w3.org/TR/compositing-1/#blendingnonseparable), lum uses .30/.59/.11. Sat is max−min. S scales the zero-based span to the new saturation, returning black for zero span. L offsets to the target luminance and shrinks out-of-gamut colors toward gray. See the [formula and measurement table](BLEND_MODES.md).

Dissolve hashes the floor of each document position with a persisted uint32 seed or stable layer ID fallback. Compare to effective alpha before binary source-over. A changed transform may still resample edge alpha. Exact floating-point recovery after unpremultiplication at very low alpha is impossible.
