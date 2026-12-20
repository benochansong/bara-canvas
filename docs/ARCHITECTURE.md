# Architecture

## Boundaries

React renders the shell and dialogs in app, components and workspace. Hooks bridge DOM events and layout. Zustand owns a list of independent tabs, the active ID, viewport size and tool selection. The i18n store reads a local language preference. The domain under core has no React or DOM dependency.

Each tab owns a RasterDocument, command timeline and View. Documents have IDs, timestamps, name, dimensions, RGB depth, background, ordered layers, selection, dirty flag and version. Layer variants share visibility, opacity, lock, normal blending and bounds. A solid or transparent base carries a color. Image layers refer to an immutable decoded ImageBitmap by ID. The resource service closes unreferenced bitmaps on tab disposal. Changes copy only metadata. Undo and redo replay reversible changes against IDs and never record navigation.

## Drawing

The viewport maps the document center to the CSS viewport center plus pan. Pointer zoom preserves the document point under the cursor. ResizeObserver measures the canvas. A resolution media query refreshes device-pixel scaling. A scheduled frame redraws changed views and cancels superseded work. The Renderer contract accepts document, view, viewport, scale and an optional isolated layer for thumbnails. Future GPU adapters should preserve this mapping.

The Canvas 2D compositor draws visible layers bottom to top. Transparency checks are display-only. Export uses the same compositor on a separate native-size canvas and discards that backing store after encoding. JPEG starts on white. Files are checked for raster signatures and dimensions before decode and again after decode. JPEG headers beyond the first MiB may be rejected. Browser decoding determines orientation, color conversion and the still frame of animated images.

## Extension points

Add concrete layer variants with corresponding commands, compositor behavior and tests. Future selection, brush, chroma, AI or desktop integration belongs behind tested domain or service interfaces when needed. Keep pixel buffers outside React state. Replace the temporary text component in src/assets/brand when official artwork is supplied.
