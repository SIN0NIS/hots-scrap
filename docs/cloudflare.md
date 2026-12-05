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
