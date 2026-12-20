# Layer dependencies

Dependencies indexes evaluation edges from consumer to input. Group → child, layer → source and layer → effect are rebuilt from the validated tree. The reverse index identifies shared sources and invalidated ancestor groups. The graph rejects missing nodes, self-reference and new evaluation cycles. Removing a layer and undoing its removal rebuilds indexes from the resulting immutable document. Comp references are historical and may remain missing.

## Phase 011 extension contracts

- Motion links are separate from render order. linkedRoots validates unique IDs and a reference, then collapses selected descendants. Mutual motion relations do not create evaluation cycles.
- A clip edge requires an earlier sibling as its base. Effective source alpha is multiplied by normalized coverage. The future renderer must revalidate after movements, deletion and grouping.
- Mask density mixes full coverage and sampled coverage, optionally inverted. Disabled masks return source alpha. Feather and transform are reserved.
- Smart content references and instances have independent IDs, dimensions and revisions. Nested references are checked for recursion. External names are inert metadata. No automatic fetch occurs.
- Adjustment parameters reuse point effects on a copy of a supplied composite. Scope, opacity, mask and blending remain parent responsibilities.

These contracts have unit fixtures. They do not expose editing tools in Phase 011.
