# Smart Filters

필터 하나는 id, type, enabled, amount, opacity, blendMode, revision과 version을 가진다. 배열 순서대로 실행한다. 최대 32개이며 UUID가 겹치면 파일을 거부한다. Brightness, Contrast, Grayscale, Invert는 기존 콘텐츠 효과 엔진을 사용한다. Gaussian Blur는 원본 픽셀 반경으로 프리멀티플라이한 색과 알파를 따로 처리하고 복원한다. 반경 12를 넘으면 세 번의 박스 블러로 근사한다. 스트립에 앞뒤 여유 영역을 붙인다.

개별 투명도·혼합, 복제, 이동, 비활성화, 삭제와 기본값 복원을 제공한다. 임시 스택은 적용할 때까지 실제 문서와 분리한다. 일반 콘텐츠 효과보다 먼저 적용한다. 출력 영역은 원본 경계다. 개별 필터 마스크와 별도 GPU 처리 경로는 미지원이다.

실측 환경과 시간, 메모리는 [016 검증 보고서](PHASE_016_REPORT.md)에 기록했다. 전체 프로세스 메모리와 리소스별 GPU 사용량은 측정하지 않았다.
