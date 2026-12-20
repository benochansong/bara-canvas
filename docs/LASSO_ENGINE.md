# 수동 올가미 구조

경로와 마스크의 소유 시점을 분리한다. 워크스페이스의 lasso 도구를 선택하면 해당 탭의 세션을 키로 Overlay가 마운트된다. src/engines/lasso/input.ts는 입력을, draw.ts는 경로 표시를 담당한다. 좌표는 문서 픽셀이다. 화면 표시 때만 뷰와 기기 픽셀 비율을 적용한다. 점 이동 중에는 경로의 임시 사본만 표시한다. 벡터 선과 채움은 한 프레임에 한 번만 갱신한다. Q를 누른 뒤에는 마지막 점이나 옵션 변경으로부터 180ms가 지나면 원래 해상도의 합성 마스크를 계산한다. 그리는 도중의 채움은 후보 모양만 나타낸다.

stores/lasso.ts에 옵션과 작성 상태, services/lasso.ts에 편집과 확정 명령을 둔다. freehand, polygon, hybrid 입력은 하나의 경로로 모인다. 적용 전의 추가, 편집, 구간 단위 입력, 닫기와 다시 열기는 로컬 이력을 쓴다. 최대 128단계와 과거 점 참조 50만 개를 기준으로 오래된 기록을 버린다. 원본과 비교하거나 초기화할 때의 기준은 최초로 닫은 경로 또는 불러온 경로다.

확정 시 마스크가 같으면 새 명령을 만들지 않는다. 새 값이 생기면 021의 apply를 통해 합성 결과를 한 번만 발행한다. 저장 경로를 추가·변경하는 일은 별도 문서 명령이다. 원본 레이어와 편집 이력은 경로만 그리는 동안 유지된다. 마스크에서 경로를 추정해 복원하지 않는다.

- [자유곡선](FREEHAND_LASSO.md), [다각형](POLYGONAL_LASSO.md), [혼합](HYBRID_LASSO.md)
- [입력 상태](LASSO_INPUT_SYSTEM.md), [보정](PATH_SMOOTHING.md), [픽셀 변환](PATH_RASTERIZATION.md)
- [파일과 경로 편집](SELECTION_PATH.md), [성능 측정](LASSO_PERFORMANCE.md), [023 준비](PHASE_023_PREPARATION.md)

[검증 시나리오, 측정값과 제한](PHASE_022_REPORT.md)
