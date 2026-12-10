# 320 Archive

개인용 웹 콘텐츠 아카이빙 서비스입니다. 사라질 수 있는 게시물과 페이지를 보존하고 열람하는 것을 목표로 합니다.

## Stack

- Next.js 16, React 19, TypeScript 7
- Tailwind CSS v4 + `src/app/globals.css`의 자체 디자인 토큰 (2A 스타일)
- SQLite (Node.js built-in `node:sqlite`)
- Playwright Chromium (capture-time only; not a viewer dependency)
- pnpm

TypeScript 7.0.2를 사용합니다. 현재 `typescript-eslint`는 TS 7 Compiler API를 아직 지원하지 않아, `pnpm lint`는 TS 파서 기반 규칙을 실행하지 않습니다. `pnpm typecheck`와 `pnpm build`가 타입 검증을 담당합니다.

## Development

Node.js의 내장 `node:sqlite`를 지원하는 Node.js 22.5 이상이 필요합니다.

의존성을 설치하고 개발 서버를 실행합니다.

```bash
pnpm install
pnpm dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 엽니다.

검증 명령:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

`pnpm test`는 Node 환경에서 단위·통합 테스트를 실행합니다. `pnpm test:e2e`를 처음 실행하기 전에는 `pnpm exec playwright install --with-deps chromium`으로 브라우저와 OS dependencies를 설치해야 합니다. E2E 서버는 실행마다 운영 데이터와 분리된 임시 SQLite 및 아카이브 경로를 사용하며, 외부 인터넷 대신 테스트 전용 HTML fixture를 캡처합니다.

## Storage configuration

| 환경 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `ARCHIVE_DATABASE_PATH` | `data/archive.db` | SQLite 데이터베이스 파일 경로 |
| `ARCHIVE_STORAGE_ROOT` | `data/archives` | UUID별 `original.html`, `readable.html`, 선택적 `rendered.html`, `assets.json`을 저장할 디렉터리 |
| `ARCHIVE_CAPTURE_TIMEOUT_MS` | `10000` | DNS, 연결, 리디렉션, 본문을 포함한 전체 동기 캡처 제한 시간(ms) |
| `ARCHIVE_CAPTURE_MAX_BYTES` | `5242880` | 압축 해제한 HTML 본문의 최대 바이트 수(5 MiB) |
| `ARCHIVE_CAPTURE_MAX_REDIRECTS` | `5` | 허용할 최대 리디렉션 횟수 |
| `ARCHIVE_CAPTURE_CONCURRENCY` | `4` | 프로세스별 동시 캡처 수; 초과 요청은 대기시키지 않고 거절 |
| `ARCHIVE_RATE_WINDOW_MS` | `60000` | SQLite 전역 제출 횟수 제한의 시간창(ms) |
| `ARCHIVE_RATE_MAX_SUBMISSIONS` | `30` | 시간창 안에 허용하는 전역 제출 수 |
| `ARCHIVE_STORAGE_MAX_BYTES` | `1073741824` | SQLite가 추적하는 전체 원문 저장 용량 한도(1 GiB) |
| `ARCHIVE_ASSET_MAX_BYTES` | `10485760` | 단일 image/attachment/CSS/font 자산의 최대 바이트 수 |
| `ARCHIVE_ASSET_TOTAL_MAX_BYTES` | `52428800` | 한 아카이브의 전체 자산 최대 바이트 수 |
| `ARCHIVE_ASSET_MAX_COUNT` | `20` | 첨부파일 후보의 최대 개수 |
| `ARCHIVE_ASSET_TIMEOUT_MS` | `10000` | 첨부파일 phase의 전체 제한 시간(ms) |
| `ARCHIVE_RENDERED_MAX_REQUESTS` | `500` | 브라우저 캡처 중 허용하는 HTTP(S) 요청 수 |
| `ARCHIVE_RENDERED_MAX_BYTES` | `10485760` | post-hydration `rendered.html` 최대 바이트 수 |
| `ARCHIVE_RENDERED_SETTLE_TIMEOUT_MS` | `2000` | `networkidle`/font readiness 대기 상한(ms) |

상대 경로는 애플리케이션 실행 디렉터리를 기준으로 해석됩니다. 두 경로의 상위 디렉터리는 시작 시 자동 생성되며, 기본 `data/` 디렉터리와 데이터베이스 파일은 Git에서 제외됩니다.

## Capture and abuse policy

제출 요청은 최대 10초 동안 같은 Server Action 안에서 동기 처리됩니다. HTTP(S) URL만 허용하며 credentials와 8 KiB 초과 URL을 거절합니다. 각 요청과 리디렉션 hop마다 DNS A/AAAA 결과 전체가 global-unicast인지 검사한 뒤, 기존 fetch 경로는 검증한 IP로 실제 연결을 고정합니다. 브라우저 캡처 경로도 navigation, redirect, stylesheet, image, font, fetch/XHR를 매번 같은 public URL 정책으로 재검증하고, WebSocket·beacon·ping·form submit·popup·child frame·media/streaming은 차단합니다. 응답은 `text/html` 또는 XHTML이어야 하며 Content-Length와 실제 압축 해제 스트림 모두에 5 MiB 제한을 적용합니다.

CSR 페이지는 보존 시점의 격리된 Playwright Chromium context에서 `domcontentloaded`, bounded `networkidle`, `document.fonts` readiness 후의 DOM을 캡처합니다. 캡처 context에는 쿠키·storage state·auth header를 주입하지 않습니다. 저장된 `rendered.html`은 실행 가능한 script를 포함하지 않고, inline style은 self-hosted CSS asset으로 이동하며, CSS `@import`/`url(...)`, font, image는 archive manifest의 digest 경로로만 연결됩니다. 원격 fallback을 찾지 못하거나 제한을 초과한 자산은 결과에서 제거합니다.

성공한 아카이브는 `<archive-root>/<uuid>/original.html`에 받은 원문 바이트를, 선택적으로 `rendered.html`에 post-hydration 표현을, `snapshot.json`에 제목·설명·최종 URL·캡처 시각·원문 바이트 수를 저장합니다. CSS/font/image/attachment는 `assets.json`과 digest-keyed `assets/` 아래에 함께 저장합니다. 모든 파일을 staging directory에 fsync한 뒤 atomic rename하고, 그 뒤에만 SQLite 상태를 `saved`로 바꿉니다. 실패한 아카이브에는 네트워크 주소나 내부 예외 대신 허용 목록의 안전한 사유만 공개합니다.

공개 등록 경로에는 애플리케이션의 프로세스별 동시 캡처 제한과 SQLite 기반 전역 rolling-window 제출 한도·전체 저장 byte quota를 기본 적용합니다. 이 경계는 여러 앱 프로세스의 모든 요청을 합산하는 기본 안전장치이며 사용자별 한도는 아닙니다. 운영 환경에서는 Cloudflare rate limiting을 IP별 추가 방어로 적용할 수 있지만, 애플리케이션 내부 제한을 대체하지는 않습니다.

## Authentication

공개 아카이브 열람(`/archives`)은 인증 없이 사용할 수 있지만, 새 아카이브 등록은 `321_auth`의 공유 `sid` 세션과 `/verify` 서버 간 검증을 통과해야 합니다. 미인증 사용자는 중앙 로그인으로 이동하고, auth 장애는 등록을 허용하지 않고 `503`으로 처리합니다. `APP_SECRET`은 브라우저에 전달되지 않습니다.

서비스 연동 전에 `321_auth` 운영 DB에 `archive` client를 등록하고, 앱 실행 환경에 다음 변수를 주입합니다.

```bash
AUTH_ORIGIN=https://auth.bini59.dev
CLIENT_ID=archive
APP_SECRET=<archive client 전용 secret>
APP_ORIGIN=https://archive.bini59.dev
```

두 저장소가 같은 호스트에 있고 `321_auth` auth-app 컨테이너가 실행 중이면 다음 명령이 강한 키 생성, 로컬 `.env`와 production runner env 저장, auth DB client 등록을 한 번에 처리합니다. 기존 `.env`의 `APP_SECRET`이 있으면 재사용합니다.

```bash
pnpm setup:auth
```

기본 등록 origin은 `https://archive.bini59.dev`이며, 다른 환경에서는 `ARCHIVE_ORIGIN`, `AUTH_ROOT`, `AUTH_COMPOSE_FILE`, `PRODUCTION_ENV_FILE`로 변경할 수 있습니다. production env는 k3s Secret `archive/env`에 있습니다. 로컬 E2E 테스트만 `ARCHIVE_E2E=1`로 인증을 격리해 우회합니다.

