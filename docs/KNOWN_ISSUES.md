# BARA CANVAS 5.9.0-alpha · Known limitations

## 059 · Scope Studio

SDR 8비트 합성 결과를 사용한다. 축소 분석은 극값을 놓칠 수 있다. 중요한 임계값은 Full로 재확인한다. 대형 문서 전체 검사에는 시간이 걸린다. Inspector의 샘플과 색차는 미리보기 해상도다. 스냅샷은 세션 내 보관한다. [검증](SCOPE_VALIDATION.md)을 참조한다.

## 058 · LUT Studio

문서 합성은 RGBA8이고 HALD PNG도 8비트로 제한된다. GPU 미리보기는 일반 혼합과 Clamp를 사용한 셰이퍼 없는 단일 3D sRGB 단계에 적용한다. 스택의 마스크는 조정 레이어에 적용한다. 일부 전문 용어와 효과명은 영문이며 외부 형식마다 지원하는 변형이 다르다. 3DL 로더가 격자 간격을 거부하면 정수 등간격 출력을 사용한다. [파일 호환성](LUT_COMPATIBILITY.md)과 [058 보고서](PHASE_058_REPORT.md)를 참조한다.

## 057 · Color Studio

정지 이미지와 가져온 단일 프레임 전용이다. 기존 8비트 문서의 합성 입력과 별도 레이어 출력에서 양자화된다. 최종 혼합·그룹 격리 결과는 문서에서 확인한다. 복잡한 보정의 실시간 프레임 목표와 장기 메모리 검증이 남았다. 참고 갤러리는 세션 한정이며 매칭 통계만 저장된다. [세부 한계](PHASE_057_REPORT.md)를 참조한다.

## 056 · Theme Studio

편집 가능한 텍스트 런, 독립 벡터 채우기와 아트보드는 없다. 테마 외부에서 레이어 구조를 바꾸면 일부 연결에 재지정이 필요하다. 그라디언트 비교는 축소 표본을 사용한다. 복잡한 합성과 대규모 문서의 프레임 속도는 보장하지 않는다. 외부 파일은 [검증 범위](THEME_FILE_FORMATS.md)를 확인한다.

## 055 · Gradient Editor

- The editor uses a dedicated canvas with its own zoom. It does not overlay the main viewport. Some specialist labels remain in English.
- Fills store editable definitions plus pixel caches. Document anchoring controls sampling within the transformed extent. Pixel edits use Rasterize. Arbitrary transforms and resize can resample an existing cache.
- Mesh editing uses numerical fold detection. Final rendering is CPU based. The preview can differ at fine edges. Freeform paths have two color endpoints. Path stroke uses a snapshot of the first vector mask subpath.
- RGB8 output, 8192 px canvas side limit. Larger measurements exercise the streaming renderer. Error diffusion requires sequential rows. Blue noise is approximated.
- CSS, SVG and GGR exchange subsets are documented in [formats](GRADIENT_FILE_FORMATS.md). GRD remains unsupported. For exact edits use the native files.

## 054 · Image Color Analyzer

- 표본 기반 비중은 추정치이며 작은 도형과 드문 색이 누락될 수 있다. 32,768 고유색을 넘으면 군집 입력을 압축한다. 지도는 원본에 거리를 다시 적용하므로 군집 배정 비율과 항상 같지는 않다.
- 기존 문서·파일 한도와 sRGB8 디코딩, 애니메이션 첫 프레임 제한이 있다. 선형 평균이나 지각 공간 변환은 디코딩 이후에 수행한다. 자동 재질·객체 식별과 물리적 색온도 추정은 없다.
- 16건 기록과 목록, 5건 상세 미리보기, 64색 라이브러리 비교, 16색 Harmony 전달 한도가 있다. 저장된 요약에는 원본 파일과 이미지가 없어 지도와 편집에는 다시 분석해야 한다.
- 선택 또는 마스크 생성은 유효한 문서 결과에서만 가능하다. 기존 효과 밖의 텍스트와 벡터 색상은 직접 바꾸지 않는다. 좁은 화면은 패널을 접거나 스크롤한다. 일부 기술 항목은 영어로 남는다.
- [세부 항목 및 검증](PHASE_054_REPORT.md)

## 053 · Color Library

- Full library editing uses a resizable modal launched from Window or the existing dock. Persistent layout of an independent library dock, drag between OS windows and direct editable vector/text fills are unavailable.
- User storage is local to the browser origin. Concurrent edits can require reload. Save a native backup. Extremely large libraries can stall during first indexing, validation and storage. Duplicate inspection shows the first 100 matches for the current color.
- ASE is partial. External Adobe, Unity, Unreal and Three.js application tests were not run. Card text may be small with many colors or long names. See [exchange limits](COLOR_FILE_FORMATS.md).

