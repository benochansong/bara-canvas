# Development rules

1. Review the working tree, previous release notes and regression tests before changing behavior. Preserve user files, local preferences and working features.
2. Keep domain data serializable. Delegate storage, rendering and decoding to focused services. Own and release bitmaps, object URLs, worker jobs and event listeners explicitly.
3. Never transmit local pixels automatically or embed credentials. Require explicit user action for overwrites. Avoid network dependencies in the editor.
4. Keep strict TypeScript, typed translations, keyboard alternatives and visible disabled states. Check both languages at 1280 × 720 and a larger desktop size.
5. Test each change at the narrowest useful level and add browser coverage for user flows. Verify transparency, native resolution and independent tabs. Run type checking, ESLint, Prettier, Vitest, Playwright and a production build. Report actual results and limitations.
6. Pin compatible packages in the lockfile, review licenses and preserve notices. Update documentation and the changelog with behavior changes. Keep generated build output, tests' artifacts and local secrets out of Git.
7. For format changes, update the schema and compatibility tests together. Exercise corrupt and over-limit inputs. Check pixel and alpha round trips, cancellation, save-during-edit races, retained resources, manual baselines and recovery. Keep the 1.0.0 reader until a documented migration is tested.
8. Keep project commands and staging scoped to tracked source directories and explicit new files. Exclude unrelated nested workspaces. Run the performance suite with one worker to avoid competing raster allocations.
9. Keep previews, GPU resources and overlays out of project payloads. Compare tile seams at fractional scale and validate native exports independently of viewport state. Report benchmark inputs and regressions as well as improvements.

Validate parent and ordering changes with LayerTree before committing. Use immutable bitmap IDs and never release an asset referenced by another tab, save or undo step. Check group opacity on overlapping content and verify merges by rendering before, after and following undo.

Register edit labels by key, keep gestures bounded by explicit save and snapshot barriers, and test both travel directions. Never deserialize executable commands. Validate resource ownership after trimming and after a failed or cancelled transaction.

## Layout lifecycle

Use stable IDs for bindings, tools and panels. Validate a complete candidate before replacing state. Keep user gestures cancellable and detach observers when unmounting. Exercise compact mode and zoom on both themes. Never pass UI configuration into project or undo payloads.

## 007 · Move and transform

Validate the full projected quad before preview and file acceptance. Keep edits relative to the gesture origin. Preserve bitmap identity and check composite pixels after export.

## 008 · Image processing and crop

Separate document bounds from source dimensions. Validate size, memory and geometry before committing. Sample alpha-weighted pixels from original sources, release staged resources on error and never transfer an active bitmap. Test nearest blocks, hidden RGB, density fields, cancellation and reopen.

## 009 · File import, export and interoperability

Require signature and size checks before importing. Verify encoder MIME, bytes and dimensions. Keep native history and dirty state independent of export. For codecs record license texts, negative fixtures and explicit limitations. Avoid remote processing.

## Candidate verification

Run type checking, lint, unit tests, the serialized browser suite and a production build. Recheck workflows from a fresh extraction using an isolated browser profile. Use generated fixtures. Keep logs, traces, screenshots, ZIPs and local browser profiles out of source control. Review a visual candidate before copying it into a baseline. Retain failure details and distinguish browser engine simulations from installed browsers. Keep version changes in the application separate from document format migrations. Document unsupported inputs, scope and evidence for each fix.

## Phase 011 · Advanced layers

Preserve layer and source identities across non-destructive edits. Validate a candidate stack and all targets before committing. Cover neutral, disabled, re-ordered and round-trip states with independent pixel fixtures. Register persisted semantics as required features. Keep preview flags out of ordinary save and export.

## Relationship changes

Validate candidate siblings and link membership before publishing a command. Preserve immutable layer identities and source ownership, check stale asynchronous results and update feature requirements for new persisted fields. Run the relationship unit and browser suites, including semitransparent pixel checks, source recovery and cache disposal. Keep measured timings separate from byte estimates.

## Blend changes

Keep mode IDs stable. Supply numeric and translucent reference cases, compare software with real browser pixels and test both native project and export. Check hidden backdrops before caching.
