# 001–019 구현 및 검증표

기능별로 이 버전에서 지원하는 범위를 평가한다. 경로는 src 아래, 검사는 e2e 아래 spec.ts 이름이다. COMPLETE는 해당 행에 명시한 범위다. 우선순위는 수정 전 또는 남은 제약의 영향이다. 조건부 동작은 문서와 레이어 상태, 쓰기 권한을 전제로 한다.

| Phase Number | Feature Name       | Source Files                                         | UI Entry Point         | Implementation Status | Test Status                          | Known Issues                | Priority | Required Fix       | Final Verification           |
| ------------ | ------------------ | ---------------------------------------------------- | ---------------------- | --------------------- | ------------------------------------ | --------------------------- | -------- | ------------------ | ---------------------------- |
| 001          | 시작·언어          | app/App.tsx i18n/messages.ts                         | 시작 화면·설정         | COMPLETE              | PASS alpha / milestone-display       | 실기기 DPI 미확인           | P2       | 장비 확인          | 영·한, 7개 화면, 4배율       |
| 002          | 프로젝트·문서      | services/lifecycle.ts engines/file/project/io.ts     | 파일                   | COMPLETE              | PASS projects / milestone-recovery   | 기기 손상 미확인            | P2       | 전원 장애 실험     | 탭 10개, 조작 파일 거부      |
| 002          | 로컬 복구          | services/autosave.ts services/storage/               | 시작 복구              | COMPLETE              | PASS milestone-recovery              | 부모 저장 전 백업 정리 위험 | P0       | 수정함             | 할당량 실패와 손상 행 격리   |
| 003          | 타일·배율·합성     | engines/render/                                      | 캔버스·보기            | COMPLETE              | PASS render / advanced-pixels        | 소스 경로에 따른 반올림     | P1       | 수정함             | 서로 다른 비트맵 경로 재검사 |
| 003          | GPU 전용 구현      | engines/render/types.ts                              | 진단                   | FOUNDATION ONLY       | NOT RUN                              | Canvas 2D만 제공            | P2       | 추후 백엔드        | 인터페이스만 확인            |
| 004          | 레이어·그룹        | core/layer/ workspace/panels/                        | 레이어                 | COMPLETE              | PASS layers / layer-load             | 대형 목록 부하              | P2       | 지속 계측          | 중첩·잠금·삭제·복원          |
| 005          | 이력과 스냅샷      | core/history/ services/history.ts                    | 편집·기록              | COMPLETE              | PASS history / history-load          | 자원 예산에 따른 한도       | P2       | 장시간 측정        | 분기와 redo                  |
| 006          | 작업 영역          | workspace/layout/                                    | 창                     | COMPLETE              | PASS workspace                       | 다중 모니터 미검증          | P2       | 실기기 확인        | 도킹·복구                    |
| 007          | 이동·변형          | engines/transform/                                   | 이동·편집              | COMPLETE              | PASS transform                       | 고품질 투영 비용            | P2       | 추후 비동기화      | 반복·취소·원근               |
| 008          | 크기·자르기        | engines/image/                                       | 이미지·자르기          | COMPLETE              | PASS image / image-load              | 8K 메모리                   | P2       | 장비별 검증        | 배율·PPI·회전                |
| 009          | 이미지 입출력      | engines/file/                                        | 파일 가져오기·내보내기 | COMPLETE              | PASS files / codecs / metadata       | 코덱별 한도                 | P2       | 범위 명시          | 재디코딩                     |
| 009          | PSD 호환           | engines/file/psd.ts                                  | PSD                    | PARTIAL               | PASS advanced-pixels                 | 고급 기능 평면화            | P2       | 가변 구조 확장     | 대체 합성 확인               |
| 010          | 편집 흐름          | services/resources.ts                                | 도움말·편집            | COMPLETE              | PASS alpha-flows                     | 장시간 힙 미확인            | P2       | 추적               | 50회 반복                    |
| 011          | 비파괴 효과·컴프   | services/advanced.ts                                 | 속성·레이어 컴프       | COMPLETE              | PASS advanced / advanced-pixels      | 래스터화 비용               | P2       | 계측               | 분리 미리보기·재개방         |
| 012          | 연결·클리핑        | services/relationships.ts engines/render/clipping.ts | 레이어                 | COMPLETE              | PASS relationship-pixels             | 그룹 제약                   | P2       | 호환 범위 명시     | 반투명 및 고립 그룹          |
| 013          | 27 모드·Blend If   | engines/blend/                                       | 혼합 옵션              | COMPLETE              | PASS blend-pixels / blend-ui         | CPU 비용                    | P2       | 블록 건너뛰기 적용 | 투명도·채널                  |
| 014          | 오버레이·프리셋    | engines/styles/                                      | 레이어 스타일          | COMPLETE              | PASS style-editor / style-pixels     | 패턴 해상도 제한            | P2       | 범위 명시          | 저장 및 출력                 |
| 015          | 광원·그림자·재질   | engines/styles/renderer.ts                           | 효과                   | COMPLETE              | PASS shading                         | 넓은 효과 근사              | P2       | 후속 정밀화        | 40개 프리셋·경계             |
| 016          | 포함된 스마트 원본 | services/smart.ts engines/smart/                     | 레이어·에셋            | COMPLETE              | PASS smart-engine / smart-ui         | 중첩 백업 위험              | P0       | 수정함             | 공유 50개 원본 교체          |
| 016          | 외부 링크          | services/smartFiles.ts                               | 연결 파일              | PARTIAL               | PASS smart-ui                        | 외장 드라이브 NOT RUN       | P2       | 기기 시험          | 모의 권한·대체 이미지        |
| 017          | 복제·배열·반복     | engines/clipboard/                                   | 편집                   | COMPLETE              | PASS clipboard-engine                | 선택은 기하 마스크          | P2       | 021 확장           | 문서 간 복제                 |
| 017          | OS 클립보드        | services/clipboard.ts                                | 편집                   | PARTIAL               | PASS clipboard-ui                    | 타 앱 교환 NOT RUN          | P2       | 권한 실기기 확인   | 모의 실패와 대체             |
| 018          | 눈금자·치수·축척   | engines/precision/                                   | 보기·측정              | COMPLETE              | PASS precision-ui / precision-engine | 실물 인쇄 미확인            | P2       | 출력물 확인        | A3 1대100                    |
| 019          | 정렬·배분·스냅     | engines/alignment/                                   | 정렬·이동              | COMPLETE              | PASS alignment-engine / alignment-ui | 5천은 모의 공간 데이터      | P2       | 다양한 소스 부하   | 그리드·간격·안내선           |

## 조작 범위

상단 메뉴와 도구 모음, 레이어 우클릭, 속성·기록·내비게이터·안내선·정렬·에셋 패널, 스타일, 상태 표시줄과 대화상자는 위 흐름에서 검사했다. 파일·도구 명령은 문서 상태에 따라 조건부로 작동한다. 메뉴와 단축키로 중복 진입 가능한 명령이 있다. 후속 단계 전용 도구는 비활성으로 유지한다. 개별 버튼 전체 수동 실행과 모든 키보드 배열은 NOT RUN이다.

[검증 시나리오, 측정값과 제한](PHASE_020_REPORT.md)
