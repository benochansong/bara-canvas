# History and navigation

Timeline owns past and reversed future stacks. The cursor is past.length. Use entries to derive the chronological display. The initial ID identifies the opened state. The base ID identifies the earliest reachable state after trimming. Every independent edit receives a new UUID. History revision counts committed edits and moves. Document revision advances monotonically while savedId tracks the last successful manual save, even if that state is no longer reachable.

Validate state links and run intermediate changes on local values, then publish the final document and selection once. Failed validation preserves the previous cursor. Only successful editing removes a redo branch. Traversals of at least 80 steps announce work and defer execution for a paint. A per-session token excludes conflicting commits and rejects late results. The final replay is synchronous. History diagnostics show measured command and travel durations separately from estimated bytes.

History is scoped to one open tab. Opening, recovering or duplicating starts a new identity with no steps. Zoom, scrolling, tool choices, selection alone, panel state and settings do not create edits. [Session snapshots](SNAPSHOT_SYSTEM.md), [memory](HISTORY_MEMORY.md) and [pixel drafts](PIXEL_HISTORY.md) have separate lifetimes.

## Phase 011 · Advanced layers

Command contents now include comps and activeComp. Snapshot restore and stale-state checks compare these fields even when the layer array is unchanged. Comp application, multi-target property paste, effect changes and rasterization each publish one state. Drag drafts, isolation and bypass are transient. Steps and snapshots retain referenced bitmap IDs under the existing timeline ownership model. Memory figures are estimates and shared properties can be counted more than once.

## Relationship history

The command boundary checks both the layer array and motion group array identities. Old and new snapshots carry membership and base references with selection and hierarchy. Reorder, release, deletion and linked transforms restore all affected members together. Temporary link suspension and clipping previews live only in the tab. A bake pins resources and verifies the originating state before publishing a new bitmap.

## Phase 013

An applied blending appearance enters one command. Movement of range handles stays in a transient tab draft until commit. Reapplying unchanged values does not create a step.
