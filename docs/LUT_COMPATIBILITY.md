# 외부 호환성 검사

[OpenColorIO의 CUBE 처리](https://raw.githubusercontent.com/AcademySoftwareFoundation/OpenColorIO/main/src/OpenColorIO/fileformats/FileFormatIridasCube.cpp)와 [3DL 처리](https://raw.githubusercontent.com/AcademySoftwareFoundation/OpenColorIO/main/src/OpenColorIO/fileformats/FileFormat3DL.cpp)를 참고했다. 적용한 하위 형식은 [파일 형식 표](LUT_FILE_FORMATS.md)에 있다. 실제 호환성 검사는 임시 환경에 분리한 Three.js 0.180.0의 FloatType 로더로 수행했다. 앱에는 이 패키지가 필요하지 않다.

- LUTCubeLoader에서 기본 도메인의 17·33·65격자 항등과 R/B 교환을 읽었다. 모든 격자의 Float32 RGB 최대 오차는 0이다. 33격자 Ancient Dawn 출력은 9.32 × 10⁻¹⁰ 미만이었다. BARA 자체 시험은 수기로 작성한 비대칭 구간 CUBE와 외부 범위 값, 지수 표기 및 재출력 픽셀 비교를 포함한다.
- LUT3dlLoader에서 12격자 12비트 R/B 교환 표의 최대 오차는 0.000311이었다. 기본 17격자에서 0~1023을 정수로 반올림하면 간격 63과 64가 혼재하여 이 로더가 거부한다. Files → 3dl에서 정수 등간격 격자를 선택하면 0~1008, 간격 63이며 최대 오차 0.000244141로 읽혔다. 로더가 최대 코드를 해석하는 방식과 정수 양자화 차이가 남는다.
- .spi1d와 .spi3d는 자체 입출력 검증만 수행했다. 다른 편집 프로그램, 카메라, 음수 도메인을 사용하는 외부 프로그램과 결합 CUBE의 상호운용성은 미검증이다. .lut, .csp, .mga는 지원하지 않는다.
