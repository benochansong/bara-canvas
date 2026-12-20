# Coordinates and view navigation

Document coordinates measure source pixels from the document's top left. Viewport coordinates measure CSS pixels from the editor's canvas origin. Client coordinates include the element's position and CSS scaling. screenToViewport subtracts the bounding rectangle origin and multiplies by the logical area divided by the displayed size. Canvas backing coordinates are viewport coordinates multiplied by DPR once. They are also the device-pixel coordinates used by the rasterizer.

At 100%, one document pixel occupies one CSS pixel. A 2× display uses two backing pixels along each axis. ResizeObserver and the resolution media query refresh the backing store and automatic fit. Actual size and fit center the document. Center Document keeps the current scale. Reset View restores centered automatic fit.

For document size D, viewport size V, zoom z and pan P, the top left is (V − zD)/2 + P. Project a point by multiplying it by z and adding that origin. Subtract the origin and divide by z to invert. For zoom factor k around viewport point A, new pan equals kP + (A − V/2)(1 − k). Pan is limited to keep a strip of up to 24 CSS pixels reachable. Bounds take priority at a navigation limit.

The model keeps floating point precision. The renderer snaps integer device magnification to device pixels. The preview fit uses the actual panel scale, even below the editor's 1% minimum. New interactive zoom is limited to 1–3200%. The 1.0.0 file reader still accepts 6400% workspaces created by older versions. Zoom, pan, display preferences and selection do not add edits.

# 좌표계와 정밀도

브라우저의 clientX, clientY에서 시작한다. 실제 캔버스 사각형의 왼쪽과 위를 빼고 논리 뷰포트 크기와 사각형 크기의 비율을 곱한다. 뷰포트 좌표에서 문서 표시 원점을 뺀 뒤 확대율로 나누면 문서 px다. 표시 원점은 중앙 정렬 위치와 CSS px 단위의 이동량을 더한 값이다.

- src/engines/render/coordinates.ts의 screenToViewport, documentPoint, screenPoint, screenToDocument, documentToScreen을 공유한다.
- src/engines/precision/math.ts에서 viewportToScreen, viewportToDocument, documentToViewport로 역방향도 제공한다.
- documentToLayer와 layerToDocument는 기존 3×3 변환과 역행렬을 쓴다. documentToRuler와 rulerToDocument는 사용자 원점을 빼고 더한다.
- 문서에 저장하는 수는 배정밀도다. 화면 라벨과 숫자 입력의 자릿수 제한은 표시 단계에 적용한다. 레이어와 안내선의 위치는 별도다.
- DPR은 출력 버퍼 크기와 2D 컨텍스트에 한 번 반영한다. 화면 포인터와 스냅 허용 거리에는 곱하지 않는다.

창 크기와 DPR을 바꾸면 ResizeObserver와 미디어 쿼리가 표면을 갱신한다. 닫을 때 포인터 캡처와 프레임 요청을 해제한다.

[검증 시나리오, 측정값과 제한](PHASE_018_REPORT.md)
