# Treatment and Package CMS Verification

Date: 2026-09-04 (Asia/Seoul)

## Automated checks

- `npm test -- --run`: 25 files, 120 tests passed.
- `npm run build`: TypeScript and Vite production build passed.
- `npm run build:server`: server TypeScript build passed.
- `npm run test:e2e`: 10 Playwright scenarios passed.
- `git diff --check`: no whitespace errors.

## iPad checks

- 1194×834 landscape: treatment browser and editor remain side by side with no horizontal document overflow.
- 834×1194 portrait: treatment browser stacks above the editor, packages reflow, and no horizontal document overflow occurs.
- AI suggestions remain visually separate from editable values until `번역 적용` is selected.

## Deployment checks

- Docker Compose services were rebuilt with the current `.env` and `agy_default` network.
- The stale watch process was restarted so environment changes are retained by subsequent rebuilds.
- A live authenticated request to `/api/admin/translations` returned validated `en`, `ja`, and `zh` suggestions from the configured remote agy endpoint.
