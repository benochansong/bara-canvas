# 브라우저 호환성 · 1.0.0-alpha

Windows 11에서 설치된 Chrome·Edge 채널과 Playwright 브라우저를 각각 독립 프로필로 실행했다. 압축 해제한 app을 127.0.0.1에 바인딩하고 1366×768 헤드리스 창으로 검사했다.

| 브라우저                      | 버전           | 핵심 경로 | 저장 선택기 노출 | OffscreenCanvas | 최근 항목·복구 |
| ----------------------------- | -------------- | --------- | ---------------- | --------------- | -------------- |
| Google Chrome                 | 159.0.8154.112 | PASS      | 예               | 예              | PASS           |
| Microsoft Edge                | 159.0.4402.72  | PASS      | 예               | 예              | PASS           |
| Playwright Chromium           | 161.0.8219.4   | PASS      | 예               | 예              | PASS           |
| Playwright Firefox            | 162.0.1        | PASS      | 아니요           | 예              | PASS           |
| Playwright WebKit for Windows | 27.2           | PASS      | 아니요           | 아니요          | PASS           |

각 행에서 시작, 신규 문서, 투명 PNG, 휠·포인터·이동·복제·Undo/Redo, 90도 회전, Crop 활성화 및 취소, .bcanvas 다운로드와 재열기, PNG 및 JPEG 파일 헤더, IndexedDB 최근 항목, 리사이즈 후 자동 저장과 재시작 복구를 검사했다. 5개 모두 페이지 예외, 콘솔 오류, 4xx 이상 응답과 외부 HTTP 요청이 없었다. 실제 Crop 적용 및 상세 픽셀 검사는 Chrome 종합 회귀에 포함했다.

직접 저장 선택기 노출을 먼저 확인한 다음, 브라우저 공통 경로는 선택기를 비활성화해 파일 입력과 다운로드로 검증했다. 네이티브 파일 대화상자의 사용자 승인과 덮어쓰기는 직접 조작하지 않았다. Chrome 테스트에서 저장 어댑터의 취소·실패·성공과 저장 중 변경을 별도 모의했다.

다섯 환경 모두 Clipboard read와 Fullscreen API를 노출했다. 권한 승인과 OS 연동 전체 검증은 NOT RUN이다. Chrome의 붙여넣기 이벤트, 메뉴 접근, IME 차단과 레이아웃은 별도 자동 검사했다. WebKit의 일반 캔버스·바이트 배열 대체 경로는 CPU와 메모리를 더 쓸 수 있다. 실기기 Safari, 모바일, macOS, Linux 및 Chrome 외 환경의 전체 고급 코덱 조합은 NOT TESTED다.
