# HotS Scrap — 작업 규약 (Claude 용)

사이트 **https://hotscrap.com** (Cloudflare Pages). 이 저장소(`SIN0NIS/hots-scrap`)의 `origin/main` 이 정본이고,
거기에 push 되면 GitHub Actions 가 배포한다. 옛 주소 sin0nis.github.io/hots-scrap 은 같은 경로로 넘겨주기만 한다.

이 파일은 **늘 지킬 것만** 적는다. 화면별 사정은 고칠 때 아래 표의 문서를 읽는다(예전에는 전부 여기 있어 58KB 였다).

## 1. 고치고 올리는 길 — 반드시 이 길로 (전문 [docs/WORKFLOW.md](docs/WORKFLOW.md))

여러 세션·자동 갱신·노트북이 같은 저장소를 고친다. 길이 하나가 아니면 꼬인다(2026-12 에 실제로 꼬였다).

- **PC 의 `hots_scrap` 폴더는 거울이다 — 거기서 고치거나 커밋하지 않는다**(훅이 막는다).
- 수정은 작업 사본에서: `python tools/work.py start <이름>` → `../hots_scrap_wt/<이름>` 에서 고치고 커밋.
  미리보기는 그 사본에서 `python tools/work.py serve`(사본마다 포트 8832~, Claude 는 launch 구성 `hots-scrap-wt1`~`3`).
- 올리기: `python tools/work.py ship` 은 먼저 **올라갈 내용(커밋·자리별 파일·배포 여부·검사)을 보여 주고 멈춘다**(종료 코드 3).
  그 내용을 사용자에게 알기 쉽게 전하고 **"올려" 를 받은 뒤에만** `ship --yes`. push = 2~4분 뒤 배포.
  `git push` 로 main 에 바로 올리지 않는다(훅이 막는다. `--no-verify` 로 넘지 않는다).
  배포 직전에 서버가 같은 검사를 한 번 더 한다(`work.py gate`) — 걸리면 배포하지 않고 이슈가 열린다.
  끝나면 `python <거울>/tools/work.py done <이름>`.
- 자동으로 만든 자료(패치 기록·번역·아이콘)는 거울에서 `work.py sync --push` → `pipeline/run.py <묶음>` → `work.py publish -m … <경로>`.
- **어떤 PC 도 자기 폴더를 직접 Cloudflare 에 올리지 않는다**(GitHub 에 닿지 않을 때의 `hotscrap_xyz/auto_update.py` 비상 배포만 예외).
- **생성 파일을 손으로 고치지 않는다** — 만드는 코드를 고친다. 누가 어느 자리를 쓰는지는 WORKFLOW.md 의 표.
- 시작할 때 `python tools/work.py status` 로 거울·작업 사본·안 올린 커밋을 본다.

## 2. 검증하고 나서 커밋

1. 작업 사본의 개발 서버(no-cache)로 허브(`/site/`) + 고친 화면을 연다. 콘솔 오류 0 · 다크/라이트 · 폰 폭(360px) · 영어판.
   - 콘솔은 **새 탭에서** 본다(같은 탭은 앞 페이지 오류가 남는다).
   - 스크립트를 손댔으면 **반드시 브라우저 콘솔로** 확인한다(파이썬 `esprima` 는 `const` 중복을 못 잡고 `?.`·`??` 를 오탐한다).
   - 스크립트를 통째로 바꿔치기했으면 블록이 두 벌 남지 않았는지 함수·상수 이름 중복을 센다.
2. 검증이 끝난 뒤에만 커밋한다(한국어 제목, `앱: 내용`).
3. `shared/`(scrap.js·scrap.css·search.js·shape.js·i18n.js)를 고쳤으면 **전 화면 회귀 확인**.
4. 화면을 바꿨으면 사용법의 그 장면을 다시 찍고(`tools/guide_shots.py <id>`), 글을 고쳤으면 영어 낱말표(`site/shared/i18n/<화면>.json`)에 한 줄.

## 3. 하지 말 것

- 이 PC 에서 `pipeline/steps/herodex_update.py`·`build_herodex.py` 를 돌리지 않는다 — 이 PC 의 `../hots_xml` 해석기는 사이트 도감보다 옛 판이라 덮으면 칸이 사라진다. 위키·도감은 노트북이 만든다.
- 파이썬 단계를 **동시에 여러 개 띄우지 않는다**(PC 과부하로 꺼진 적이 있다). 전체 재생성(`--force`)은 단독으로, 꼭 필요할 때만.
- 올리지 않는 것: 경기 파일(`.hsd`·`.StormReplay` — 선수 이름), 게임 원본(m3·dds·XML 묶음), 실행 파일, 비밀값(`../hotscrap_xyz/token/`·`ADMIN_KEY.txt` — 화면에 꺼내지도 않는다). `ship` 이 검사한다.
- exe·zip 은 **Releases 페이지로만** 링크한다(`releases/latest/download/…` 직접 링크 금지).
- 레벨 성장치는 `(+4%)` 로만 적는다(per level·레벨당 금지).
- 무료 범위만 쓴다(Cloudflare R2·유료 기능 켜지 않기). 요청 수·내려받는 양을 아낀다.
- 아이콘 CDN 은 Pages 주소(`sin0nis.github.io/images/…` → 배포 때 `/cdn/images/` 로 바뀜). raw.githubusercontent 금지(429).

## 4. 격리 규약

