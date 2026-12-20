# Command engine

The registry in core/commands/layers maps the closed Action union to translation keys. A new action requires a typed planner and registry entry. Document and layer commands capture immutable content projections, selection IDs, command and document UUIDs, type, label parameters, creation time, affected layer IDs and bounds, resource IDs and an estimated allocation. Layer arrays share unchanged objects. The projection excludes manual save markers, view and the containing timeline.

The workspace accepts changes only for the matching session and pending operation. A planner validates the edit and skips equivalent values. Command validates source identity, group shape and target document properties before execution. Undo and redo replay existing states. Disposing a discarded command prevents reuse. Reconciliation releases unreferenced resource IDs separately.

Transaction stages children against a private draft. Commit returns one composite. Execute and redo run forward. Undo and rollback run backward. Rollback also retains the original immutable state as a fallback. Child sequences are fixed when assembled and depth is bounded to 16. The placement service decodes individual files, reports bad inputs, and stages valid files in order. It releases uncommitted assets on cancellation, failure or stale completion. A command cannot be read from a project and executed.

An opacity drag uses a transient screen projection. The final value is recorded once. Repeated bracket moves share a keyboard gesture until release when coalescing is enabled. A matching gesture, action, document and selection are required. Other property commands must affect the same IDs. Save, snapshot, undo and redo establish barriers.