## 052 · Harmony Studio

- The compact panel is a modal workspace. Floating resize uses the browser's resize handle. Independent persistent docking and a separate OS window are unavailable.
- Recolor maps supported editable RGB fields, including stored gradient stops, while preserving opacity. Rasterized text and shapes do not expose independent paint attributes. The document thumbnail is a scaled sample and heavy layer effects may pause it.
- OKLCH boundaries can target Display P3 numerically. The preview and output are sRGB. Contrast suggestions sample a finite lightness grid. The reported maximum is limited to the search. Simulated vision cannot reproduce individual perception.
- Explicit preset and swatch saves survive Cancel. User storage follows browser origin and quota. Keep exported backups. External application compatibility is unverified.

## 051 · Color management

| 조건                  | 동작과 대응                                                                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P3·Lab 및 고채도 색상 | sRGB 표시와 일반 출력 시 색역이 줄어든다. 좌표는 JSON으로 별도 보관한다. 모니터 측색, ICC 변환·재삽입, CMYK 인쇄, HDR 및 16비트 이미지 편집은 지원하지 않는다.       |
| 지정과 변환           | sRGB와 선형 sRGB의 최종 합성에 적용한다. 개별 효과와 브러시는 기존 8비트 방식이다. 반복적인 재지정으로 누적 지수가 ±8을 넘으면 중단한다. 실행 취소로 복구한다.       |
| 측정점과 견본         | 좌표는 문서 픽셀에 고정된다. 자르기, 회전, 리사이즈 후에는 위치를 검토한다. 이전 판독기는 chromaV1 문서를 거부한다. 사용자 견본과 최근 색상은 브라우저별로 보관한다. |
| 일반 투명 이미지      | 브라우저 캔버스의 알파 0 RGB는 보존을 보장할 수 없다. 원시 데이터는 Texture Lab 경로로 다룬다.                                                                       |

## 050 · 미해결 항목

번호는 [감사 원장](PHASE_050_MASTER_AUDIT.md)과 연결된다. 아래 여섯 범위는 재현 조건과 복구 방법이 같은 제약을 묶었다. 웹 알파에서 확인된 P0·P1 미해결 결함은 없다.

| 우선순위                           | 재현                                                                       | 원인과 범위                                                                                                       | 사용자 대응                                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| P2 K1 · 001, 021, 039, 043~044     | 문자 입력 후 글자를 고치거나 Q 화면에 직접 칠하기, 문지르기 설정 다시 열기 | 문자·도형·그레이디언트는 적용 시 래스터화한다. 독립 벡터·문자 레이어 모델, Q 직접 채색 및 문지르기 재편집은 없다  | 새 레이어를 보존하고 Undo 후 다시 적용한다. 패스와 레이어 마스크로 윤곽을 보관한다                               |
| P2 K2 · 009, 010, 034              | PSD 효과를 재편집하거나 SVG 저장, 외부 브러시 팩 열기                      | 고급 PSD 효과 왕복, SVG 출력, ABR·GBR·GIH 판독 미지원. 일부 형식은 정적 래스터·첫 페이지로 제한                   | .bcanvas 원본과 원래 파일을 분리한다. .bbrush나 .bbrushpack을 사용한다. 데이터 텍스처는 Texture Lab에서 출력한다 |
| P2 K3 · 012, 016, 017, 048, 049    | 연결 파일 권한 해제, 연결된 그룹 전체 래스터화, 합성 입력 제거             | 파일 권한, 그룹과 참조 순서 제한. 합성은 스냅샷을 사용한다. 동적 마스크는 안전한 앞선 소스와 독립 채널로 제한한다 | 다시 선택하거나 내부 클립보드를 사용한다. 자식 삭제를 취소하고 그룹에서 입력을 교체해 재계산한다                 |
| P2 K4 · 029, 036~037, 046, 048~049 | 저대비 털, 반복 무늬, 시차가 큰 파노라마, 복잡한 반사                      | 국소 표본, 대비, 2D 빛과 깊이 및 유한 반복 기반 근사                                                              | 트라이맵·수동 기준점과 우선 마스크를 조절하고 100%에서 점검한다                                                  |
| P2 K5 · 033, 035~040, 046~049      | 10K 생성, 다중 8K 합성, 장시간 큰 팁 작업                                  | 8192px 상한, 8비트 작업 공간, 압축·해제·임시 메모리 예산과 CPU 지연. 물리 펜과 터치는 미검증                      | 축소 복제본과 작은 반경을 사용한다. 큰 작업 전 별도 저장한다. 반응이 늦어도 기존 복구본을 지우지 않는다          |
| P3 K6 · 공통                       | 좁은 패널 또는 작은 창에서 긴 탭과 일부 비활성 명령 확인                   | 가로 스크롤과 일반 상태 안내가 남아 있다. 모든 조합별 상세 원인은 제공되지 않는다                                 | 탭 화살표, 패널 메뉴, 창 확대 또는 패널 너비 조절을 사용한다                                                     |

