# Treatment media gallery verification

검증일: 2026-09-04  
브라우저: Playwright Chromium 1.62.1  
대상 브랜치: `feature/treatment-media-gallery`

## 자동화 결과

| 명령 | 결과 |
| --- | --- |
| `npm test -- --run` | 통과 — Test Files 27, Tests 204 |
| `npm run build` | 통과 — Vite production build 완료, 145 modules transformed |
| `npm run build:server` | 통과 — server TypeScript build 완료 |
| `npm run test:e2e` | 통과 — 14 tests passed (1 worker) |
| `git diff --check` | 통과 — 출력 없음 |
| 영향 테스트 재실행: `npx playwright test tests/admin.spec.ts -g "administrator publishes uploaded media"` | 통과 — 1 test passed |

## 관리자 → 고객 시나리오

Playwright에서 인증 API와 업로드 API를 가로채 다음 흐름을 재현했다.

1. 관리자에서 첫 시술을 열고 갤러리 이미지 2장을 업로드했다. 기존 8장과 합쳐져 `10 / 10`이 되었고 추가 입력은 disabled 상태였다.
2. `https://youtu.be/dQw4w9WgXcQ`를 등록해 저장 payload에 정규화된 YouTube 주소가 들어가는지 확인했다.
3. Before와 After 이미지를 각각 업로드하고, 한국어·영어·일본어·중국어 설명 및 촬영 조건 안내를 입력한 뒤 사용 동의를 확인했다.
4. `초안 저장` 후 반환된 버전을 `게시`하고 게시된 설정에 두 갤러리 URL, YouTube provider/URL, 동의된 Before & After 세트가 포함되는지 확인했다.
5. 고객 설문을 완료해 메뉴에서 첫 시술의 상세를 열고 full-size dialog, 갤러리, Before & After, 영상 커버를 확인했다.
6. 영상 재생을 선택하기 전 iframe이 없고, 선택 후에만 `youtube-nocookie.com` iframe이 생성되는지 확인했다. iframe에는 sandbox, encrypted-media allow, no-referrer 정책이 적용됐다.

## iPad viewport 및 접근성 점검

검증한 viewport는 `1194×834` 가로와 `834×1194` 세로다.

- 두 viewport 모두 `document.documentElement.scrollWidth <= window.innerWidth`를 만족했다.
- 상세 dialog는 `detail--fullscreen` class를 가지며 각 viewport의 너비·높이에서 28px 이내로 채워졌다.
- 갤러리 썸네일 선택은 `aria-pressed`와 키보드 focus를 유지했다.
- Before/After 두 패널은 같은 폭으로 렌더링되고 각각 `Before`, `After` 라벨을 표시했다.
- 이미지에는 대체 텍스트가 있고, 대표 이미지는 eager, 추가 이미지와 비교 이미지는 lazy 로딩이었다.
- 닫기 버튼은 두 viewport에서 44×44px 이상이며, 영상 재생 후에도 닫기 버튼 focus를 되찾을 수 있었다.
- 긴 다국어 안내 문구가 있는 관리자 미디어 편집 화면에서도 가로 overflow가 발생하지 않았다.

캡처 파일(저장소에 포함):

- `docs/qa/evidence/treatment-media-gallery/admin-1194x834.png`
- `docs/qa/evidence/treatment-media-gallery/admin-834x1194.png`
- `docs/qa/evidence/treatment-media-gallery/customer-1194x834.png`
- `docs/qa/evidence/treatment-media-gallery/customer-834x1194.png`

재생성 명령: `npx playwright test tests/admin.spec.ts -g "administrator publishes uploaded media"` 및 `npx playwright test tests/mvp.spec.ts -g "customer media detail"` (두 테스트가 지정 경로의 PNG를 갱신한다).

시각 점검에서 텍스트 줄바꿈, 대표 이미지 crop, 고정 비교 폭, 영상 click-to-load 커버, 최대 개수 disabled 상태, focus 표시, 44px touch target을 확인했다. 초기 캡처에서 가짜 업로드 URL이 깨져 보이고 YouTube provider명이 한 글자씩 줄바꿈되는 문제를 발견했다. 시드·업로드 이미지 응답을 가로채고 provider 열 너비 및 no-wrap 표시를 보완한 뒤 관리자 시나리오와 고객 미디어 시나리오를 재실행했고 모두 통과했다.

## 업로드/보존 경계

자동화 시나리오는 `gallery`, `before`, `after` purpose를 전달한다. 실제 서버 계약은 JPEG/PNG/WebP와 10MB 제한을 모든 purpose에 적용하며, 미디어 제거는 설정 참조만 제거하고 MinIO 객체를 삭제하지 않는다.
