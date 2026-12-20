# Blend If

Use Layer → Blending Options. This Layer removes parts of the source by color after effects. Underlying sees the already composed lower siblings. Reduce the white limit on a black sign to let wall reflections show, or raise the black limit to remove a black background from light.

Each enabled channel has ordered byte stops A ≤ B ≤ C ≤ D. Outside A…D return 0, within B…C return 1. The left ramp is (x−A)/(B−A), the right is (D−x)/(D−C). Coincident stops have hard inclusive edges. Smoothstep replaces t with t²(3−2t). Gray uses .299/.587/.114. Multiply all enabled Gray and RGB conditions. Disabled banks contribute 1. If lower alpha is d, coverage is T(1−d+dU) so missing background cannot mask a source. Multiply by source alpha, Fill and Opacity.

Alt-drag splits a handle. Use the split buttons to reunite halves. Arrow keys and Shift+arrow edit values, as do the four numeric fields. Inspect source, backdrop or combined coverage independently. The base condition samples the base before clipped color is added. Isolated groups evaluate their composite. The version 1 blending record stores the two banks, selected channel, transition, master switch, RGB output switches and seed. See [project storage](PROJECT_FORMAT.md).
