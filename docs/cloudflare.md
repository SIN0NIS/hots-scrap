# Cloudflare 판 (`cloudflare/`) — hotscrap.com 배포

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](ARCHITECTURE.md).

- `build_cf.py` 가 `site/` + 아이콘(images) + 맵 그림(hots-scrap-assets) + 3D 뷰어(hots_hero_m3) + 릴리스 파일을 `cloudflare/public/`
  으로 모으고 `sin0nis.github.io/…` 주소를 `/`·`/cdn/images/`·`/cdn/assets/`·`/hero3d/`·`/downloads/` 로 바꾼다. **바뀐 파일만** 다시 쓴다.
  배포는 `cloudflare/` 에서 `npx wrangler pages deploy --branch main` (wrangler.toml 이 public·functions 를 같이 올린다).
- `functions/api/feedback.js` 건의함(D1 `hotscrap-feedback`, 비밀값 ADMIN_KEY) · `extra/` 이 호스트 전용 파일(admin/, `_headers`)
  · `github_redirect/` 옛 주소 넘겨주기(GitHub Pages 용).
- 누가 올리나: `.github/workflows/pages.yml` 의 `cloudflare` 작업(Variables `CLOUDFLARE_DEPLOY=1` + Secret `CLOUDFLARE_API_TOKEN`).
  GitHub 가 못 하는 동안은 PC 의 `../hotscrap_xyz/auto_update.py`(작업 스케줄러)가 같은 일을 한다. 둘은 사이트의 `/deploy.json`
  (`by`·`at`)으로 서로를 안다 — GitHub 배포가 12시간 안이면 PC 는 쉰다.
- 건의 단추(`scrap.js` 의 ✉)는 hotscrap.com 에서만 보인다(서버가 거기만 있다).
- 건의함 보기 `hotscrap.com/admin/` — 비밀번호를 한 번 넣으면 그 브라우저가 기억한다(localStorage `admin.key`, 틀린 비밀번호일 때만 지움,
  "이 브라우저에서 비밀번호 잊기" 단추). 남의 PC 에서는 보고 나서 잊기를 누른다.
- 새 건의 알림(2026-12-06): Pages 비밀값이 있을 때만 보낸다 — `NOTIFY_WEBHOOK`(디스코드 웹훅 주소) 또는 `NOTIFY_TG_TOKEN` + `NOTIFY_TG_CHAT`(텔레그램).
  넣는 곳: Cloudflare 대시보드 → Pages `hotscrap` → 설정 → 변수 및 비밀(Production) → 다시 배포. 알림 실패는 삼킨다(건의는 이미 저장됨).

## 짧은 공유 주소 (`/s/<id>`, 2026-12-08)

티어표처럼 상태를 주소에 다 싣는 화면은 공유 주소가 800자를 넘는다. 그래서 긴 주소를 서버(D1)에 맡기고 `hotscrap.com/s/<6글자>` 를 준다.

- 코드: `cloudflare/lib/short.js`(규칙·공용) · `functions/api/short.js`(`POST /api/short {path}` → `{ok,id}`) · `functions/s/[id].js`(`GET /s/<id>` → 302).
  공용 모듈을 `functions/` 밖(`lib/`)에 둔 까닭: `functions/` 안의 파일은 그대로 주소가 된다.
- 화면에서는 `window.scrapShort(긴주소)`(`site/shared/scrap.js`) 하나만 부른다 — 짧은 주소를 주거나, 서버가 없는 곳(로컬 8832·옛 주소)·실패 때는 받은 긴 주소를 그대로 돌려준다. 지금 쓰는 화면은 `tier/` 뿐.
- 지킬 것: **이 사이트 자신의 경로(`/<앱>/?…`)만** 받는다(`PATH_OK`) — 바깥 주소로 넘기는 링크는 만들 수 없다. id 는 주소의 SHA-256 앞부분이라 같은 주소는 늘 같은 id(두 번 공유해도 한 줄).
  한 사람(IP 해시)이 새 링크 1분 10개·하루 100개까지. 표(`short`)는 함수가 처음 쓸 때 스스로 만든다(`schema.sql` 에도 적어 둠) — 다시 세울 때 손댈 것 없음.
- **이미 나간 `/s/<id>` 는 깨뜨리면 안 되는 공개 주소다** — `short` 표를 비우거나 id 만드는 법을 바꾸면 남들이 올려 둔 링크가 죽는다. 긴 주소(`tier/?t=…`)도 계속 읽혀야 한다(짧은 주소가 그리로 넘긴다).
- 로컬 시험: `cd cloudflare && npx wrangler@4 pages dev ../site --port 8788`(포트 8788 이어야 화면이 서버 기능을 켠다) → `http://127.0.0.1:8788/tier/`. 끝나면 `cloudflare/.wrangler/` 를 지운다.