엔진 로더 시험과 장시간 하드웨어 시험은 별도 검증 대상이다. 이전 버전의 기록에는 이번에 해결한 상태도 남아 있다.

## 049 · Composite Studio

- Low-confidence registration retains the prior position. Repeated patterns, parallax, textureless images and very wide angles need manual review. Pairwise seams and motion masks are estimates. Output is 8-bit SDR.
- Snapshot and project budgets apply. The processing estimate is limited to 2 GiB, with up to 384 MiB of source data and 8192 pixels per output side. A preview may fit while full output exceeds the budget. Choose an explicit output scale or crop. Large projects can require a new document or PNG.
- Saved groups use hidden source snapshots and a composite layer. Keep those members intact. Reopen the group to recalculate. Same-document output is fitted to the canvas if necessary. Use PNG or New document for the complete pixel dimensions. Matching operates in working RGB, depth and light are 2D approximations.

## 048 · Luminosity Studio

- The 8-bit output can show steps in extreme curves. Approximate previews use fewer pixels. Full resolution, exact analysis and live updates can consume substantial memory or pause the editor. A 192 MiB mask budget can prevent batch creation. Beyond 4096² pixels use feather alone for spatial refinement.
- Dynamic masks follow eligible lower layers and independent saved alpha channels in this document. Editing their pixels or losing a dependency freezes the last result. Reconnect external documents and PNGs manually. The project stores static mask pixels.
- Exposure Blend fits three sources to the canvas. Automatic registration estimates translation. Use manual transforms and a protection mask for moving subjects. The output is SDR. Preserve the four group members for re-editing.

## 4.7.0-alpha · Channel and texture limits

- Use **Texture Lab → Import data PNG** and direct PNG or ZIP export for straight 8-bit data. The decoder accepts non-interlaced 8-bit PNG. Normal image import, raw layer editing, document snapshots and layer output can round semi-transparent colors or lose hidden RGB. The document treats A as transparency.
- Each side is limited to 8192 px. Documents allow 64 independent channels and 24 imported maps. Shared project masks and planes have a 192 MiB data budget. The 320 MiB archive and 198-entry limits still apply. Large multimap packages can exceed the worker budget. Export maps individually or reduce the output dimensions. Export is buffered.
- The 640 px preview is sampled. WebGL 2 uses approximate studio lighting and falls back to 2D on initialization failure. The material manifest is a proposal. Loading the bundle in BARA ENGINE has not been verified.
- **Apply settings** keeps imported assets and the mapping in the project. Export alone leaves unsaved settings in the dialog. Document-specific preset references may need reassignment in a new file. Save a copy before opening a channelsV1 file in older software.
- A brush stroke commits on release in the channel editor. Closing the editor keeps committed edits. Use Undo to revert. Vector and individual filter masks can be sampled. Mask output targets a layer or a filter stack.

## 4.6.0-alpha · Smart Filters

- Use one editable image, raster, Smart Object or isolated group. Choose isolation deliberately for a Pass Through group because it changes backdrop blending. Independent text, shape and vector source layers are unavailable.
- The gallery previews the selected input before layer effects and document compositing. Fit view scales the input. Inspect at 100% for noise, edges and focus. Masks for individual subjects are manual.
- Processing uses 8-bit sRGB. Lens blur, smart sharpening and oil painting use sampled or local approximations. Settings and pixels may differ from other editors.
- Up to 64 filters per stack. Large radial blurs and broad kernels can need full frames. Cold composites, group updates and exports may block while rebuilding results. Documents remain limited to 8192 px per side.

## 4.5.0-alpha · Adjustment layers

- RGB/8 rounds between compositing stages. Selective Color approximates ink controls in RGB. Vibrance uses a skin hue heuristic. Auto Color depends on near-neutral midtones.
- Split comparison lasts for the Properties session. Sampled histograms use a maximum side of 512 pixels. Full analysis can take time. The maximum document side is 8192.
- PSD exchange flattens adjustments. Unknown parameters stop native import to protect the source. Preset names remain in English. Export local presets before clearing browser storage.

## 4.4.0-alpha · Clipping and groups

