# PHASE 015 · 1.5.0-alpha · 입체 효과

## 1–4 기반과 구현

014에서 확인한 183개 단위 테스트와 94개 브라우저 검사를 기준으로 삼았다. 기존 오버레이와 분리해 src/engines/styles에 masks, shading, professional, queue, preview.worker를 추가했다. renderer, render/compositor와 regions, workspace/panels/styles의 편집기·프리셋·효과 목록을 확장했다. 원본 바이트를 수정하지 않는다.

| 효과                                    | 판정     | 검증 범위                                           |
| --------------------------------------- | -------- | --------------------------------------------------- |
| [획](STROKE_ENGINE.md)                  | COMPLETE | 내부·외부·중앙, 다중 획, 색상·그라데이션·패턴       |
| [그림자](SHADOW_ENGINE.md)              | COMPLETE | 각도와 거리, 확장, 녹아웃, Shift 드래그, 취소       |
| 내부 그림자                             | COMPLETE | 수축, 반전 마스크, 내부 알파 제한                   |
| [외부 광선](GLOW_ENGINE.md)             | COMPLETE | 블러와 거리장, 그라데이션, 채우기 0, 검정·투명 배경 |
| 내부 광선                               | COMPLETE | 중앙·경계 차이 및 외부 누출 방지                    |
| [경사와 엠보스](BEVEL_EMBOSS_ENGINE.md) | COMPLETE | 5개 유형 × 3개 기법 출력 구분, 깊이, 텍스처, 광택   |
| 새틴                                    | COMPLETE | 양방향 차이, 블러, 반전, 내부 알파 보존             |

## 5–7 합성 및 프리셋

부호 있는 유클리드 거리장은 안쪽이 음수다. 반경 12 이하는 분리형 가우시안, 큰 반경은 세 번의 박스 근사로 계산한다. 높이 기울기를 법선으로 바꾸고 문서 또는 개별 조명의 확산·반사 응답을 계산한다. [윤곽선](CONTOUR_EDITOR.md)은 지점, 보간과 반전을 지원한다. [조명](LIGHTING_SYSTEM.md)은 탭 미리보기에서 확인 후 확정한다.

[40종 결과 이미지](STYLE_ATLAS.png) · [합성 순서](ADVANCED_LAYER_EFFECTS.md)

- **Metal** · Royal Gold, Polished Silver, Chrome, Rose Gold, Bronze, Titanium, Dark Steel, Brushed Aluminum
- **Neon** · Neon Cyan, Neon Purple, Neon Pink, Electric Blue, Toxic Green, Fire Orange, Laser Red, Aurora Light
- **Gemstone** · Diamond Crystal, Ruby, Sapphire, Emerald, Amethyst, Black Onyx
- **Game UI** · RPG Gold Button, Sci-Fi Interface, Cyber Panel, Fantasy Frame, Energy Shield, Warning Indicator, Ice Magic, Fire Magic
- **Material** · Soft Plastic, Glossy Plastic, Frosted Glass, Dark Leather, Carbon Fiber, Carved Stone
- **Professional** · Soft Shadow, Floating Card, Pressed Button, Deep Emboss

## 8–12 검증과 제한

- pnpm lint, test 211/211, build와 타입 검사, qa:audit(모듈 171, 순환 0), package:web 통과. Chrome Playwright 전체 96/96 통과(5.9분). 압축 해제한 빌드에서 Chrome·Edge·Chromium·Firefox·WebKit의 공통 편집·저장·출력 검사가 통과했다.
- 002·008 파일을 열고 60개 썸네일의 실제 픽셀, 네 해상도의 윤곽선과 버튼 위치, Sapphire 적용, AVIF·WebP·PSD 출력 및 재열기를 확인했다. 링과 사각형 표본에서 조명·광택, 프리셋 차이, 네온, 해제와 복원, 원본과 결과의 분리, PNG, 프로젝트 재열기와 타일 연속성을 검사했다. 모든 디자인 시나리오의 도형별·기법별 전체 조합 검사는 NOT RUN.
- [성능표](EFFECT_PERFORMANCE.md)의 8K 값은 256×192 가시 영역을 잰 값이다. 664×192 PNG 62.1ms, 최대 이음새 오차 0, 종료 후 마스크 캐시 0바이트. 별도 워커는 미리보기 표본에 사용한다. 문서 전체 워커화는 PARTIAL.
- 현재 패턴과 같은 이름의 비활성 옵션 때문에 선택할 수 없던 문제를 고치고, 금속 표면의 작은 단차를 완화했다. 대형 효과의 마스크는 축소 샘플링하며 효과 혼합은 레이어 내부에서 수행한다. PSD는 평면화한다. 외부 프로그램의 독자적 효과와 완전한 일치는 보장하지 않는다.

## 13–15 실행 및 다음 단계

pnpm dev로 실행하고 투명 이미지를 연다. 레이어 스타일의 Metal 범주에서 Royal Gold를 선택한다. 경사와 엠보스에서 광택 곡선을 편집하고 그림자 효과에서 드래그와 Shift를 시험한다. 칠 0, 전체 불투명도 0을 차례로 비교하고 확인 후 실행 취소와 재실행을 검증한다. 016에서는 이 외형을 공유 원본의 개별 인스턴스에 연결한다.
