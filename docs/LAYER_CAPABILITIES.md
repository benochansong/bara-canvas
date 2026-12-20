# Layer capabilities

The registry classifies content, then capabilities(tree, layer, context) checks ancestors, pending operations, source availability and the isolation scope. A multi-edit checks every root before committing. A failing target cancels the operation. The command planners repeat the relevant checks even for keyboard and service callers.

| Protection         | Enforcement                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| All                | Protects edits on the layer and descendants. Visibility, selection, copying, duplication of the locked root and explicit unlock remain available. |
| Position           | Prevents displacement, reordering and transforms that may displace content.                                                                       |
| Transform          | Blocks rotation, skew, projection, flip and scale. Translation remains possible.                                                                  |
| Pixels             | Blocks direct replacement and destructive merges.                                                                                                 |
| Transparent pixels | Protects operations replacing alpha. Appearance controls work on the rendered result.                                                             |
| Effects            | Prevents effect edits, effect paste and destructive baking.                                                                                       |

A parent never rewrites child lock flags. Document-wide size and canvas operations have separate protection rules. A transparent, empty raster has no bitmap for source effects. Pass Through requires a neutral group. Mask editing, linking and clipping have no active controls in 011.