- Live text and standalone shape layers remain unavailable. Use raster lettering or a vector mask on a filled layer. The coverage contract accepts new renderable types when their editors exist.
- Pass Through requires Normal at the group level, without group effects, styles or Blend If. Child blending stays active. As a clipping base or standalone raster copy, the group is evaluated against transparency. Backdrop-dependent retouch/filter layers are not reliable independent silhouettes.
- Older masked Pass Through groups reopen as isolated to retain their earlier appearance. Only structurally valid archives with verified checksums qualify for clip repair. Damaged hierarchy, invalid IDs or invalid layer comp records may still prevent opening.
- Fit uses the visible alpha bounding rectangle. Transparent borders in the source, perspective or an irregular hole can still leave gaps. Restore Original Size needs one transformable source. Group style changes can invalidate the full viewport.
- The supported side limit is 8192 px. Measurements use shared synthetic images in a scaled viewport and a native tile. They do not predict 300 independent 8K bitmaps. The isolated group cache has a 24 MiB cap and clipping coverage has 32 MiB. Browser canvas storage is additional.

## 4.3.0-alpha · Vector masks

- Live fill operations preserve curves. Permanent merge approximates them with segments at 0.15 document px. It rejects open contours, empty results, ambiguous junctions and arrangements over 2400 edges or 16000 counted crossings. Preserve a copy before merging. Work Path tracing uses a threshold and cannot reproduce a soft alpha transition.
- The document limit stays at 8192 per side. Paths allow 50000 anchors and 2048 components each. The archive also limits layers.json to 8 MiB and document.json to 16 MiB. A document containing many large paths can reach storage limits earlier.
- Unfeathered edges are rerendered at high zoom. Feather uses document-resolution samples and the raster blur engine. Projective transforms map control points and approximate rational curves. Thumbnails are compact coverage previews. A dense set of selected points, large blurs and full-document coverage can be expensive.
- Background, hidden, locked, local filter and retouch targets have editing restrictions. Clipboard data stays inside the editor. The browser may reserve Ctrl/Command+T. See [Phase 043 validation](PHASE_043_REPORT.md).

## 4.2.0-alpha · Mask precision

- The project and 256-pixel tile index still cap either axis at 8192. A 10000 × 10000 document is rejected. Tests at 8K use sparse edits. Dense masks, many layers and large transformed feather radii can use substantially more time and memory. The 80 MiB feather budget covers cached tiles only. Some first reads, reopening and export compute missing patches synchronously.
- Feather above 12 px uses three box passes. Transform sampling is nearest-neighbor on the source grid. Expand and contract use mask pixels, with square neighborhoods above 12 px. Shift Edge approximates document units using the center scale, capped at 500 source pixels. Strong perspective and unequal scales can produce direction-dependent results.
- Full-mask presets and cross-application clipboard exchange are outside this release. User presets live in browser storage. Ctrl/Command+T can open a tab. Drag-and-drop was tested with a desktop mouse in Chrome.
- Existing Apply Layer Mask restrictions remain. Smart objects, groups, filters, clipped and styled layers and transformed layer content require a supported raster target. Mask-only transforms are supported. See [the validation report](PHASE_042_REPORT.md).

## 041 · 레이어 마스크

| ID   | 상태            | 조건과 권장 조치                                                                                                                                                                                                 |
| ---- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LM01 | PARTIAL         | 적용·투명도 이전은 정수 위치의 변형 없는 원본 크기 이미지·래스터에 한정한다. 알파 잠금, 클리핑, 효과, 스마트 오브젝트, 그룹 및 보정 레이어 등은 적용할 수 없다. 보정과 국소 필터의 필수 마스크는 삭제할 수 없다. |
| LM02 | PARTIAL         | 마스크를 편집할 때 복원, 패치, 닷지·번·스펀지의 RGB 경로는 차단한다. 원본을 보정하려면 이미지 썸네일을 선택한다. 직접 그리는 그라디언트와 페인트 통은 미지원이다.                                                |
| LM03 | PARTIAL         | 문서 한 변 최대 8192px, 선택 및 마스크에 별도 메모리 제한이 있다. 10000×10000은 열 수 없다. 큰 문서에서는 작업 전 별도로 저장한다. 8K 희소 타일 비용은 대형 전체 합성 및 조밀한 선택 비용과 다르다.              |
| LM04 | FOUNDATION ONLY | 래스터 농도·페더의 실시간 매개변수와 마스크만의 고급 자유 변형은 준비 단계다. 가장자리 조정은 선택 및 마스크에서 확정한다. 16비트와 벡터 마스크 동시 편집은 미지원이다.                                          |
| LM05 | NOT RUN         | macOS의 물리 키보드와 실제 태블릿 필압, 장시간의 시스템 메모리 고갈은 실측하지 않았다.                                                                                                                           |

