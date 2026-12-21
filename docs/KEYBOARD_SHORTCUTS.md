# Keyboard shortcuts

Edit → Keyboard Shortcuts searches executable menu items. Select a command, press a chord and apply. Reset or exchange bindings as JSON. Conflicts and reserved keys block invalid assignments. Empty means unbound. Ctrl also represents Meta. Ctrl+Y remains a redo alias. Space temporarily pans. Text fields, IME composition, dialogs and docking gestures suppress editor dispatch. Browser or OS reservations can take precedence.

From the canvas use Tab for interface visibility, Shift+Tab for panels, F for screen modes and Escape to exit. Tab on focusable controls keeps normal navigation. Focus mode works even where browser fullscreen is denied. Editor assignments are shared between profiles. Include them only when desired in .bworkspace export.

## 007 · Move and transform

V selects Move. Ctrl+Alt+T opens Free Transform. Ctrl+T also works if the browser delivers it. Enter applies, Escape cancels. Ctrl temporarily selects a leaf and suppresses snapping. Shift constrains motion or toggles the resize ratio. Alt duplicates or uses the pivot. Space pans. See [Move](MOVE_TOOL.md).

## 008 · Image processing and crop

C enters Crop. Ctrl+Alt+I opens Image Size. Ctrl+Alt+C opens Canvas Size. Crop uses X to swap, O to cycle guides, Shift+O to turn them, arrows for 1 px or Shift for 10 px, Alt-drag for centered sizing and Space to pan. Enter applies, Escape cancels. The Shortcut Editor remaps the three entry points.

## 009 · File import, export and interoperability

Ctrl/Cmd+Alt/Option+Shift+S opens Export As. Ctrl/Cmd+C copies the selected image. Ctrl/Cmd+V uses the native paste event for images. Editable fields and ongoing composition retain normal text handling. File → Export and Edit provide menu access if a browser intercepts a shortcut.

## 1.0.0-alpha · active defaults

Extracted from the English Help → Keyboard Shortcuts list in a clean context. 35 nonempty default bindings appeared with no duplicate chord. Selection, state and customized bindings can change availability.

| Command             | Keys               |
| ------------------- | ------------------ |
| New Document        | `Ctrl+N`           |
| Open                | `Ctrl+O`           |
| Save                | `Ctrl+S`           |
| Save As             | `Ctrl+Shift+S`     |
| Export As           | `Ctrl+Alt+Shift+S` |
| Undo                | `Ctrl+Z`           |
| Redo                | `Ctrl+Shift+Z`     |
| Copy Selected Image | `Ctrl+C`           |
| Paste as Layer      | `Ctrl+V`           |
| Free Transform      | `Ctrl+Alt+T`       |
| Image Size          | `Ctrl+Alt+I`       |
| Canvas Size         | `Ctrl+Alt+C`       |
| New Layer           | `Ctrl+Shift+N`     |
| Duplicate Layer     | `Ctrl+J`           |
| Rename Layer        | `F2`               |
| Delete Layer        | `Delete`           |
| Group Layers        | `Ctrl+G`           |
| Ungroup Layers      | `Ctrl+Shift+G`     |
| Bring to Front      | `Ctrl+Shift+]`     |
| Move Up             | `Ctrl+]`           |
| Move Down           | `Ctrl+[`           |
| Send to Back        | `Ctrl+Shift+[`     |
| Merge Visible       | `Ctrl+Shift+E`     |
| Create Merged Copy  | `Ctrl+Alt+Shift+E` |
| Zoom In             | `Ctrl++`           |
| Zoom Out            | `Ctrl+-`           |
| Fit to Screen       | `Ctrl+0`           |
| Actual Size         | `Ctrl+1`           |
| Cycle Screen Mode   | `F`                |
| Hide All Panels     | `Tab`              |
| Toggle Side Panels  | `Shift+Tab`        |
| Hand Tool           | `H`                |
| Zoom Tool           | `Z`                |
| Move Tool           | `V`                |
| Crop Tool           | `C`                |

Use arrow keys within a menu, Home or End to jump, Enter to run and Escape to go back or dismiss. Ctrl+Y is an additional Windows redo gesture. Space temporarily pans. Transform and crop use Enter and Escape. Editing fields and IME composition are excluded from global commands. Browser-reserved combinations such as Ctrl+N may require File → New Document. Ctrl+T and Ctrl+W are reserved by the shortcut editor. Use menus when the browser takes priority. Actual macOS keyboard handling remains unverified.

## Layer relationships

Ctrl+Alt+G toggles clipping. Ctrl and Alt map to Command and Option on macOS. Alt-click the lower 8 px of a Layers row for the row action. V activates Move. Arrows nudge by 1 px and Shift+arrows by 10 px with default preferences. Escape exits a preview or clears temporary suspension. The shortcut editor also lists link, unlink, member and chain selection, suspension, full release and alpha preview. Use the menu when the OS reserves a key.

## 020 · Workspace

No additional global bindings. Enter and Escape belong to active dialogs or pending tool operations. Text fields keep native editing commands. Workspace recovery and cache cleanup are available through buttons.

[검증 시나리오, 측정값과 제한](PHASE_020_REPORT.md)

## 021 · Marquee

M resumes the last shape. Shift+M cycles shapes. Shift, Alt and Shift+Alt before drag select union, subtraction and intersection. Press Shift or Alt during a drag for equal axes or a centered origin. Space changes the origin. Escape cancels. Ctrl+A, Ctrl+D, Ctrl+Shift+D and Ctrl+Shift+I select all, clear, restore and invert. Use Q to preview, Shift+F6 to feather and Ctrl+click on a layer thumbnail to load transparency.

