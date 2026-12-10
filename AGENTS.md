# 320_archive

개인용 웹 아카이브 서비스다. 외부 게시물이 사라지는 상황에 대비해, 보존할 콘텐츠를 저장하고 열람한다.

## Stack

- Next.js 16 / React 19 / TypeScript 7 / pnpm
- Tailwind CSS v4 + `src/app/globals.css`의 자체 디자인 토큰 (2A 스타일)
- SQLite via Node.js built-in `node:sqlite`
- Oracle k3s(`archive` namespace)에 Flux GitOps(`bini59/homelab`)로 배포하고, Cloudflare Tunnel(`oracle-k3s`)이 서비스로 라우팅한다.

## Development flow

- 작업은 `dev-flow`로 시작한다.
- 계획은 `planner`, 구현은 `dev-workflow`, 최종 검토는 `review-gate`, 릴리즈 절차는 `release`를 사용한다.
- Codex 기준으로 작업한다. Claude 전용 구성은 추가하지 않는다.

## graphify

이 프로젝트에는 `graphify-out/` 지식 그래프가 있다.

- 코드베이스 질문은 `graphify-out/graph.json`이 있으면 먼저 `graphify query "<question>"`으로 조사한다.
- 관계 추적에는 `graphify path "<A>" "<B>"`, 개념 확인에는 `graphify explain "<concept>"`를 사용한다.
- 코드 수정 뒤에는 `graphify update .`로 그래프를 갱신한다.

## Deployment

- 브랜치·CI/CD 흐름은 `dev -> main`을 따른다.
  - PR 및 `dev` push: `.github/workflows/validate.yml` (`ubuntu-24.04-arm`, `**/*.md`·`docs/**` 제외)이 `pnpm install --frozen-lockfile`, `lint`, `typecheck`, 단위·통합 테스트, Playwright E2E, `pnpm build`, Docker build, 컨테이너 `/health/ready` 및 Chromium 실행 smoke를 검증한다.
  - `dev -> main` 승격 후 `main` push: `.github/workflows/cd.yml`이 최신 `v*` SemVer 태그에서 patch를 자동 증가시켜(기존 태그가 없으면 `v0.1.0` 시작) ARM64 이미지를 GHCR(`ghcr.io/bini59/320_archive:sha-<commit>-<ts>`, `vX.Y.Z`, `latest`)에 발행하고, push 성공 후 `vX.Y.Z` Git 태그와 GitHub Release(자동 릴리스 노트 포함)를 생성한다. `main`에서 `workflow_dispatch`로 `bump`(`patch`|`minor`|`major`) 또는 명시적 `version` 지정 릴리스도 지원한다.
- 운영 배포는 Oracle k3s의 `archive` namespace(Deployment `archive`, RWO PVC `data`를 `/data`에 마운트)이며, GitOps 저장소 `bini59/homelab`(`apps/archive`)의 Flux ImagePolicy가 최신 `sha-<commit>-<ts>` 태그를 자동 롤아웃한다.
- 외부 노출은 Cloudflare Tunnel(`oracle-k3s`)에서 `http://archive.archive.svc.cluster.local:3000`으로 연결한다. Tunnel ingress/도메인 라우팅과 k3s Secret(`archive/env`, `ghcr-pull`)은 운영자가 별도로 구성하며, 애플리케이션 저장소에 임의의 Tunnel 설정이나 직접 배포 자동화는 만들지 않는다.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