## 040 · 통합 점검

| ID     | 등급 | 기능과 재현 조건                                                   | 영향                                      | 상태와 후속 조치                                                                        |
| ------ | ---- | ------------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| 040-01 | P1   | 반투명 사각형이 있는 레이어에서 다른 곳에 패치 또는 필터 복제 출력 | 중복 합성 시 알파 128이 192로 증가        | 수정. 원본 숨김과 복제를 한 명령으로 기록. 클리핑 관계와 비래스터 대상은 직접 복제 차단 |
| 040-02 | P1   | Ink Pen 사용 후 선명 효과를 110px로 한 번 클릭                     | 시작 테이퍼가 0.1px로 축소해 효과 누락    | 수정. 거리 기반 단일 도장은 원본에서 재계산. 압력과 시드 보존                           |
| 040-03 | P2   | 좁은 창에서 O 또는 K로 오른쪽 설정 찾기                            | 수평 스크롤 발견 어려움                   | 수정. 오버플로 화살표와 한영 접근성 이름                                                |
| 040-04 | P2   | 잔디와 나무결 결손 자동 복원                                       | 결 경계나 밝기 오차가 커질 수 있음        | 열림. 소스 제한 후 원본 대조, 질감 방향 평가 개선 필요                                  |
| 040-05 | P2   | 8K에서 5000px 필터 도장                                            | 메인 스레드 대기와 메모리 사용 증가       | 열림. 작은 획 권장, 타일 내부 선점 개선 필요                                            |
| 040-06 | P2   | 래스터 마스크의 density와 feather 필드를 바꿔 합성                 | 현재 픽셀 경로는 이 두 값을 사용하지 않음 | 후속 속성 설계. 기존 도형 마스크와 호환 필요                                            |
| 040-07 | P3   | 고해상도·실제 펜·OS 단축키                                         | 환경별 동작 차이 가능                     | 실기기 확인 보류. 합성 입력 시험과 구분                                                 |

## 039 · Local filter brushes

- Automatic Gaussian above 36 px uses three box passes. Custom sigma stays exact. Very large kernels, edge-aware filters and stacked adjustments can block input during a tile. Smudge samples a maximum 512 × 512 tip grid. It uses linear RGB mixing and stores raster results.
- Local Filter Mask reads the stack below inside its group. Use a fixed directional angle. Keep filters as unclipped adjustment layers in a normal stack. Pass-through groups, clipped adjustment bases, custom blending and complex styles on the adjustment itself are outside the verified scope. Earlier apps reject localFilterV1. Preview maps and the last direct stroke coverage are transient.
- Direct edits need an unlocked raster or an enabled mask. Duplicate output hides the original for each stroke and excludes clipped chains, groups and Smart Objects. Use a local filter above those sources. Separate retouch output preserves transparency by restricting the source to opaque pixels. Sampling a composite into a partially transparent layer cannot reproduce every stack exactly. Tablet behavior has synthetic input coverage.

- **Persistence**. Download confirmation requires a manual disk check. Recent entries may require reselecting the file. Browser profile, origin, quota, permissions and private mode affect local backups. Last unsaved edits, undo stacks and session snapshots may be lost on reload. Save a separate .bcanvas before closing.
- **Compatibility**. Desktop localhost or HTTPS is required for the complete workflow. Browser chrome can intercept shortcuts. Access to clipboard, fullscreen and direct file writes varies. Use menus, file input and downloads. Windows Playwright WebKit coverage does not establish Safari compatibility.
- **Scale**. The editor targets at least 1280 × 720. Some settings scroll inside the panel. Bars and dialogs cap scaling to keep actions reachable. Small mobile screens, assistive technology conformance and all custom font/theme combinations remain unverified.
- **Size**. RGB 8-bit, up to 8192 px per side or 4096 on devices reporting 2 GB RAM or less. Independent full-size layers, history and temporary conversion buffers can exhaust memory sooner. Project limits include 64 unique raster assets, 320 MiB archive and 384 MiB decoded resources. Some codecs cap sides at 4096 px. A successful sparse 8192 test cannot establish a universal memory bound.
- **Formats**. PSD v1 RGB/8 is experimental. Preserve source files for text, effects, masks, clipping, profiles and smart objects. No Photoshop or PSB fidelity claim. TIFF is limited to supported 8-bit strips. GIF is static. SVG imports a restricted subset as pixels. AVIF and WebP use runtime capability checks. Advanced color management, animation and HDR editing are unavailable.
- **Rendering**. Canvas 2D, tiled rendering and approximation for projected pixels. WebGL/WebGPU backends, advanced painting and AI tools are outside this build. Interpolation and color management may differ between browsers.
- **Distribution**. This candidate contains a web build. No installer, external hosting, automatic updates, direct BARA ENGINE import or general third-party licensing clearance is provided.

