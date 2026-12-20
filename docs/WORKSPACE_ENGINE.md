# BARA Workspace Engine

src/workspace/layout/model.ts defines the root, document slot, four docking regions, floating groups, chrome, tool order and appearance. Studio.tsx renders the solution of docking.ts around a stable document host. Zustand useStudio handles modes and configuration. useWorkspace keeps open files, zoom, selection and timelines. A panel change has no document command. The viewport observes the remaining usable space and recomputes fit only for a fit view.

| Profile     | Top / bottom initial panels                          |
| ----------- | ---------------------------------------------------- |
| Essentials  | Navigator / Layers, including color and history tabs |
| Photography | Larger Navigator with Properties / Layers            |
| Painting    | Color with Swatches / Layers                         |
| Design      | Properties / Layers                                  |
| Game Art    | Narrower Navigator / Layers with Color               |
| Minimal     | Icon rail and compact tools                          |

Switching parks a draft of the current profile. Reset restores a saved baseline. A custom layout can be duplicated under another name, renamed, overwritten or removed. [Storage](WORKSPACE_FORMAT.md) holds no project assets. Window gives access to [panels](PANEL_REGISTRY.md), interface settings and diagnostics. The latter count pane renders, active gesture listeners, layout persistence and solution time. See [docking](DOCKING_SYSTEM.md), [keys](KEYBOARD_SHORTCUTS.md) and [appearance](UI_DESIGN_SYSTEM.md).