## Billing (Polar)

유료 플랜(Pro) 결제·구독 관리에는 [Polar](https://polar.sh)를 사용합니다. 설정 페이지(`/settings#billing`)에서 현재 플랜과 사용량(아카이브 수, 저장 용량, 폴더 수)을 확인할 수 있으며, 결제(`/api/billing/checkout`), 고객 포털(`/api/billing/portal`), 웹훅(`/api/webhooks/polar`)은 아래 환경변수가 모두 설정되어 있을 때 동작합니다(미설정 시 `503` 반환).

| 환경 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `POLAR_ACCESS_TOKEN` | (필수) | Polar Organization Access Token |
| `POLAR_WEBHOOK_SECRET` | (필수) | Polar Webhook 서명 검증 시크릿(`whsec_...`, Standard Webhooks HMAC-SHA256) |
| `POLAR_ENVIRONMENT` | `sandbox` | Polar API 환경 (`sandbox` 또는 `production`) |
| `POLAR_PRO_MONTHLY_PRODUCT_ID` | (필수) | 월간 Pro 구독 상품의 Polar Product ID |
| `POLAR_PRO_YEARLY_PRODUCT_ID` | (필수) | 연간 Pro 구독 상품의 Polar Product ID |

### Sandbox 로컬 테스트

1. [Polar Sandbox](https://sandbox.polar.sh)에서 조직과 월간·연간 Pro 상품을 만들고 Organization Access Token과 각 Product ID를 발급받습니다.
2. 로컬 개발 서버로 웹훅을 전달할 터널(예: `cloudflared tunnel --url http://localhost:3000`)을 열고, Polar Sandbox Webhook 엔드포인트에 `<tunnel-url>/api/webhooks/polar`를 등록해 `POLAR_WEBHOOK_SECRET`을 발급받습니다. 구독 이벤트는 `subscription.created`, `subscription.updated`, `subscription.active`, `subscription.canceled`, `subscription.revoked`, `order.paid`를 선택합니다.
3. `.env.local`에 Polar 환경변수(`POLAR_ENVIRONMENT=sandbox`)와 `APP_ORIGIN`을 설정하고 `pnpm dev`를 실행합니다.

```bash
POLAR_ACCESS_TOKEN=polar_oat_...
POLAR_WEBHOOK_SECRET=whsec_...
POLAR_ENVIRONMENT=sandbox
POLAR_PRO_MONTHLY_PRODUCT_ID=...
POLAR_PRO_YEARLY_PRODUCT_ID=...
```

외부 Sandbox 없이 결제 웹훅 서명 검증, 플랜 승급·강등, Free 쿼터 차단을 회귀 검증하려면 Playwright E2E를 실행합니다.

```bash
pnpm test:e2e e2e/billing.spec.ts
```

### k3s Secret (`archive/env`) 반영 가이드

운영 환경의 Polar 환경변수는 Oracle k3s 클러스터 `archive` namespace의 Secret `archive/env`에 주입합니다. 운영 Polar 대시보드(`https://polar.sh`)의 Webhook URL은 `https://archive.bini59.dev/api/webhooks/polar`로 등록합니다.

기존 인증·앱 환경변수를 유지한 채 `archive/env`에 Polar 변수를 추가·갱신한 뒤 Deployment를 재시작합니다.

```bash
kubectl -n archive patch secret env --type merge -p '{
  "stringData": {
    "POLAR_ACCESS_TOKEN": "<production-access-token>",
    "POLAR_WEBHOOK_SECRET": "<production-webhook-secret>",
    "POLAR_ENVIRONMENT": "production",
    "POLAR_PRO_MONTHLY_PRODUCT_ID": "<monthly-product-id>",
    "POLAR_PRO_YEARLY_PRODUCT_ID": "<yearly-product-id>"
  }
}'
kubectl -n archive rollout restart deployment/archive
kubectl -n archive rollout status deployment/archive
```

롤아웃 완료 후 `/health/ready` 응답과 `/settings#billing`에서 결제·구독 관리 링크가 정상 동작하는지 확인합니다.

## Deployment

운영 환경은 Oracle k3s 클러스터의 `archive` namespace(Deployment `archive`, RWO PVC `data`를 `/data`에 마운트)에서 실행되며, GitOps 저장소 `bini59/homelab`(`apps/archive`)의 Flux가 배포를 관리합니다.

프로덕션 이미지는 Next.js standalone 서버를 비-root 사용자(UID/GID `1001`)로 실행합니다. Debian slim 기반 이미지에 ARM64 Playwright Chromium과 필요한 OS libraries를 함께 설치하므로 Alpine 기반 실행 이미지를 사용하지 않습니다. SQLite 데이터베이스와 저장 파일은 동일한 영속 `/data` 볼륨 안에 함께 보관해야 합니다.

| 환경 변수 | 컨테이너 값 |
| --- | --- |
| `ARCHIVE_DATABASE_PATH` | `/data/archive.db` |
| `ARCHIVE_STORAGE_ROOT` | `/data/archives` |

외부 노출은 Cloudflare Tunnel `oracle-k3s`에서 `http://archive.archive.svc.cluster.local:3000`으로 연결합니다. Cloudflare Tunnel ingress, 공개 도메인 TLS, 엣지 rate limit, k3s Secret(`archive/env`, `ghcr-pull`)은 운영 환경의 책임이며 이 저장소에서 생성하거나 변경하지 않습니다.

### CI/CD (`dev -> main`)

- **PR 및 `dev` 검증 (`.github/workflows/validate.yml`)**: `pull_request`와 `dev` 브랜치 `push` 시 GitHub-hosted ARM64 runner(`ubuntu-24.04-arm`)에서 `pnpm install --frozen-lockfile`, `lint`, `typecheck`, 단위·통합 테스트, Playwright E2E, production build, Docker build, 컨테이너 `/health/ready` 및 Chromium 실행 smoke test를 실행합니다. `**/*.md` 및 `docs/**`만 변경된 경우에는 실행을 건너뜁니다.
- **프로덕션 이미지 및 릴리스 발행 (`.github/workflows/cd.yml`)**: `dev -> main` 승격으로 코드 변경이 `main`에 push되면(`**/*.md` 및 `docs/**` 변경 제외) 최신 `v*` SemVer 태그에서 patch 버전을 자동 증가시켜(기존 태그가 없으면 `v0.1.0`부터 시작) ARM64 이미지를 `ghcr.io/bini59/320_archive:sha-<full-commit-sha>-<unix time>`, `vX.Y.Z`, `latest` 태그로 GHCR에 게시하고, 이미지 push 성공 후 `vX.Y.Z` Git 태그 및 자동 릴리스 노트가 포함된 GitHub Release를 생성합니다. `main` 브랜치에서 `workflow_dispatch`로 실행하면 `bump`(`patch`/`minor`/`major`) 또는 명시적 `version`(예: `v1.2.3`)을 지정해 릴리스할 수 있습니다.
- **k3s/Flux 롤아웃**: `bini59/homelab`(`apps/archive`)의 Flux ImagePolicy가 최신 `sha-<commit>-<ts>` 태그를 선택해 homelab 저장소에 커밋하고 롤아웃합니다(보통 2~3분). self-hosted runner와 호스트 배포 스크립트는 사용하지 않으며, 배포 전 자동 volume 백업도 수행하지 않습니다.

### Local Docker execution

로컬에서 프로덕션 이미지를 직접 빌드·실행해 볼 때는 저장소의 `Dockerfile`을 사용할 수 있습니다.

```bash
docker build -t 320-archive:local .
docker run --rm -p 3000:3000 \
  -e ARCHIVE_DATABASE_PATH=/data/archive.db \
  -e ARCHIVE_STORAGE_ROOT=/data/archives \
  --tmpfs /data:rw,mode=1777 \
  320-archive:local
```

이미지 내부에서 production browser가 정상인지 확인하려면 실행 중인 컨테이너에서 다음 smoke를 실행합니다.

```bash
docker exec <container-id> node --input-type=module -e \
  'import { chromium } from "playwright"; const browser = await chromium.launch(); await browser.close();'
```

### Backup & Restore

SQLite는 WAL 파일을 사용할 수 있으므로 DB 파일만 따로 복사하지 말고, 애플리케이션을 중지한 상태에서 `/data` 디렉터리 전체(DB + `archives/`)를 하나의 아카이브로 백업·복구해야 합니다. 복구 시에는 비어 있는 대상 `/data` 볼륨에 압축을 푼 뒤 소유권을 `1001:1001`로 맞추고, 백업 시점과 호환되는 앱 버전으로 기동해 `/health/ready`와 아카이브 목록·상세 페이지를 확인합니다.