- 앱은 자기 폴더 안에서 완결. 앱 간 함수·전역·이벤트 공유 금지, 이동은 URL 쿼리로만
- localStorage 키는 `앱id.` 접두사 (`builds.*`, `replay.*`, 전역 테마만 `scrap.theme`)
- `data/` JSON 스키마는 추가 전용 (필드 개명·삭제 금지)
- 중량 자산(m3·dds·고화질 맵)은 저장소에 넣지 않음. 단일 파일 100MB 초과 금지
- 아이콘 CDN 은 Pages 주소(`sin0nis.github.io/images/...`), raw.githubusercontent 금지(429)
- **무료 호스팅이라 요청 수와 내려받는 양을 아낀다.** 이미지 주소는 첫 시도가 맞는 것으로 둔다
  (실패 후 폴백은 아이콘 수만큼 404 를 낳는다). 큰 데이터는 화면이 실제로 쓰는 것만, 언어·판별로 쪼개 둔다
  - 없을 수도 있는 파일은 **부르기 전에 알 수 있게** 해 둔다(`heroes.json` 의 `noSeries`, `images/index.json` 의 `missing`)
  - 지금 안 쓰는 것은 받지 않는다: 탭은 보고 있는 탭만, 외부 CDN 은 그 기능을 쓸 때만 (`needHtml2Canvas`)
  - 같은 정보를 두 파일에서 받지 않는다. 받는 중인 요청도 기억해 두 번 나가지 않게 한다
  - 테마별로 파일을 둘 받지 말고, 한 파일을 CSS 로 바꿔 쓴다
- 인코딩 UTF-8(BOM 없음). 큰 단일 파일 HTML 은 Edit 로 부분 수정만 (통째로 다시 쓰지 않기)

## 5. 어디를 고치나 → 무엇을 읽나

| 고칠 곳 | 읽을 문서 |
|---|---|
| 전체 지도(무엇이 무엇을 만들고 어디서 도나) | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 빈 상태에서 사이트를 다시 세우기 · 새 PC 준비 | [docs/REBUILD.md](docs/REBUILD.md) |
| 자동 갱신(GitHub 6시간 · PC 예비 · 노트북 · 아이콘 · 보관소) | [docs/automation.md](docs/automation.md) |
| 파이프라인 묶음·단계 | `python pipeline/run.py list` · [pipeline/steps.json](pipeline/steps.json) |
| 허브 `site/index.html` · apps.json · 최근 소식 | [docs/apps/hub.md](docs/apps/hub.md) |
| 특성 빌드 `site/builds/` | [docs/apps/builds.md](docs/apps/builds.md) |
| 위키 `site/wiki/`(생성물 — 노트북) · 인게임 범위 표시 | [docs/apps/wiki.md](docs/apps/wiki.md) |
| 범위 구경·칸 통계 `site/herodex/` · `site/data/herodex/` | [docs/apps/herodex.md](docs/apps/herodex.md) |
| 번역 도감 `site/encyclopedia/` | [docs/apps/encyclopedia.md](docs/apps/encyclopedia.md) |
| 패치 기록 `site/patchnotes/` · 변경점 엔진 · 번역 | [docs/apps/patchnotes.md](docs/apps/patchnotes.md) · [docs/patchnotes-guide.md](docs/patchnotes-guide.md) |
| 리플레이 뷰어 `site/replay/` · 외부 연동 주소 | [docs/apps/replay.md](docs/apps/replay.md) |
| 전장 도감·그림 길잡이 `site/maps/` | [docs/apps/maps.md](docs/apps/maps.md) |
| 도트 3D 뷰어 `site/dots/`(자료는 PC 의 도트 작업 폴더가 만든다) | [docs/apps/dots.md](docs/apps/dots.md) |
| 사용법 `site/guide/` · 간이 메뉴얼 · 사진 찍기 | [docs/apps/guide.md](docs/apps/guide.md) |
| 전역 바·테마·검색기·범위 그림 `site/shared/` · 화면 비율 점검 | [docs/apps/shared.md](docs/apps/shared.md) |
| 배포(Cloudflare)·건의함 `cloudflare/` | [docs/cloudflare.md](docs/cloudflare.md) |
| 사용자가 직접 하는 일(수동 갱신·새 패치 당일·문제 해결) | [docs/operations.md](docs/operations.md) |
| 관리 요령(평소 습관·Claude 에게 시키는 법·이상할 때 보는 순서) — 사용자용 | [docs/TIPS.md](docs/TIPS.md) |

새로 알게 된 함정·사용자 결정은 **그 화면의 문서에** 적는다(여기가 아니라). 여기에는 모든 작업에 걸리는 규칙만 더한다.

## 6. 깨뜨리면 안 되는 공개 주소

- 리플레이: `replay/?src=<URL>`(`?replay=` 동일) — 허용 호스트는 `replay/js/main.js` 의 `SRC_ALLOW`
- 빌드: `builds/?b=[T코드,영웅]` · `builds/?hero=<hyperlinkId>` · `builds/?hero=<한글>&picks=이름|이름`
- 사용법 한 단락: `guide/?p=<단락 id>` · 번역 도감: `encyclopedia/?hero=<id>` · 위키: `wiki/#h.<영웅>`
- 짧은 공유 주소: `/s/<id>`(서버 D1 의 `short` 표 — 비우지 않는다) · 티어표: `tier/?t=…&n=…&d=…` — [docs/cloudflare.md](docs/cloudflare.md)
- 세부 통계 프로그램이 받는 것: `donut/code/latest.json` · `donut/code/*.cpk` · `donut/packs/<빌드>.pack.gz`
