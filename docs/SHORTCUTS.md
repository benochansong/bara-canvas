# PHASE 050 · 기본 단축키

새 프로필의 **Edit → Keyboard Shortcuts**에 실제 등록된 82개 할당이다. master50에서 키 조합 중복 0건을 확인했다. 빈 할당은 생략한다. 개별 도구의 임시 키, 드래그 수식키와 화면 모드는 [상황별 단축키](KEYBOARD_SHORTCUTS.md)를 참조한다.

| 동작                          | 기본 키            |
| ----------------------------- | ------------------ |
| New Document                  | `Ctrl+N`           |
| Open                          | `Ctrl+O`           |
| Save                          | `Ctrl+S`           |
| Save As                       | `Ctrl+Shift+S`     |
| Export As                     | `Ctrl+Alt+Shift+S` |
| Undo                          | `Ctrl+Z`           |
| Redo                          | `Ctrl+Shift+Z`     |
| Cut                           | `Ctrl+X`           |
| Copy                          | `Ctrl+C`           |
| Copy Merged                   | `Ctrl+Shift+C`     |
| Paste                         | `Ctrl+V`           |
| Paste in Place                | `Ctrl+Shift+V`     |
| Paste Into                    | `Ctrl+Alt+Shift+V` |
| Transform Again               | `Ctrl+Shift+T`     |
| Duplicate and Transform Again | `Ctrl+Alt+Shift+T` |
| Free Transform                | `Ctrl+Alt+T`       |
| Image Size                    | `Ctrl+Alt+I`       |
| Canvas Size                   | `Ctrl+Alt+C`       |
| New Layer                     | `Ctrl+Shift+N`     |
| Duplicate Layer               | `Ctrl+J`           |
| Rename Layer                  | `F2`               |
| Delete Layer                  | `Delete`           |
| Layer via Cut                 | `Ctrl+Shift+J`     |
| Next blend mode               | `Shift++`          |
| Previous blend mode           | `Shift+-`          |
| Pen Tool                      | `P`                |
| Cycle Pen Tools               | `Shift+P`          |
| Path Selection                | `A`                |
| Direct Selection              | `Shift+A`          |
| Make Selection                | `Ctrl+Enter`       |
| Toggle clipping mask          | `Ctrl+Alt+G`       |
| Group Layers                  | `Ctrl+G`           |
| Ungroup Layers                | `Ctrl+Shift+G`     |
| Bring to Front                | `Ctrl+Shift+]`     |
| Move Up                       | `Ctrl+]`           |
| Move Down                     | `Ctrl+[`           |
| Send to Back                  | `Ctrl+Shift+[`     |
| Merge Down                    | `Ctrl+E`           |
| Merge Visible                 | `Ctrl+Shift+E`     |
| Create Merged Copy            | `Ctrl+Alt+Shift+E` |
| All                           | `Ctrl+A`           |
| Deselect                      | `Ctrl+D`           |
| Reselect                      | `Ctrl+Shift+D`     |
| Inverse                       | `Ctrl+Shift+I`     |
| Select and Mask...            | `Ctrl+Alt+R`       |
| Feather                       | `Shift+F6`         |
| Quick Mask Preview            | `Q`                |
| Zoom In                       | `Ctrl++`           |
| Zoom Out                      | `Ctrl+-`           |
| Fit to Screen                 | `Ctrl+0`           |
| Actual Size                   | `Ctrl+1`           |
| Rulers                        | `Ctrl+Alt+Shift+R` |
| Show Extras                   | `Ctrl+Alt+H`       |
| Snap                          | `Ctrl+Shift+;`     |
| Show Guides                   | `Ctrl+;`           |
| Lock Guides                   | `Ctrl+Alt+;`       |
| Show Grid                     | `Ctrl+'`           |
| Cycle Screen Mode             | `F`                |
| Hide All Panels               | `Tab`              |
| Toggle Side Panels            | `Shift+Tab`        |
| Magic Wand Tool               | `W`                |
| Cycle Color Selection Tools   | `Shift+W`          |
| Hand Tool                     | `H`                |
| Zoom Tool                     | `Z`                |
| Move Tool                     | `V`                |
| Crop Tool                     | `C`                |
| Brush Tool                    | `B`                |
| Clone Stamp Tool              | `S`                |
| Eyedropper Tool               | `I`                |
| Blur Tool                     | `K`                |
| Cycle filter brushes          | `Shift+K`          |
| Dodge Tool                    | `O`                |
| Cycle Dodge, Burn and Sponge  | `Shift+O`          |
| Healing Brush Tool            | `J`                |
| Cycle Healing Tools           | `Shift+J`          |
| Cycle Brush Group             | `Shift+B`          |
| Eraser Tool                   | `E`                |
| Cycle Eraser Group            | `Shift+E`          |
| Marquee Tool                  | `M`                |
| Cycle Marquee Tools           | `Shift+M`          |
| Lasso Tool                    | `L`                |
| Cycle Lasso Tools             | `Shift+L`          |

## 입력과 충돌

- Ctrl은 이벤트를 받을 때 macOS의 Command도 포함한다. Windows의 Ctrl+T는 브라우저가 새 탭으로 가져갈 수 있다. 자유 변형은 Ctrl+Alt+T 또는 편집 메뉴에서 실행한다. Ctrl+Y는 다시 실행의 별칭이다.
- Space는 임시 손 도구, Enter는 확정, Escape는 취소다. 패널 탭에 초점이 있을 때 좌우 화살표는 인접 패널로 이동한다. 입력창과 한글 조합 중에는 편집기 키를 가로채지 않는다.
- workspace J에서 레이어 복제에 Ctrl+Z를 지정하면 기존 Undo와 충돌한다는 경고를 확인했다. Ctrl+Shift+K 재지정, 재시작 후 유지와 검색창 입력 보호를 점검했다. 사용자 지정값이 기본값보다 우선한다.
