# Local auto save and recovery

Auto save defaults to 60 seconds. Preferences offers disabled, 30 seconds and 1, 3, 5 or 10 minutes. The scheduler visits dirty tabs sequentially and skips an unchanged state or a running manual save. Only one auto-save sweep runs at once. A snapshot is checked against its live session before publishing it. An auto save never updates the manual save baseline or writes to the user’s original file.

IndexedDB database `bara-canvas` version 1 contains two object stores.

- `recovery` holds each session’s latest project Blob, preview, state identifier, timestamps, dimensions and byte count. The startup check opens Recovery Center when enabled. Recover one or all as detached, dirty tabs. The last copy remains until the user saves or closes it, or explicitly discards the backup. Recovery management is available in Preferences. Confirm deletion before discarding copies.
- `recent` holds metadata, a thumbnail and an optional browser file handle keyed by project ID. Entries update after opening and saving. Keep the newest 20 by default. Sorting and removal affect this list only. If permission is absent or no handle was retained, reselect the project from disk. Removing an entry never deletes the file.

Language and file preferences are local to this browser profile and origin. Use the same host and port after restarting. Private browsing, quota limits, data eviction, storage permissions, background timer throttling and clearing site data affect persistence. Work since the last successful backup may be missing. There is no guarantee of an asynchronous save on shutdown. Keep manual project files. Avoid concurrent edits in multiple browser windows. Storage estimates can include other data on the origin. The auto-save total counts project payloads only.

Transactions publish complete states only. The backup guard compares session and state ID after serialization. Recovery opens a fresh history and does not restore undo, redo or session snapshots. Manual saves pin their original document before awaiting a destination.
