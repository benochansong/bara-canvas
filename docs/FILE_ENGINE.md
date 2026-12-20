# BARA File Engine

File → Open and drag-and-drop call `services/lifecycle.ts`. Project ZIP bytes pass through manifest, directory, path, feature, checksum, hierarchy and PNG validators. A project discovered under another suffix never acquires the source write handle. Images go through `file/pipeline.ts`. Staged image IDs are released on failure or cancellation. Opening multiple images creates independent tabs. Insertion uses a transaction whose undo removes all successfully inserted layers.

## Boundaries

- `registry.ts`, `detection.ts`, `binary.ts` define capabilities, structural checks and bounds. Input is capped at 320 MiB. Read the [matrix](FILE_COMPATIBILITY.md) for format-specific restrictions.
- `codec.worker.ts` receives files or temporary copies. On-demand modules handle PSD, GIF and WebAssembly encoders. Large binary scans run off the main thread above 2 MiB. The worker terminates on result, error or abort. Browser bitmap decoding can finish after cancellation. Its result is closed before insertion.
- `importer.ts` prepares resources, compares PSD composites and opens the compatibility dialog. SVG uses a separate restricted XML parser and local blob URL.
- `output.ts` invokes the same full-document compositor as the renderer. It bypasses viewport zoom, tiles and editor decorations. Geometry and filtering reuse Phase 008. Export never marks a project saved or adds a history step.
- `batch.ts` handles serial conversion and isolated layer renders. ZIP storage and individual blobs are bounded to 256 MiB in aggregate. The limit does not cover every temporary browser allocation.
- File diagnostics appear in Preferences. Counters track codec worker calls in this session including capability probes. They do not measure native or GPU memory.

Use `pnpm bench:files` with BARA_BROWSER set to chrome. Measurements are written under the ignored .tmp directory. Run one benchmark at a time.
