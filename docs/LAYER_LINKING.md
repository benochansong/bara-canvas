# Linked editing

Select two or more image layers or groups with Ctrl/Cmd-click or Shift-click. Choose Layer → Link Layers. Select just one member and use V, a drag, an arrow or Free Transform. A link moves content across group boundaries without changing the parent, sibling order, clipping or pixel ownership. Hidden members move too.

The chain icon in Layers and the count in the Move toolbar pause and resume the active link. This bypass lives in the current tab. Escape clears it after leaving any active edit or preview. While paused, explicitly selecting both members still moves both. Use the relationship menu to select members, unlink the active layer, remove a whole group or clear all groups. To join an existing link, select a member and the new layer. Combining two groups requires confirmation.

## Persistence and invariants

- The document owns an optional links array. Each record contains a UUID, name, ordered member IDs, reference member, motion type, enabled flag, policy, creation and modification times and revision. The reference anchors the lookup and selection. The transform pivot comes from the active transform geometry.
- A member belongs to at most one link. IDs must exist in this document and the reference must be a member. A group needs at least two IDs. Deletion and partial unlink trim membership and replace a removed reference with the first remaining ID. Singletons disappear. Removing links leaves matrices intact.
- Manage Layer Links edits the name, persistent enabled state and move-only or move-and-transform policy. Merge keeps the first resolved group's settings. The enabled flag, policy and membership survive save and recovery. Tab bypasses and preview modes stay out of the file.
- Duplicating one member produces a detached copy. Duplicating multiple members together creates a fresh group for each copied subset containing at least two members. A document fork remaps group IDs consistently across its comps. Sources can be shared immutably.

## Geometry and history

Resolve selected members, expand matching enabled groups, then reduce ancestor and descendant selections to roots. A selected folder moves its subtree. Each image leaf receives a single document-space delta. The renderer stores transformed children in document space. For a world matrix W and common operation D, the new matrix is D × W. A pivot p gives D = T(p) × R × S × T(−p) for rotation and scale. Existing rotations and scales survive translation. Translation-only links participate in ordinary movement. Free Transform uses the transform-enabled set. Alignment treats linked roots as a unit.

Position, full and transform locks are checked on the path to the root. If any participating target blocks an operation the whole proposed change fails. Pause the link to move an unlocked member separately. A successful gesture produces one command. Linked motion alone never adds an evaluation dependency. See [clipping](CLIPPING_MASK.md) for visual dependencies and [measurements](PHASE_012_REPORT.md) for the actual test scope.
