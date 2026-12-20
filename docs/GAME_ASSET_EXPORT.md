# BARA ENGINE 에셋 교환 제안 0.1.0

File → Export → BARA ENGINE Assets에서 소스를 선택하고 종류, 크기, 색상 의도, 2의 거듭제곱, 정사각형 여백, 픽셀 아트 필터를 설정한다. 패키지에 추가를 반복하면 크기와 용도가 다른 항목을 같은 ZIP에 담을 수 있다.

- GameAssets/manifest.json은 format, version, assets 배열로 구성된다. 식별자는 org.bara-canvas.asset-proposal이다.
- 각 항목에는 id, name, path, type, width, height, format, alpha, colorSpaceIntent, sourceLayerId, exportSettings가 있다. path는 manifest.json 기준 상대 경로다. 합성 이미지의 sourceLayerId는 null이다.
- textures/는 색상·배경·높이·노멀·거칠기·금속성·알파 용도, sprites/는 스프라이트, ui/는 UI와 아이콘을 담는다. PNG·WebP·TGA의 헤더에서 기록 크기와 알파 채널 여부를 얻는다. 픽셀 아트는 최근접 필터를 사용한다.
- 데이터 용도와 색상 의도는 설명용이다. 물리 맵 생성과 리니어 색상 변환은 하지 않는다.

로컬 BARA ENGINE의 src/textures/images.ts를 읽어 PNG·JPEG, 한 변 4096px, 파일당 16 MiB 제한을 확인했다. 이 버전의 엔진용으로는 범위 안의 개별 PNG를 권장한다. ZIP 일괄 가져오기나 manifest 소비는 검증되지 않았다. 1024·256·128·64 정사각형 파일과 상대 경로, 실제 채널, JSON 필드를 브라우저 자동 검사했다.
