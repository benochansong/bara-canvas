# Session snapshots

Create a snapshot through Edit or the History camera. Immutable document references retain dimensions, hierarchy, pixels, selection and source state. The History panel renders a thumbnail on demand using its own session and releases that cache on unmount. Rename, duplicate and delete affect the snapshot list only. Snapshot names stay in the language chosen by the user.

Restore creates a reversible command. Restoring identical content skips an unnecessary command. Creating a document from the snapshot assigns fresh document, project and history IDs, retains referenced resources and starts a dirty tab. Closing the source tab releases its snapshots. Normal project saves and recovery contain only the committed document. Save the new document separately for durable retention.
