# Layer effect rendering

Apply content filters, mapping and isolated-group composition before styles. Compute body coverage from Fill. Blend internal overlays into the body, then multiply the accumulated coverage by the original shape alpha once. Thus Fill 0 can retain a white overlay on a half-transparent edge at alpha 128. Layer opacity, advanced RGB and Blend If apply to the styled source. A clipped base uses the isolated chain as the source. Pass-through groups reject styles. PSD export uses a visible composite.

Style tiles use a 24 MiB LRU with a 96-entry ceiling. Keys include document, layer, matrix, dimensions, frame, fill, style contents, pattern data and light. A hit requires identical rendered source bytes. Backdrop blending runs afterwards. Renames do not enter the key. Release on document close and bitmap disposal. The main compositor is synchronous. See [bounds and readiness](LAYER_STYLE_ENGINE.md).

## Advanced rendering

The original overlay path is retained for stacks without spatial operations. For spatial coverage, see [shadows](SHADOW_ENGINE.md), [glow](GLOW_ENGINE.md), [bevel](BEVEL_EMBOSS_ENGINE.md) and [stroke](STROKE_ENGINE.md).
