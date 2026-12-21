# BARA Brush · .bbrush v1

## 구조

ZIP 내부의 경로는 대소문자를 구분한다. JSON은 UTF-8이다. 프로젝트 파일과 브러시 파일의 경로 규칙은 분리했다.

| 경로                   | 내용                                                                                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| manifest.json          | 필수. format은 `BARA Brush`, schemaVersion은 1, application은 `BARA CANVAS`. applicationVersion, requiredFeatures `["rgba8"]`, id, name, description, author, version, license, createdAt, updatedAt, brushes, assets를 포함한다. brushes의 유일한 값이 brushId다. backup은 선택 불리언이다. |
| brush.json             | 필수. 아래 프리셋 구조.                                                                                                                                                                                                                                                                      |
| categories.json        | 필수. id, name과 선택 parent, ko로 구성된 분류 배열. 부모까지 포함한다.                                                                                                                                                                                                                      |
| library.json           | 필수. favorites, recent, order, view, size, packs. 목록은 비어도 된다.                                                                                                                                                                                                                       |
| assets/&lt;id&gt;.rgba | 참조하면 필수. 고유 ID당 한 번 저장한다.                                                                                                                                                                                                                                                     |
| preview.png            | 선택. 대표 미리보기다. 실제 가져오기 화면은 검증된 데이터로 다시 그린다.                                                                                                                                                                                                                     |

## 프리셋과 픽셀

[definition.ts](../src/engines/library/definition.ts)의 definition이 기준이다. id, schemaVersion 1, name, description, author, category, tags, createdAt, updatedAt, source, type, tool, assets, settings, dynamics, pressure, material, useCurve, previewSeed, builtIn, revision을 포함한다. ko, pack은 선택이다. 시간은 Unix 밀리초다. settings는 지름, 불투명도, 흐름, 간격, 혼합과 도구 설정, dynamics는 축과 보정, pressure는 곡선과 수치 설정이다. 장치 식별자와 입력 기록은 없다. useCurve가 참이면 곡선 종류와 제어점을 적용한다. 장치 보정은 현재 장치 설정을 유지한다.

material은 shape, preserve, nearest, single, flip, scale, rotation과 texture, pattern, dual, scatter, colors를 포함한다. assets의 tip, secondary, texture, pattern은 선택 참조다. custom을 고르면 해당 참조가 필수다. 원본 파일 경로를 기록하지 않는다.

manifest의 각 에셋은 id, width, height, revision, byteLength를 가진다. 헤더 없이 왼쪽 위부터 행 순서로 저장한 비선형 sRGB의 비연관 RGBA 8비트 4채널이다. PNG 왕복에서 낮은 알파의 색상 반올림을 피하고 크기를 정확히 제한하기 위해 이 방식을 사용한다. 도형과 절차적 질감은 종류와 매개변수로 재생성한다.

## 호환성과 검증

v1과 지원 기능만 허용한다. 미래 버전은 명시적 변환기를 추가하기 전까지 거부한다. ID는 영숫자, 밑줄, 하이픈 1~64자이며 예약 키를 거부한다. 잘못된 경로, CRC, 필수 값 누락, 알 수 없는 필수 기능, 중복 ID, 참조 누락, 순환 부모, 빈 알파, 범위 오류, 추가 파일을 거부한다. 각 변은 1~4096, 바이트 수는 너비 × 높이 × 4다. ZIP 및 해제 합계 각각 192 MiB 이내, 엔트리는 4~4099개다. 스크립트나 원격 URL을 불러오지 않는다. 대표 PNG는 시그니처를 검사하고 렌더링에 쓰지 않는다.

## 최소 생성 예제와 검증

프로젝트 내부 TypeScript에서 기본 원형 팁 1개를 메모리에서 왕복한다. 경로는 src 기준이다.

```ts
import { blank, meta } from './engines/library/definition'
import { initial } from './engines/library/catalog'
import { encode, decode } from './engines/library/archive'

const b = blank('Ink')
const bytes = await encode(initial(), [b], meta('Ink'), true, async () => {
  throw Error('unexpected asset')
})
const copy = await decode(new Uint8Array(bytes).buffer, true)
if (copy.items[0]?.id !== b.id) throw Error('mismatch')
```

`pnpm test src/tests/library.test.ts`로 참조와 손상 파일 검사를 실행한다. Chrome에서는 브러시 한 개를 선택해 내보낸 뒤 다른 프로필의 가져오기 화면에서 에셋과 이름을 확인하고 적용한다. 재시작 후 같은 도장 모양을 확인한다. 자동 검증은 e2e/library-ui.spec.ts에 있다.
