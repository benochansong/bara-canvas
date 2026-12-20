# Layer styles · 014

The optional Layer.style is a version 1 stack of up to 32 UUID-addressed instances. A typed union in engines/styles/model validates mode, opacity and variant fields. The registry exposes constructors, validation, readiness, paint adapters, bounds, resource selection, scale, serialization key and migration checks. Unknown typed extensions with stable IDs survive round trips and are skipped. Only supported entries appear in Add. Unknown top-level versions fail validation.

Layer comps capture the stack with Effects. A duplicate or a paste generates new IDs and a deep copy. The tab draft contains a separate light and appearance. Apply builds a single typed command over selection roots after checking locks. Project and recovery serialize the committed stack. The layerStyleV1 flag protects older editors.

Use Scale Effects for 1–1000%. Geometry scaling is opt-in. Image Size and transformed leaves use the geometric mean of the axes. Perspective uses the affine part only. The original scale is retained while previewing. Gradient size is relative to the current frame. Content filters remain separate. See [composition](EFFECT_RENDERING.md).

## 015

The seven reserved definitions are now active. See [advanced effects](ADVANCED_LAYER_EFFECTS.md).