## Phase 011

Large uncached point effects run synchronously. 8192² filtering can noticeably delay interaction. Cache storage and browser working memory are separate. Pass Through requires neutral group settings. Comp states share live content, so they cannot restore removed pixels or the old document geometry. Transform-only baking requires no effects. Rasterizing to a new layer leaves both copies visible. PSD bakes leaf effects and fill. Advanced group effects, fill and Pass Through require a flattened PSD. See the [report](PHASE_011_REPORT.md).

## Phase 012

Pass Through cannot be a chain endpoint. Full-chain baking requires a visible Normal base and keeps the sources visible, so stacked translucent duplicates can increase composite alpha. Clipped-content export alone can differ from blending against the base. Use full-chain export for interaction with base colors. A changed stack can invalidate comp references. PSD omits link metadata and flattens clipping. Point sampling near resampled edges can differ from filtered display alpha. Large CPU composites can stall interaction. See [measured limits](PHASE_012_REPORT.md).

## PHASE 013

RGB/8 sRGB only. Native canvas noise and rounding vary by platform. Exclusion failed the tested Chrome probe and uses software. No dedicated GPU backend. PSD may bake the full visible result. A BARA Dissolve seed cannot be exchanged with other applications.

## PHASE 014

Custom pattern imports fit within 256×256 px. Store an external .bstyle backup before clearing browser storage. Isolate a group before styling it. PSD copies of styled projects are flattened.

## PHASE 015

Extreme effect halos use lower-resolution masks. Style effects blend within an isolated source before final layer blending. Large composites may block interaction. Only sample previews are offloaded. Use .bcanvas to retain editable effects.

## PHASE 016

Link checks run on demand. Browsers without durable handles require reselection. Source files are never overwritten on child save. Placement stores the selected bytes, while conversion starts from decoded pixels. Limit 8,192 px per side, 16 nested levels, 64 bitmap IDs, 64 smart assets per archive and 320 MiB per project. PSD exports the rendered appearance of smart content. See [Phase 016](PHASE_016_REPORT.md) for limits.

## PHASE 017

System clipboard access requires browser support and permission. Choose Clipboard History for an explicit internal copy if a paste cannot be identified. Clipboard history is session-only. Selection masks use editable parameters at creation and stay fixed on the pasted group. Cut protects smart and styled pixels. Browser-reserved shortcuts may require remapping. See [Phase 017](PHASE_017_REPORT.md).

## PHASE 018

A single calibration assumes uniform scale across the image. Perspective guides are construction lines. Verify real dimensions independently. Guides and marks are stored at absolute document coordinates. Advanced presets retain descriptive English names. Very dense grids skip intermediate lines. No simulated bleed pixels are generated.

## PHASE 019

Flow places group children once. Key, repeat and sampled snap path are temporary. Visible bounds use the source alpha extent and conservative effect padding. Occlusion by other layers, full filter compositing, skewed local scale and text baselines are outside that model. Curve spacing uses an adaptive polyline. Dense guides and distant spacing candidates are limited for interaction. The 5000-record benchmark covers spatial queries, not a 5000-layer project.

## PHASE 020

Startup and native write failures use fault injection. No physical power loss, real linked drive, system-wide clipboard, DPI or multi-hour soak certification. Shared layer counts are distinct from full-resolution bitmap counts.

## PHASE 021

Selection edits are saved to .bcanvas and mark the document dirty. Pixel writing on smart objects requires a separate raster layer. Complex contours are capped for display. Quick Mask is a preview. Large copies and some shape operations run on the main thread.

## PHASE 022

Lasso paths support 100,000 input points each, up to 64 closed paths and 150,000 saved points per document. Save a path before leaving the tool. Unsaved input strokes have no crash recovery. Very complex or intersecting paths can bypass smoothing or simplification. The preview fill during drawing uses vector geometry. Q after placing points computes the combined mask. Stylus and multitouch coverage uses simulated events. No magnetic tracing in this version.

## PHASE 023

Magnetic Lasso can follow reflections, miss weak boundaries or bridge gaps. Use manual pins. The 24 MiB budget covers feature tiles only. Long traces use local refinement with a time budget. Saved magnetic paths require a reader with magneticV1 support.

## PHASE 024

