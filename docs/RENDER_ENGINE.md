# BARA Render Engine

A mounted canvas owns a RenderEngine and an injected Renderer. The engine has no dependency on React or Zustand. A shared requestAnimationFrame queue coalesces requests by owner and orders work by stage, Navigator and layer thumbnail. Generation checks and cancellation prevent stale work on tab switch, context restoration or unmount. No timer repaints idle frames.

1. Compare immutable document layers, viewport, display settings and output size. Skip equivalent frames. Invalidate affected cached surfaces once per session.
2. Canvas2DRenderer resizes only the viewport backing buffer, selects damage regions and resolves visible tiles, a cached preview or direct composition.
3. The compositor clips to the document and draws bottom to top. For each visible layer, isolate the Canvas state, translate by its position and apply its local affine matrix, opacity and mapped blend operation. Locked pixels still render. Panel ordering reverses storage order.
4. Apply the viewport and display interpolation. Automatic switches to nearest-neighbor at 300%. The transparency pattern is painted behind the completed artwork. Navigator bounds and diagnostics are separate HTML overlays.
5. Project previews and PNG/JPEG call the compositor directly, independently of scheduled frames. JPEG uses a white destination behind the artwork. No screen cache is serialized.

A damaged cache is dropped and retried through direct composition. Unavailable contexts show a translated warning. Context restoration requests a fresh frame. Image resources are immutable by ID. A future pixel edit must replace the resource ID or explicitly invalidate its region. Document close releases per-session cache entries and measurements. Worker cancellation and resource pins protect in-flight saves.

## Renderer extension

Implement initialize, resize, setViewport, invalidate, render, clear, dispose and getCapabilities for a new backend. A GPU adapter must own and release textures, framebuffers and shader programs, report device loss, and fall back to the Canvas renderer using the same model. Diagnostics report browser API exposure separately. Only Canvas 2D is implemented.

See [coordinates](COORDINATE_SYSTEM.md), [tile rendering](TILE_RENDERING.md) and [measurements](PERFORMANCE.md).

## Isolated groups

Children compose in device-space scratch blocks no larger than 1024². Each group composites once per pixel at its own opacity and blend. The scratch surface is released in a finally block. A parent change participates in damage comparison and group thumbnails refresh on content changes. [Blending and merge semantics](BLEND_MODES.md).

## Phase 011 · Advanced layers

The [effect processor](LAYER_EFFECT_STACK.md) reads source pixels before sampling. Group surfaces receive effects after their children. Fill multiplies opacity once. Point effects have no outward halo. Old and new projected extents invalidate affected tiles. A changed subtree invalidates group thumbnails. New Layer Diagnostics separates source, thumbnail and [effect cache](LAYER_RESOURCES.md) estimates. CPU processing of a cold large source is synchronous.

## Clip blocks

[Composition and cache](CLIPPING_COMPOSITION.md) describe the 512 px neutral base surfaces, translucent color workflow and device-space key. A 32 MiB mask cache is separate from effect and display caches. A new upper transform can reuse a base while an edit to a descendant of a group base changes its key.

## Phase 013

Use the [blend dispatcher](BLEND_ENGINE.md). Software tiles use inverse mapping when resampling the source. Use the diagnostics control to compare Canvas with software.
