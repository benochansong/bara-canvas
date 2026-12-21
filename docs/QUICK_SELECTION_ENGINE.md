# 빠른 선택 엔진

W 그룹에서 Shift+W로 빠른 선택에 들어간다. 포인터 입력은 workspace/quick/Overlay, 문서 요청과 히스토리는 services/quick, 분석은 engines/quick/engine의 createQuick이 담당한다. 기본적으로 붓을 놓으면 한 번만 확정한다. 연속 입력은 순차 처리한다. 미리 보기 모드에서는 Enter 또는 다음 붓질로 확정한다. Esc는 대기열과 계산을 버리고 원본 선택으로 돌아간다.

- [브러시](SELECTION_BRUSH.md)와 [부호 있는 시드](SEED_MASK_SYSTEM.md)
- [특징 추출](IMAGE_FEATURE_EXTRACTION.md), [질감](TEXTURE_ANALYSIS.md), [연결 영역](REGION_GROWING.md)
- [슈퍼픽셀](SUPERPIXEL_SEGMENTATION.md)과 [그래프 컷](GRAPH_CUT_REFINEMENT.md)
- [보정](SELECTION_AUTO_ENHANCE.md), [측정 범위](QUICK_SELECTION_PERFORMANCE.md), [검증](PHASE_025_REPORT.md)

원본 픽셀은 023의 합성기에서 읽고 024의 요청 ID와 취소 프로토콜을 사용한다. 현재 레이어, 그룹, 전체 또는 렌더링 결과를 선택할 수 있다. 021 마스크와 이름 붙인 선택이 복사, 변형, 복구의 기준이다. 의미론적 물체 분류 모델은 사용하지 않는다.
