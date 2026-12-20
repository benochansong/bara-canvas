# Pixel patch foundation

PixelCommand implements Reversible for a caller-owned writable RGBA8 draft. It records only the intersection of a changed rectangle with 256, 512 or 1024 pixel render tiles. A preference allows a single rectangular patch. Before and after arrays include all four channels, even RGB under zero alpha. Unchanged blocks are skipped. Validate document, layer, revision and dimensions before replay. An invalidation callback receives the affected rectangles. On callback failure, bytes and revision are rolled back.

PixelHistory retains these draft commands under an estimated byte budget and discards obsolete redo patches on new edits. Tests exercise repeated travel and eviction. The draft has no painting UI. A future brush must obtain private pixels, check locks and publish a new immutable resource at commit. The test draft never modifies a bitmap held by a session snapshot. Compression or transfer to a worker has no measured benefit here and is deferred.
