# Layer commands

Use plan(document, selection, edit, optionalTargets) for pure validation and stack planning. A stack command stores the operation, before and after layer lists, selection and active ID. Unchanged layer objects are shared. apply chooses the direction and updates the document revision. execute and travel use the timeline's unique state IDs to track dirty status across branching and concurrent saves.

LayerTree.allowed checks editing, position, alpha, pixel and merge permissions. Lock All protects metadata and structural edits. Visibility remains independently switchable. Lock Position protects moves and transforms. Image and alpha locks protect destructive pixel operations. Painting tools are outside this release. A slider uses transient preview opacity, submits once on release and cancels on Escape. Solo is transient too.

The merge service validates the whole selection, renders at native size and registers a fresh bitmap. Before publishing, it checks session, source state and stack identity again. On failure it discards temporary results. The new layer has Normal blending and full opacity. A new edit clears redo and releases resources no longer needed by any retained command.

Layer plans now enter the typed [command registry](COMMAND_ENGINE.md). Grouped image placement stages child commands in order. A failed transaction preserves existing redo references.