[검증 시나리오, 측정값과 제한](PHASE_021_REPORT.md)

## 022 · Lasso

L resumes the last lasso. Shift+L cycles freehand, polygonal and hybrid. Use Shift, Alt or both before the first point for add, subtract or intersect. During input use Shift for angles, a new Alt press for temporary line or freehand mode, Space to pan and Q to inspect the resulting mask. Backspace and Ctrl+Z undo path segments. Ctrl+Shift+Z redoes them. Enter closes or applies, Escape cancels. During editing, Shift selects more points, Alt targets an edge, double-click splits it and arrows nudge selected points.

[검증 시나리오, 측정값과 제한](PHASE_022_REPORT.md)

## PHASE 023

L / Shift+L selects and cycles through the four lasso tools. Magnetic tracing uses [ and ] for radius, Caps Lock for precision, Space-drag for pan, Ctrl-click for exact placement, Alt after the first click for manual corrections and Backspace for the last open anchor.

## PHASE 024

W activates Magic Wand. Shift, Alt or both select add, subtract or intersection at pointer down. Drag horizontally to adjust tolerance. Press Shift after starting for fine control. Enter applies a preview and Escape cancels.

## PHASE 025

W recalls Magic Wand or Quick Selection. Shift+W cycles. Alt subtracts, Shift adds, Alt+wheel or brackets change size, Shift+brackets change hardness, Caps Lock toggles precision. Enter accepts a ready draft and Esc cancels.

## PHASE 026

In Color Range, click replaces the sampled color, Shift+click adds and Alt+click excludes. Space+drag pans, the wheel zooms over the preview, Shift constrains hue-wheel angles to 15°, and Escape cancels.

## PHASE 027

In Modify Selection, drag to pan or move the divider and scroll to zoom. Shift-click adds a foreground seed and Alt-click a background seed. Hold Original to compare. Escape cancels. Shift+F6 retains the original Feather dialog. Advanced Feather lives in Select → Modify.

## PHASE 028

Ctrl+Alt+R opens Select and Mask. View → Rulers now uses Ctrl+Alt+Shift+R. On macOS use Cmd+Option+R. W, R, B, L, H and Z select Quick Selection, Refine Edge Brush, Brush, Lasso, Hand and Zoom. Brackets change size and Shift+brackets change hardness. Hold Alt for the alternate selection action or Space to pan. P toggles the original. Ctrl+Z and Ctrl+Shift+Z use local history. Ctrl+0 fits the document and Ctrl+1 shows 100%. Enter completes a path or applies. Escape cancels the current operation or exits. Use Command for Ctrl on macOS. Shortcuts are suspended in editable fields.

## PHASE 029

Use the Select and Mask toolbar for Refine Hair, Auto Trimap, hint brushes and Recalculate. The local comparison, zoom and history bindings are shared with Phase 028. The tools do not take over any existing document shortcut.

## PHASE 030

Ctrl/Cmd+D and Ctrl/Cmd+Shift+D now preserve the source layer of loaded transparency. Ctrl/Cmd+Alt/Option+R opens Select and Mask. Ctrl/Cmd+Alt/Option+Shift+R toggles rulers. Escape stops current input or analysis before leaving the session. Use Layer for load, invert, toggle and delete mask.

In a marquee gesture hold Shift, Alt/Option or both before pressing the pointer for Add, Subtract or Intersect. Press Shift or Alt/Option after the drag starts for aspect or center constraints. Use the command in Select when the browser intercepts the shortcut. Keyboard bindings apply outside text, numeric and editable controls.

## PHASE 031

B selects Brush. [ and ] change size. Shift with brackets changes hardness. Digits 1 to 0 set 10 to 100 percent opacity. Shift with digits sets flow. X swaps colors and D restores black and white. Caps Lock switches precision. Alt samples, Alt + right drag adjusts size and hardness. Shift-click connects endpoints. Esc cancels. Space pans.

## PHASE 032

B / Shift+B select and cycle Brush and Pencil. E / Shift+E select and cycle erasers. Right-click a tool group for its members. Shift-click draws a line. The panel supports horizontal, vertical, 45° and custom increments. Pencil Auto Erase uses the first sample. Matching a foreground color uses background ink, or erases to transparency if Use Background Color is off. Alt samples a color. Esc cancels the current stroke or color search.

## PHASE 033

Window → Brush Dynamics opens the right panel. Edit → Preferences → Tablet and Tablet Diagnostics open its input pages. Drag curve points, right-click interior points to remove them. Escape cancels a stroke. B, Shift+B, E and Shift+E retain their drawing groups.

## PHASE 034

Window → Brushes supports Tab, Enter to activate a focused brush, Ctrl/Cmd-click or Shift-click for multiple items and Escape to return. Right-click a card or open Actions for management.

## PHASE 035

S activates Clone Stamp Tool. Alt-click (Option-click) sets the active source, Shift-click draws a straight segment. [ and ] adjust diameter, Shift with either adjusts hardness. Arrow keys move the sample offset 1 document pixel, Shift moves it 10. Space pans, Caps Lock switches cursor precision, Escape cancels. Ctrl+Z and Ctrl+Shift+Z undo and redo. Number keys continue to control opacity and flow.

## PHASE 036

J activates Healing Brush. Shift+J cycles manual and automatic healing. Alt-click samples a manual source, Shift-click continues a straight line. Brackets control size and Shift with brackets adjusts hardness. Hold Space to pan. Caps Lock toggles the precision cursor. Enter applies a preview and Escape cancels a stroke, computation or preview. Ctrl+Z and Ctrl+Shift+Z navigate committed history.
