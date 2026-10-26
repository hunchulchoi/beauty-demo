# 배포 운영 안내 — eclat-demo.devfor.link

## 현재 배포 (2026-10-08 설정·검증)

- URL: https://eclat-demo.devfor.link
- 경로: Cloudflare Tunnel → Traefik(`web`,`websecure`, Let's Encrypt) → Sablier → `eclat-demo-web-1`(nginx 정적) + `eclat-demo-api-1`(Express :3000)
- Portainer 스택: `eclat-demo` (id 28), endpoint `local` (id 3), compose `compose.deploy.yaml`
- Git: `https://forgejo.dgst.me/choihunchul/beauty-demo`, 추적 ref `refs/heads/main`
- 외부 네트워크: `traefik_default`, `postgres_default`, `minio_default`

## Cloudflare Tunnel

- `~/.cloudflared/config.yml` ingress에
  `eclat-demo.devfor.link → https://localhost:443` (`noTLSVerify: true`) 등록됨
- DNS 라우팅 완료: `docker exec cloudflared cloudflared tunnel route dns pianist eclat-demo.devfor.link`
- config 변경 후 `docker restart cloudflared`

## CD — 태그 push 시 자동 리빌드

```text
git push origin main
git tag vX.Y.Z && git push origin vX.Y.Z
  → Forgejo repo webhook (id 26, events=push, branch_filter=refs/tags/*)
  → POST https://portainer.devfor.link/api/stacks/webhooks/47ba6ea7-…
  → Portainer stack 28 auto-update: git pull + build + redeploy
```

- 태그 push는 트리거일 뿐 배포 대상은 항상 main HEAD
- `AutoUpdate.ForceUpdate=true` + `ForcePullImage=true` — 같은 커밋에 태그만
  붙여도 항상 리빌드. 커밋만 push하면 배포되지 않는다
- webhook URL의 `<uuid>`는 인증 없는 트리거 엔드포인트 — 외부 노출 금지
- 다른 스택의 빌드가 진행 중이면 재배포가 큐잉될 수 있다 (수 분 지연 후
  자동 진행 — v0.1.0 검증 시 약 3분 대기 후 재배포 확인)
- 수동 재배포: Portainer UI → Stacks → eclat-demo → Pull and redeploy,
  또는 스택 webhook URL에 POST (204=수락, 409=업데이트 진행 중)
- 주의: Portainer `POST /api/stacks/{id}/git`은 body의 `env`를 통째로 교체한다.
  API로 git 설정을 바꿀 때 기존 `Env`를 GET해 그대로 포함할 것

## 스택 환경 변수 (Portainer > Environment variables)

| 변수 | 용도 |
| --- | --- |
| `DATABASE_URL` | `postgresql://eclat-demo:<pw>@postgres:5432/eclat-demo` (공유 postgres) |
| `S3_ENDPOINT` | `http://minio:9000` (공유 minio, 버킷 `eclat-demo`) |
| `S3_PUBLIC_URL` | `http://s3.devfor.link` |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | minio `eclat-demo` 키 |
| `ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` | 관리자 로그인/세션 (≥8/≥32자) |
| `OPENAI_API_KEY` / `OPENAI_MODEL` / `OPENAI_BASE_URL` | AI 상담 요약 게이트웨이 |
| `OPENAI_TIMEOUT_MS` | 기본 15000 |

주의:

- `CONSULTATION_NUMBER_SECRET`은 compose에 넣지 않는다 — 빈 문자열로
  치환되면 서버 zod 검증(min 32)에 걸려 api가 기동 실패한다. 필요하면
  Portainer env와 `environment:`에 함께 추가.
- `OPENAI_BASE_URL` 기본값은 `http://host.docker.internal:8085/v1`.
  과거 배포는 `http://agy-api:8000/v1/`(agy_default 네트워크)였으나 이
  호스트엔 agy 네트워크/게이트웨이가 없어 현재는 미연결 상태 — 게이트웨이
  장애 시 `ResilientSummaryProvider`가 deterministic fallback으로 동작한다.
  agy가 부활하면 스택 env만 바꾸면 된다.

## Sablier (scale-to-zero)

- 그룹 `eclat-demo`: idle 1시간 후 컨테이너 stop, 요청 시 wakeup-ko 페이지 후 자동 기동
- 미들웨어 `sablier-eclat-demo`는 공유 `conf/traefik/dynamic.yml`에 등록됨
- 라우터 미들웨어: `crowdsec-bouncer@file,global-ratelimit@file,sablier-eclat-demo@file`
- `restart: "no"` + `traefik.docker.allownonrunning=true` — Sablier 라이프사이클 표준
- web과 api가 같은 그룹이라 첫 요청에 둘 다 기동된다

## 로컬 실행

```bash
docker compose up -d --build      # compose.yaml + .env (수동 Docker 실행)
docker compose watch              # develop.watch 리빌드
```

`compose.yaml`도 동일한 sablier/traefik 라벨을 갖는다. 단 api는 `agy_default`
외부 네트워크를 요구하므로 로컬에서 agy를 띄울 때만 기동 가능 — 없으면
`docker network create agy_default` 후 실행.

## 상태 확인

```bash
docker ps --format '{{.Names}} {{.Status}}' | grep eclat
docker logs eclat-demo-api-1 --tail=50
curl --fail https://eclat-demo.devfor.link/api/health
docker logs portainer --since 10m | grep eclat     # 배포 로그
docker logs sablier --since 10m | grep eclat       # wake/stop 로그
```

## 장애 구분

1. CF 530/터널 오류 → `~/.cloudflared/config.yml` ingress + `docker logs cloudflared`
2. 공개 주소 404 → Traefik 라벨과 `traefik_default` 네트워크 연결 확인
3. Sablier wake 후에도 502 → `docker logs eclat-demo-api-1` (env 검증 실패 등)
4. HTTPS 인증서 오류 → `docker logs traefik` acme 로그
5. 태그 push 후 배포 안 되면 → Forgejo webhook 전달 내역,
   `conf/traefik/logs/access.log`의 `stacks/webhooks` 204 여부,
   `docker logs portainer` 확인


## 2026-10-26 Node.js 보안 패치

프런트 빌드와 API 빌드·실행의 Node.js 기반 이미지를 `22.23.4-alpine`으로 고정했다. 프런트 실행 이미지는 기존 Nginx를 사용하며, 제품 코드와 데이터베이스는 변경하지 않는다. 운영 `compose.deploy.yaml` 재빌드 후 API `/api/health`와 실제 Node 버전을 확인한다.


### 2026-10-26 추가 의존성 보안 패치

기존 호환 범위의 운영 의존성 보안 패치(body-parser, multer, proxy-addr, source-map-js, zod)를 반영하고 Vite 8.3.5, Vitest 4.1.12 및 undici 보안 패치를 잠금 파일에 고정했다. npm audit 전체(개발 의존성 포함) 0건을 확인했다. 실제 이미지 빌드·기동은 Portainer 재배포 후 확인한다.
