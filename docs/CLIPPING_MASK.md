# Clipping masks

Place a photo immediately above a silhouette with transparency. Select the photo and choose Layer → Create Clipping Mask. The arrow jumps to the base. The base shows a count. Drag the photo with V to change the framing. To move the two together, select both and choose Link Layers.

Ctrl+Alt+G toggles clipping. Alt-click the lower edge of a row for the same action on that row. Use the menu when a browser intercepts a shortcut. The Layer relationships menu includes chain and base selection, release, baking and export. Properties lists the base name and ID, position in the chain and preview options.

## Stack edits

A clip is a version 1 reference with a base ID and revision. Siblings are stored bottom to top. A run of clipped siblings shares the immediately preceding unclipped base. The lower sibling of a new clip can already be a member. In that case its base is reused. Creating several at once visits the order of the stack. Moving a member does not move the base. Every evaluation stays within one sibling list. An isolated group can be a base, a clipped member or a container. Pass Through at a chain endpoint is rejected.

| Operation                                    | Result                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Release the top clip                         | Its own alpha becomes visible again.                                                                           |
| Release a middle clip                        | The released image becomes the base for the upper contiguous run. The menu asks before rebasing.               |
| Release entire chain                         | Remove all member references in one command.                                                                   |
| Reorder members                              | The new order determines the color result.                                                                     |
| Drag a clipped member to another run         | Retarget the explicitly moved member to the available lower base or release it when no compatible base exists. |
| Delete a base, move it alone or insert a gap | Release stranded references. Do not adopt the next unrelated layer.                                            |
| Move or duplicate a complete chain           | Keep relative order. Copies point to the copied base.                                                          |
| Undo or redo                                 | Restore structure, membership, selection and resource references atomically.                                   |

## Inspection and output

Normal composite, original content, clipped content, content with its base, full chain, base alpha and base bounds are available from the Layer menu. Escape exits inspection. The alpha view shows source coverage including Fill in grayscale. Solo reveals the original branch. Clipped isolation keeps the mask input available. Ctrl/Cmd-click or a layer row can select content that canvas picking excludes. Comps can capture link and clip relationships separately.

Selected and individual exports offer original, clipped and full-chain projections. Clipped content alone uses a transparent working backdrop and the base coverage. Use the full chain to preserve interaction with base color. Quick composite export, project preview and the navigator use the composite path. A single row thumbnail shows source content.

Rasterize Clipping Chain adds a normal raster above the originals. Choose document, transformed base or nonempty bounds. The copy includes opacity and effects. The source stack stays in place and remains visible. Hide the originals to compare translucent pixels in isolation. Baking requires a visible Normal base and mergeable content. Partial merges that split a chain are blocked. Save a .bcanvas master for editable relations. See [PSD limitations](PSD_COMPATIBILITY.md) and [composition](CLIPPING_COMPOSITION.md).
