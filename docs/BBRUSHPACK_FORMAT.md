# BARA Brush Pack · .bbrushpack v1

[단일 형식](BBRUSH_FORMAT.md)의 필수 메타데이터, UTF-8 JSON, ID와 시간, RGBA8 저장 순서, 프리셋 설정과 호환성 규칙을 그대로 사용한다.

| 파일                    | 규칙                                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| manifest.json           | 필수. format은 `BARA Brush Pack`, schemaVersion 1, application과 버전, requiredFeatures, 이름, 설명, 버전, 작성자, 라이선스, ID, 생성·수정 시각, brushes와 assets. brushes는 1~2048개 고유 ID를 순서대로 담는다. 선택 필드 backup은 전체 백업을 나타낸다. |
| categories.json         | 필수. 카테고리 및 부모, 최대 512개.                                                                                                                                                                                                                       |
| library.json            | 필수. favorites, recent 최대 30개, order, view, size, packs. 기존 팩 메타데이터와 분류를 복원한다.                                                                                                                                                        |
| brushes/&lt;id&gt;.json | ID마다 하나씩 필수. 설정, 다이내믹, 필압, 재질, 원본 종류, 태그와 참조를 포함한다.                                                                                                                                                                        |
| assets/&lt;id&gt;.rgba  | 참조된 바이너리만 최대 2048개. 동일 ID는 한 번만 저장한다.                                                                                                                                                                                                |
| preview.png             | 선택. 첫 브러시의 대표 이미지. 각 카드 미리보기는 엔진이 생성한다.                                                                                                                                                                                        |

알 수 없는 스키마와 기능, 중복, 경로 이동, CRC, 크기, 빈 알파, 이미지 바이트 수와 참조 불일치를 검사한다. 압축 및 해제 각각 192 MiB, 파일 수 4~4099, 이미지 변당 최대 4096이다. 카탈로그 최종 한도는 기본 포함 2048개다.

## 가져오기

미리보기에서 중복과 추가 카테고리를 확인한다. 전체 백업은 기본적으로 중복을 건너뛴다. 일반 가져오기는 두 항목을 모두 유지하고 이름 충돌 시 번호를 붙인다. 사본 모드는 새 ID를 부여한다. 바꾸기는 기존 사용자 브러시에만 적용한다. 새 카테고리로 복원할 수도 있다. 에셋 ID를 일괄 재매핑하고 새 참조와 카탈로그를 같은 IndexedDB 트랜잭션에 쓴다. 실패하면 변경을 반영하지 않는다. 기존 라이브러리 전체를 지우는 기능은 없다.

## 최소 생성 예제와 검증

```ts
import { blank, meta } from './engines/library/definition'
import { initial } from './engines/library/catalog'
import { encode, decode, merge } from './engines/library/archive'

const list = [blank('Leaf'), blank('Line')]
list[0]!.material.shape = 'leaf'
const bytes = await encode(initial(), list, meta('Study'), false, async () => {
  throw Error('unexpected asset')
})
const bundle = await decode(new Uint8Array(bytes).buffer, false)
const copy = merge(initial(), bundle, 'both')
if (copy.data.items.length !== initial().items.length + 2) throw Error('mismatch')
```

`pnpm test:e2e library-load`는 공통 팁·질감·보조 팁이 있는 5개와 전체 54개를 각각 별도 저장소에 복원한다. 같은 경로, 필압, 시드 1022로 만든 RGBA와 프리셋 필드 및 에셋 바이트를 비교한다. 수동 검증은 Ctrl로 여러 개 선택 → 내보내기 → 새 프로필로 가져오기 → 저장 → 재실행 순서다. 손상 시 원래 목록을 유지하는지도 확인한다.