Color matching uses 8-bit sRGB and D65. Border colors may include parts of the subject. Keep the original and inspect the mask. Projects with color sample metadata require colorSelectionV1. Large noisy images and CIEDE2000 can take longer.

## PHASE 025

Local expansion defaults to 512 document pixels. Add another stroke or increase Maximum Expansion for long objects. Similar foreground and background colours, translucent hair and narrow gaps can require manual correction. Very large, dense paths are bounded. Saved masks survive reframing. Non-uniform or clipped strokes lose editable seed geometry. Pending previews are transient.

## PHASE 026

The range editor downsamples large previews and their statistics. Fine features and colors can differ from the final full-resolution calculation. Similar colors in foreground and background require manual samples or a spatial constraint. Spill preview only flags potential contamination. Dense photos and many CIEDE2000 samples can be slow. Samples cut off during reframing leave the mask without editable range settings.

## PHASE 027

Mask analysis covers up to 8192². Large non-binary disks scan one horizontal chord per row offset. Use smaller radii for interactive feedback. Matting reads a rendered non-group layer up to 33,554,432 pixels. It depends on nearby opaque samples. Thin-detail protection estimates axial widths. It can miss diagonal hairs. Validation uses synthetic imagery.

## PHASE 028

Local edge estimation needs distinct foreground and background samples. Hair and fine detail maps are candidate diagnostics. Large grayscale filters, wide analysis radii, densely textured edges and full-resolution raster output can be slow. Document and PNG dimensions including padding and scaling must fit within 8192 px per axis. The profile option copies supported document metadata. Color management and physical pen hardware were not validated.

## PHASE 029

Sampling needs local color separation and visible sample pixels. Similar colors retain the starting mask. Hair candidates can include texture. Confidence is relative. Refraction, reflections and transmission through glass remain ambiguous. Hints and local history are session-only. One custom preset is stored per browser. Very large dense regions may exceed working memory limits.

## PHASE 030

High resolution exports still involve synchronous Canvas work. Selection origin is scoped to a single active layer. Copy Merged and geometric selection transforms use independent coverage. Soft detail in low contrast material still requires manual review. See [QA](QA_3_0_0_ALPHA.md).

### 3.0.0-alpha · 재현 및 조치

| ID      | 등급 | 조건과 재현 방법                                                  | 영향                                                 | 대응과 상태                                                                                                              |
| ------- | ---- | ----------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| SEL-301 | P1   | 반투명 레이어의 투명도 선택 → 해제 → 재선택 → 복사                | 128이 64로 낮아질 수 있었음                          | 수정. 이전 선택에 레이어 출처를 저장하고 복제 시 ID를 재연결한다. 이전 파일에 이미 출처가 없으면 투명도를 새로 불러온다. |
| SEL-302 | P1   | 분석 시작 직후 탭 전환 또는 문서 닫기                             | 대화상자 로딩 중 세션이 남음                         | 수정. 열기 시점에 서비스가 문서 유효성을 감시한다.                                                                       |
| SEL-303 | P1   | 첫 획 처리 중 추가로 두 획을 그리고 보기 전환                     | 추가 획이 빠지거나 분석이 중단됨                     | 수정. 대기 획을 순서대로 처리하고 화면 전환과 출력 대상을 구분한다.                                                      |
| SEL-304 | P1   | 픽셀 요청 직후 취소하고 새 작업을 시작한 뒤 첫 요청에서 오류 반환 | 새 Worker 참조가 끊길 가능성                         | 수정. 작업 번호, 취소 신호와 Worker 인스턴스를 함께 비교한다.                                                            |
| SEL-305 | P2   | 좁은 화면에서 선택 및 마스크 진입                                 | 적용과 취소까지 가로 스크롤 필요                     | 수정. 1150 CSS px 이하에서 분석 도구가 둘째 줄로 이동한다.                                                               |
| SEL-306 | P2   | 8K 이미지에서 전체 렌더와 PNG 인코딩 연속 실행                    | 메인 스레드 입력 지연                                | 열림. 작은 사본에서 미리 비교하고 원본 해상도로 마지막에 출력한다.                                                       |
| SEL-307 | P2   | 저대비 가닥이나 반사 유리에 자동 매팅 적용                        | 경계와 색상을 잘못 추정할 수 있음                    | 열림. 저신뢰 지도와 전경·배경 보호 브러시로 확인한다.                                                                    |
| SEL-308 | P2   | 저장 전에 탭을 닫거나 브라우저 저장소를 초기화                    | 미확정 보정 획, 세션 이력과 설정은 복구되지 않음     | 설계 제약. 적용 후 독립 .bcanvas로 저장한다.                                                                             |
| SEL-309 | P3   | 브라우저가 키를 먼저 사용하는 환경                                | 일부 단축키가 편집기로 전달되지 않음                 | 환경 제약. 메뉴 또는 설정의 키 변경을 사용한다.                                                                          |
| SEL-310 | P1   | 처음 마스크 반전 메뉴를 누르고 즉시 Ctrl+Z                        | 지연 로딩된 명령보다 실행 취소가 먼저 처리될 수 있음 | 수정. 레이어 마스크 명령을 동기 서비스로 분리하고 첫 클릭 직후 Undo/Redo를 검증했다.                                     |

