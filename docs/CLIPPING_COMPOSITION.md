# Clipping composition

The reference implementation uses the existing RGB/8 Canvas 2D operations. Colors below are straight components in [0,1]. The base contributes coverage A = source alpha × base Fill. For a group base, source alpha comes from its isolated children. Group effects run after child composition. Current point effects modify color and preserve alpha. The renderer samples transformed pixels before combining layers.

1. Render the base with neutral root opacity, Fill and blend. Keep the resulting RGBA tile. For a regular chain initialize opaque working color C from the base color. A fully transparent tile can skip all upper members.
2. For each visible member, compute effective alpha a = source alpha × member Fill × member opacity. With member color S and blend B, C becomes (1 − a) × C + a × B(C,S). Normal uses B(C,S) = S. A group member has already composited its children.
3. Restore base coverage once using destination-in. Composite the result with the base blend operation. The chain's output alpha on transparent backing is A × base opacity. A containing group's opacity is applied once at that group's boundary. Hiding the base suppresses the run.
4. For clipped-content export the working surface starts transparent. Its own accumulated alpha is multiplied by the same base coverage and opacity. Alpha preview instead visualizes A on a black background.

With blue at alpha 128 and solid red above, output is (255,0,0,128). Half red above half blue is approximately (128,0,127,128). Quantization during premultiplied readback can move a channel by one. The [pixel suite](../e2e/relationship-pixels.spec.ts) checks coverage across all registered modes and colors on eight representative modes. Unsupported Canvas assignments trigger a rendering error. External color-managed applications can differ.

## Cache and damage

Clip blocks are at most 512 × 512 device pixels. A 32 MiB, 128-entry LRU stores neutral base RGBA surfaces. The byte estimate counts four bytes per pixel. Canvas implementation overhead and temporary surfaces are additional. The key includes document, immutable base and subtree identities, sampling region, device transform, smoothing, origin and block size. Upper-only edits can reuse the base. While composing a nested chain the in-use tile is removed from the eviction list. Closing a document or releasing a final source clears retained masks.

Damage covers old and new visible layer bounds. The dependency index propagates invalidation to bases' consumers and their ancestors. A link-only edit has no paint damage. Alpha view may replace the whole frame. Broad transforms and stack changes can dirty the full canvas. The engine still performs synchronous readback and color work. See [recorded load cases](PHASE_012_REPORT.md).

## Phase 013

The neutral chain retains base coverage. Sample conditional source color on the base before clipped colors, then blend the chain once against the existing backdrop.
