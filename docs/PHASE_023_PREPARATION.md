# PHASE 023 준비 · FOUNDATION ONLY

src/engines/lasso/magnetic.ts에 EdgeMapProvider, EdgeCostFunction, MagneticPathSolver, MagneticAnchorManager, MagneticPreviewRenderer의 타입 계약을 정의했다. 경계 자료는 문서 범위와 기울기 크기·방향, 대비의 Float32Array를 반환하도록 되어 있다. 두 앵커 사이 탐색 입력에는 관심 영역과 반경, 비용 함수, 취소 신호가 있다. 출력 경로는 수동 올가미와 같은 점 타입을 사용한다.

023에서 경계 추출과 탐색, 수동 앵커 수정 및 캐시 무효화가 필요하다. 해당 알고리즘과 사용자 도구는 미구현이다. 현재 올가미는 색상 경계를 추적하지 않는다. 향후 점을 추가하면 기존 좌표 변환, 임시 이력, 경로 닫기, 정밀 래스터화, 선택 연산과 저장을 재사용할 수 있다.

[검증 시나리오, 측정값과 제한](PHASE_022_REPORT.md)
