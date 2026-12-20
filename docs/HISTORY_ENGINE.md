# History and navigation

Timeline owns past and reversed future stacks. The cursor is past.length. Use entries to derive the chronological display. The initial ID identifies the opened state. The base ID identifies the earliest reachable state after trimming. Every independent edit receives a new UUID. History revision counts committed edits and moves. Document revision advances monotonically while savedId tracks the last successful manual save, even if that state is no longer reachable.

Validate state links and run intermediate changes on local values, then publish the final document and selection once. Failed validation preserves the previous cursor. Only successful editing removes a redo branch. Traversals of at least 80 steps announce work and defer execution for a paint. A per-session token excludes conflicting commits and rejects late results. The final replay is synchronous. History diagnostics show measured command and travel durations separately from estimated bytes.

History is scoped to one open tab. Opening, recovering or duplicating starts a new identity with no steps. Zoom, scrolling, tool choices, selection alone, panel state and settings do not create edits. [Session snapshots](SNAPSHOT_SYSTEM.md), [memory](HISTORY_MEMORY.md) and [pixel drafts](PIXEL_HISTORY.md) have separate lifetimes.
