# Layer resources

The document references decoded immutable ImageBitmaps. Duplicate layers share the source ID inside the same timeline. Duplicate documents retain it separately. Edits create independent transforms, effect entries and properties. Baking creates a fresh bitmap and registers it only for a valid edit. Failed operations release temporary resources. Original PNG storage stays separate from processed output.

ImageResources retains ownership for the current tab, undo and redo commands and named snapshots, with temporary pins for asynchronous output. Shared references inside one document count once toward its decoded budget. The source panel reports layer references in that document. Closing the final owner forgets sampler tiles, releases derived effect canvases and closes the bitmap.

The effect cache uses immutable source identity, content revision and ordered non-neutral operations. It holds up to 64 results within 96 MiB, allowing a single larger result up to the 8192² limit (256 MiB). Eviction zeroes canvas dimensions. Source tiles and the session render cache have separate lifetimes. Diagnostics show estimated byte counts and sampled durations. Browser compositing, GPU memory, worker copies and garbage collection are outside these estimates.