## PHASE 031

Painting is bounded by the raster and document. Low-resolution transformed sources can undersample narrow tips. 8K and 5000 px tips can take seconds to drain, including display surface recreation. The 512 MiB temporary stroke guard and existing history and decoded resource limits apply. Pen events were simulated. Physical device validation is pending.

## PHASE 032

Pencil aligns to local source cells. Document grid lines remain in document space. Extreme perspective can make the projected cursor approximate. Solid round and square pencil variants have binary edges. Color removal uses local color and contrast tests and can leave fringe pixels, especially on low-contrast subjects. The protection overlay covers up to 257 × 257 samples around the pointer. Large mask operations, transformed sources and 8K redraws can be slow. Physical stylus and tablet eraser hardware are unverified.

## PHASE 033

Pen pressure, tilt, twist and the eraser end were exercised using synthetic browser events. Device compatibility and native sampling rates are unverified. Missing axes keep base values. A constant zero can remain unknown. End taper replays from original tiles on release and can add latency on large strokes. The test pad uses a bounded size and a neutral background. It does not simulate image-dependent background matching. Settings are local to a browser origin.

## PHASE 034

The v1 brush library is local to a single origin and browser profile. Export backups before clearing storage. Keep one editing tab open per profile to avoid concurrent writes. BARA brushes and packs carry straight RGBA8. Tips stop at 4096 px. There is no ABR, GBR or GIH import. Huge high-count strokes remain CPU-bound. Missing binary assets require a separate backup.

## PHASE 035

Cloning uses browser raster data in RGB/8. Source slots last for the open session. After closing a source tab, define a new point for future strokes. Reference transforms use document pixels and ignore PPI. The on-screen preview is bounded and excludes random scattering and exact pen timing. Large stamps, complex layer composites and cubic interpolation can be slow on the CPU. Masks must exist before cloning to them. Hardware pen and native macOS input have not been tested.

## PHASE 036

Healing uses local RGB/8 samples. A whole translated source footprint must fit for automatic matching. Complex missing structures may not be recoverable. Limit strokes to 2.4 million pixels including the surrounding patch rectangle. Above 180,000 unknown pixels or on nonconvergence, the solver uses the adapted texture and reports the fallback. Confidence is relative. Preview uses image coordinates and ordinary source-over display. Transforms, masks and layer styles may change the final appearance. With transparency protection on, separate layers skip partially transparent backdrops. Synthetic images and simulated pen inputs were tested. See the [report](PHASE_036_REPORT.md).

## PHASE 037

Patch and Fill use local RGB/8 exemplars. Missing faces, text, geometry and random details cannot be inferred reliably. The padded output box is limited to 1.8 million pixels and the sample rectangle to 4.5 million. Large full-canvas sampling and distant custom samples can exceed the limit. Use a smaller area or radius. Patch search needs opaque source pixels. The relative match score can overestimate flat or repetitive regions. Green indicates possible samples before candidate footprint checks. Separate layers skip translucent backdrops while transparency protection is enabled. The preview uses source-over composition and may differ on transformed layers, masks, blend effects or non-opaque stacks. The brush overlay and preview surfaces are resolution limited. Large captures, the local fallback and tile commits can briefly block input. See the [validation report](PHASE_037_REPORT.md).

## Local retouch in 3.8

The editor works in 8-bit sRGB. It has no separate ICC, wide-gamut or HDR retouch pipeline. Protected colors use hue, chroma and brightness samples. There is no face detection or reconstruction of detail lost to clipping. RGB/alpha readback and premultiplication may round translucent colors. Retouch operations preserve alpha.

Adjustments act on the composite below the layer within its rendering group. A standalone adjustment has no independent image. Use the composite for export. Neutral gray is evaluated procedurally with Soft Light or Overlay. Additional layer effects, other gray blend modes and arbitrary clipping chains on adjustment layers have no dedicated support. Use separate layers for different settings. Save editable adjustments in .bcanvas with localRetouchV1 support. Large tips may take several seconds. Comparison and histogram previews may use reduced-resolution sampling. Physical pen hardware and calibrated photo fidelity were not tested.
