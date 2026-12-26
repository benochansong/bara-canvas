# Gradient Library

Library에서 Built-in, My Gradients, Favorites, Recent, Project Gradients, Imported, Trash, All Gradients를 전환한다. 검색은 이름·폴더·태그에 적용된다. 목록의 견본은 색상 곡선 요약이다. 항목을 클릭하거나 편집 화면으로 드래그하면 공간 표현을 확인할 수 있다. Compare로 현재 견본을 고정하고 다른 항목을 선택한다.

## 보존과 이동

- 기본 컬렉션은 읽기 전용이다. Save preset 또는 Save copy로 소유한 사본을 만든다. 이름, 설명, 메모, 태그와 폴더를 편집하고 Update preset으로 저장한다. 폴더 제거는 그 안의 항목을 루트로 옮긴다. 사용자 항목은 Remove 후 Trash에서 Restore할 수 있다.
- 브라우저 프로필·출처별 IndexedDB `bara.gradients`의 `books/user`에 저장한다. 새 쓰기는 revision이 같은 경우에만 허용한다. 다른 탭에서 저장한 경우 보관함을 다시 열어 새 상태를 읽는다. 최근 사용은 최대 24개다. 사이트 데이터를 지우기 전에 팩으로 내보낸다.
- Save to project는 .bcanvas의 gradients에 독립 사본을 생성하거나 갱신한다. 이 작업과 프로젝트 항목 삭제에는 문서 이력이 생긴다. 사용자 보관함 변경에는 문서 이력이 생기지 않는다. 파일 가져오기는 새 ID를 발급하고 사용자 보관함에 추가한다.

## 기본 컬렉션

20개 분류, 총 171개다. 각 분류는 8개 이상이다. Jewelry 10개, Cinematic 10개, Game Effects 15개와 각 8개인 Basic, Natural, Sky, Ocean, Sunset, Neon, Cyberpunk, Metallic, Gold & Silver, Pastel, Monochrome, Abstract, Glass, Architecture, Luxury, Space, Fire & Ice를 포함한다.

금속과 보석은 좁은 하이라이트, 반사 축과 명암 전환으로 구성된다. 3D 광원이나 물리 재질 계산은 제공하지 않는다. 모든 견본을 64×36 RGBA로 렌더링해 중복 버퍼가 없는지 검사한다.
