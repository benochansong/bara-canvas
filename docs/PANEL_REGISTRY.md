# Panel registry

Panel IDs are declared in model.ts and paired with icons and React renderers in panels/Dock.tsx. Register a unique ID, translations, renderer and Window command. A tab owns no image resources. Inactive bodies unmount, with persistent state owned by their stores. Layer search, filters, folds, thumbnail size and list offset use a per-session memory map, pruned when closing documents.

- Layers and History use the current document timeline and selection.
- Navigator observes the rendered document and viewport.
- Properties exposes layer information and editing controls.
- Color and Swatches share local foreground and background values. Shift chooses the background.
- Render and History Diagnostics inspect their respective engines.

The tool options strip stays attached to the shell. Channels remain planned. Floating and docked instances use the same registry.
