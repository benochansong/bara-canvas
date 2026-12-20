# Layer tree invariants

Storage is bottom-to-top postorder. A group follows its entire subtree and the panel reverses this list. Parent UUIDs define membership, array order defines sibling order and the file order field asserts array position. The root is null. LayerTree builds transient child and ID maps. Traversal must consume exactly the stored sequence. This rejects duplicate IDs, unknown parents, non-group parents, cycles, unlinked subtrees and noncanonical order. Limits are 16 group levels and 1024 records.

Moves lift only the highest selected roots, preserve their relative order and include each descendant once. Drops before or after a group go outside the subtree. The middle targets the top inside the group. The operation validates the proposed tree before publication. Keyboard moves and grouping use a single sibling set. For nonadjacent grouping the top selected position wins. Removing the last layer leaves a transparent raster. Ungrouping removes the container and its effects, with a warning when appearance may change.

Ancestor locks apply without overwriting descendant flags. Visibility is the conjunction of ancestors and the layer. Groups render into isolated blocks before opacity and the group blend are applied once. No pass-through mode is exposed.
