# 전체 지도 — hotscrap.com 을 움직이는 것 전부

2026-12-06 전수조사 기준. "무엇이 무엇을 만들고, 어디서 돌고, 어디에만 있는가". 고치는 길은 [WORKFLOW.md](WORKFLOW.md),
빈 상태에서 다시 세우는 순서는 [REBUILD.md](REBUILD.md).

## 1. 한 장 요약

```
 원료                         만드는 곳                         모이는 곳                    나가는 곳
 ─────────────────────────   ───────────────────────────────   ─────────────────────────   ───────────────────
 블리자드 뉴스 ───────────┐
 HeroesToolChest 게임 자료 ┼→ GitHub Actions(6시간)  pipeline ─┐
 (heroes-data·heroes-data2)│   · 못 하면 PC 자동 갱신 ─────────┤
                           │                                   │
 게임 설치본(XML·그림) ────┼→ 노트북: hots_extract(위키)·      ├→ origin/main ──push──→ GitHub Actions
                           │   hots_xml(도감) · 그림책.py      │   (SIN0NIS/hots-scrap)     pages.yml
                           │                                   │        ↑                     │ build_cf.py 가 모음
 번역 메모리 raw/ (PC) ────┼→ PC: Claude 예약 작업(번역)       │   사람·Claude              │  + images
 손으로 만든 전장 자료 ────┼→ PC: raw/maps_art_src/make_site   │   (작업 사본 → ship)       │  + hots-scrap-assets
 세부 통계 프로그램 ───────┼→ PC: make_repo(코드 팩·보기 화면) ┘                            │  + hots_hero_m3
                           │                                                                │  + 릴리스 파일
 게임 그림(CASC) ──────────┴→ SIN0NIS/images 워크플로(6시간, need 만)                       ↓
                                                                               Cloudflare Pages = hotscrap.com
                                                                               (+ functions/api/feedback → D1)
```

- **정본은 `origin/main`**, 배포는 `pages.yml` 하나. 사이트 = origin/main 의 `site/` + 다른 저장소 셋 + 릴리스 파일.
- 사이트는 **전부 정적 파일**이다. 서버 코드는 건의함(Pages Function + D1) 하나뿐.

## 2. 저장소들 (GitHub `SIN0NIS/…`)

| 저장소 | 무엇 | 사이트에서 | 누가 채우나 |
|---|---|---|---|
| **hots-scrap** | 이 저장소 — 사이트·파이프라인·배포 | `/` | 아래 4절 |
| **images** | 아이콘(362MB) | `/cdn/images/` | 자기 워크플로 `pick-icons.yml`(6시간 :50) — `site/images/index.json` 의 `need` 만 블리자드 CASC 에서. 지우지도 덮어쓰지도 않는다 |
| **hots-scrap-assets** | 고화질 전장 그림(`maps/`)·타일(`maps_hires/`) | `/cdn/assets/` | PC 에서 손으로(`pipeline/steps/build_map_tiles.py` → `hotscrap_xyz/_src/hots-scrap-assets` → push) |
| **hots_hero_m3** | 3D 모델 뷰어(642MB) | `/hero3d/` | PC `hots_hero_web`(이 저장소의 작업본)에서 손으로 |
| **hots-scrap-custom-viewer** | 리플레이 시야 조절 exe(Releases) | `/downloads/HotsReplayView.exe` | PC `03_도구/hots_replay_view` |
| **hots-scrap-obs** | 관전 인터페이스(Releases) | `/downloads/*.StormInterface` | PC `03_도구/히오스_리플레이_세부통계/release/SinonisObs` |
| **hots-scrap-replay-stats** | 세부 통계 프로그램 소스·exe(Releases) | 링크만(자료실) | PC `…세부통계/tools/make_repo.py` |
| HotS_xml2data (비공개) | 게임 XML 해석서 | 안 씀 | PC `hots_xml/tools` |
| hots_map · hots_talent_build_auto_git · Hots_encyclopedia · kor_map 등 | 은퇴(넘겨주기 안내만) | — | — |

배포 때 `cloudflare/build_cf.py` 가 글 파일 속 `sin0nis.github.io/<저장소>/` 주소를 위 경로로 바꾼다 — 소스에는 옛 주소가 그대로 있다.

## 3. 이 저장소 안

| 자리 | 무엇 |
|---|---|
| `site/` | 배포되는 것 전부. 화면마다 폴더 하나(5절) |
| `pipeline/run.py` | 묶음 실행기 — "무슨 일에는 어떤 단계를 어떤 순서로" 가 여기 한 곳에 |
| `pipeline/steps/` · `pipeline/steps.json` | 단계 32개와 단계별 입출력 표 · `pipeline/aliases.json`(영웅·전장 별칭, 손으로) |
| `tools/work.py` · `tools/githooks/` | 고치고 올리는 길(작업 사본·검사·올리기) |
| `tools/` 나머지 | `devserver.py`(개발 서버) · `guide_shots.py`·`guide_app_shot.py`(사용법 사진) · `patch_cards.py`(노트 카드 PNG) · `make_rv.py`(리플 재생 자료 — 세부 통계 프로그램이 가져다 씀) · `responsive_probe.js`(화면 비율 점검) · `replay_holdout.js`(위치 추정 정확도 점검) |
| `cloudflare/` | `build_cf.py`(모으기) · `wrangler.toml` · `functions/api/feedback.js`(건의함) · `schema.sql`(D1) · `extra/`(`_headers`·`admin/`) · `github_redirect/`(옛 주소 넘겨주기) |
| `.github/workflows/` | `pages.yml`(배포) · `update-patchnotes.yml`(6시간 자동 갱신) · `pages-redirect.yml`(옛 주소) · `extract-xml-online.yml`(손으로 깨우는 XML 추출) |
| `docs/` | 이 문서들 · `apps/`(화면별) · `history/`(옛 계획) |
| git 밖(PC 거울에만) | `vendor/`(게임 자료 사본 1GB, 다시 받을 수 있음) · `raw/`(번역 메모리·전장 자료 원본 55MB — **다시 못 만든다**, 7절) |

## 4. 자료가 만들어지는 길 (`site/` 의 자리마다)

`pipeline/steps.json` 이 단계별로 더 자세하다. **다시 만들 수 있나** 가 재구축에서 중요하다.

| 사이트 자리 | 만드는 것 | 원료 | 어디서 | 다시 만들 수 있나 |
|---|---|---|---|---|
| `data/patchnotes/official/` `en/` | `run.py notes-ko`·`notes-en` | 블리자드 뉴스 | 서버·PC | 예(2017~. 그 전 원문은 뉴스에 없음) |
| `data/patchnotes/translated/` | `run.py translate-finish` | `en/` + **`raw/translate/memory.json`** | PC | 메모리가 있어야. 없으면 git 에 있는 것이 전부 |
| `data/patchnotes/builds.json` `diff/` `fills/` `series/` | `run.py builds [--live]` | HeroesToolChest 저장소 둘 | 서버·PC | 예(전체는 `diff --force` 수 분) |
| `data/patchnotes/diff_en/` | `diff_heroes_data_en.py` | 같은 것 + 영어 게임 글 | 서버(새 빌드)·PC | 최근 것만. 2019~2026-07 은 enus 를 따로 받아야 — git 것을 쓴다 |
| `data/patchnotes/index.json` `heroes/` `battlegrounds/` `tips/` `heroes_en/` · `data/notice.json` | `run.py index` | 위의 것들 | 서버·PC | 예(12초, 결과가 git 과 같음을 2026-12-06 확인) |
| `data/patchnotes/glossary.json` | `build_glossary.py` | 97039 판 + 손으로 둔 `raw/gamestrings_enus.json` | PC 손으로 | 사실상 고정 — git 것 |
| `data/patchnotes/roles.json` | `run.py new-hero` | 게임 설치본 | PC | 예 |
| `data/builds/` | `build_talent_data.py`(builds 묶음 안) | heroes-data2 | 서버·PC | 예 |
| `data/hub.json` | `build_status.py`(모든 묶음 끝) | `apps.json` + 자료 지문 | 서버·PC | 예(시각은 지금으로 찍힘) |
| `data/97650/heroes.json` · `data/latest.json` | 옛 파서 결과 — **고정** | — | — | 아니오(git 것). 영웅 id↔이름·역할군의 뿌리, 새 영웅 역할군은 `roles.json` 이 메운다 |
| `images/` | `run.py icons` | SIN0NIS/images 목록 · HeroesToolChest 임시본 | 서버·PC | 예 |
| `wiki/**` | `hots_extract/update_wiki.py` → `wiki_site.py` | 게임 XML · `hots_xml` 해석기 | **노트북** | 노트북에서만(생성기가 git 에 없다) |
| `wiki/splat/` | `02_뷰어/hots_skill_range/tools/build_all.py` → `export_site.py` | 게임 XML(98348 고정)·텍스처 | PC | 예. 다시 만들면 케리건 35° 손 고침을 다시(`docs/apps/wiki.md`) |
| `data/herodex/` | `hots_xml/tools/hero_detail.py` → `build_herodex.py` | 게임 XML | **노트북** | 노트북에서만(이 PC 해석기는 옛 판) |
| `shared/i18n/common.json` `wiki/**` | `build_i18n.py` | 게임 글 · `hots_json` | **노트북** | 노트북에서 |
| `shared/i18n/<화면>.json` | 손으로 | — | 사람·Claude | git |
| `encyclopedia/` | 손으로(영웅 자료는 `hero/<id>.json`) | HotS wiki 번역 | 사람·Claude | git |
| `maps/index.html` `maps/img/` | `raw/maps_art_src/build_maps.py` → `make_site.py` | **`raw/maps_art_src/`**(손으로 만든 전장 자료) · `hots_maps` · `hots_json` | PC | raw 가 있어야 |
| `maps/book/` | `그림책.py --site …` | 길잡이 영상 캡처 | **노트북** | 노트북에서만 |
| `replay/js/data_*.js` `replay/maps_lite/` | 은퇴한 `_끝남/전장도구_옛판/hots_map_replay_viewer/tools/` — 고정. 새 영웅만 `run.py new-hero` 가 덧붙임 | — | PC | 부분만 — git 것 |
| `replay/samples/` | 손으로 둔 예제 리플레이 | — | — | git |
| `donut/` | `…세부통계/tools/make_repo.py`(보기 화면·팩) · `make_dist.py --code`(서명한 코드 팩) | 프로그램 소스 · `catalog_cal` · 서명 열쇠 | PC | 프로그램 폴더와 열쇠가 있어야 |
| `dots/data/` `dots/list.json` `dots/dot3d.js` | `30_voxel/만들기/make_site.py` | 도트 작업 폴더(`02_뷰어/best_qual_m3_date260829/30_voxel`) | PC | 작업 폴더가 있어야 |
| `guide/shots/` | `tools/guide_shots.py` · `guide_app_shot.py` | 돌아가는 사이트 + 크롬 | PC | 예 |
| 그 밖(`index.html`·`builds/`·`patchnotes/`·`replay/`·`tier/`·`library/`·`herodex/*.html`·`shared/*.js`·`apps.json`·`sitemap.xml`) | 손으로 쓴 화면 코드 | — | 사람·Claude | git |

## 5. 화면(앱)

`site/apps.json` 이 목록의 원본이고 허브는 `data/hub.json` 한 장만 읽는다. 전역 바·테마·간이 메뉴얼은 `shared/scrap.js` 한 줄.

| 폴더 | 화면 | 읽는 자료 | 문서 |
|---|---|---|---|
| `index.html` | 허브 | `data/hub.json` · `data/notice.json` | [apps/hub.md](apps/hub.md) |
| `wiki/` | 위키(영웅·전장·시스템·통계·용어·패치) | `wiki/data/` · `data/patchnotes/` · `replay/maps_lite/` | [apps/wiki.md](apps/wiki.md) |
| `herodex/` | 범위 구경 · 칸 통계(첫 화면은 위키로 넘김) | `data/herodex/` | [apps/herodex.md](apps/herodex.md) |
| `encyclopedia/` | 번역 도감 | 자기 폴더 + `data/herodex/` | [apps/encyclopedia.md](apps/encyclopedia.md) |
| `maps/` · `maps/book/` | 전장 도감 · 그림 길잡이 | 자기 폴더 | [apps/maps.md](apps/maps.md) |
| `builds/` | 특성 빌드(본 서버·테스트 서버) | `data/builds/` · `/cdn/images/` | [apps/builds.md](apps/builds.md) |
| `patchnotes/` | 패치 기록 | `data/patchnotes/` | [apps/patchnotes.md](apps/patchnotes.md) |
| `replay/` | 리플레이 뷰어 | 자기 폴더 · `/cdn/assets/maps/` | [apps/replay.md](apps/replay.md) |
| `donut/` | 리플레이 세부 통계 보기(.hsd) + 프로그램이 받는 팩 | 자기 폴더 | [apps/guide.md](apps/guide.md) 의 자료실 절 |
| `dots/` | 도트 3D 뷰어(동작 9개) | 자기 폴더 | [apps/dots.md](apps/dots.md) |
| `tier/` · `library/` | 티어표 만들기 · 자료실 | `data/patchnotes/heroes.json` | — |
| `guide/` | 사용법 · 간이 메뉴얼 | `guide/shots*` | [apps/guide.md](apps/guide.md) |
| `/hero3d/` · `/cdn/…` · `/downloads/` | 3D 뷰어 · 그림 · 내려받기 | 다른 저장소 | 2절 |
| `/admin/` · `/api/feedback` | 건의함 | D1 `hotscrap-feedback` | [cloudflare.md](cloudflare.md) |

## 6. 저절로 도는 것

| 언제 | 무엇 | 어디서 | 쓰는 자리 |
|---|---|---|---|
| 6시간(GitHub 가 실제로는 하루 1~2번으로 줄여 돌린다) | `update-patchnotes.yml` — 확인 3요청 → 새 한국어 노트·새 빌드·아이콘 목록 → push → 배포 깨움 | GitHub | `site/data/patchnotes` `builds` `hub.json` `images` |
| 6시간 :50 | images `pick-icons.yml` — `need` 채움 | GitHub(images) | images 저장소 |
| main 에 `site/**`·`cloudflare/**` push | `pages.yml` — 모아서 Cloudflare 에(바뀐 파일만) | GitHub | hotscrap.com |
| 6시간 + 로그인 10분 뒤 | `hotscrap_xyz/auto_update.py` — GitHub 배포가 12시간 넘게 없을 때만 확인, 새 것이 있으면 만들어 **push**(영문 노트 자동 번역 포함) | PC 작업 스케줄러 `\HotS Scrap\hotscrap.com auto update` | 위와 같은 자리 |
| 매일 10시 | Claude 예약 작업 `hots-scrap-patch-update` — 자동 번역 다듬기 · 보관소 | PC(Claude 앱) | `site/data/patchnotes/translated` · `raw/` |
| 토 12:00 | `archive_builds.py` — 보관소 쌓기 | PC 작업 스케줄러 `\HotS Scrap\Archive game data (weekly)` | `../hots_archive`(저장소 밖) |
| 매일 08시대 | Claude 예약 작업 `hotscrap-data-watch` — 설치본이 새 판이면 위키·도감을 다시 만들어 push | **노트북** | `site/wiki` `site/data/herodex` `docs/wiki-auto-log.md` |

자세한 규칙은 [automation.md](automation.md).

## 7. 저장소 밖 — PC `D:\03-Fun\01_Game\03_claude\`

| 폴더 | 무엇 | 사이트에 주는 것 | git |
|---|---|---|---|
| `hots_scrap` | **거울**(origin/main) + `vendor/` + `raw/` | — | 이 저장소 |
| `hots_scrap_wt/<이름>` | 작업 사본들 | — | 가지 `work/<이름>` |
| `hotscrap_xyz` | PC 자동 갱신(`auto_update.py`·bat 셋) · 배포 토큰 · 건의함 비밀번호 · `_src/`(images·hots-scrap-assets 얕은 복제, 릴리스 파일) | 비상 배포 · 타일 원본 자리 | 없음 |
| `hots_xml` | 게임 원본 XML 창고 + 해석기 `engine/` + 도구 48개(0.75GB) | 도감·위키의 원료(이 PC 것은 옛 판 — 노트북이 최신) | **없음** |
| `hots_json` · `HotS_xml2data` | XML→JSON 결과 · 해석서 | 전장 도감 규칙(`make_rules.py`) · 영어 낱말표 | 없음 · 비공개 저장소(안 올린 105파일) |
| `hots_maps` | 전장 배치 자료(`02_parsed`)·길찾기 | `raw/maps_art_src` 가 읽음 | 없음 |
| `hots_archive` | 게임 자료 보관소(145빌드 + 원본 저장소 거울, 2.3GB) | 세부 통계 팩(`make_pack`)이 읽음 | 없음 |
| `hots_hero_web` | 3D 뷰어 작업본 | `/hero3d/`(GitHub 배포는 hots_hero_m3 복제를, PC 비상 배포는 이 폴더를 쓴다 — `data/anims_all/` 은 이 폴더에만 있다) | hots_hero_m3 |
| `02_뷰어\hots_skill_range` | 인게임 범위 표시 자료 | `site/wiki/splat/` | 없음 |
| `02_뷰어\best_qual_m3_date260829` · `hots_hero` · `hots_hero_each` | 3D 원본·도구(21GB~) | 3D 뷰어 자료 · 고화질 전장 원본 | 없음 |
| `01_추출\mods` · `Work` | 7월 게임 파일 통째(53GB · 17GB) | 3D 뷰어·전장 자료의 원료 | 없음 |
| `01_추출\hots_images` | images 저장소 도구 사본 | — | images |
| `03_도구\히오스_리플레이_세부통계` | 세부 통계 프로그램 정본(`tools/`·`catalog_cal`·`배포/`) · 관전 인터페이스 원본(`Galaxy-Observer-UI/dev/heroes/hots-scrap-obs_*`) | `site/donut/` · 공개 저장소 · 릴리스 | 일부만 |
| `03_도구\hots_replay_view` | 시야 조절 프로그램 | 릴리스 exe | hots-scrap-custom-viewer(안 올린 커밋 1) |
| `세부통계_위치좌표보강` · `세부통계_칼바람시험` | 세부 통계 실험 사본 | 없음(여기서 `make_repo` 를 돌리지 않는 한) | 없음 |
| `C:\Users\sinon\.hotsdonut\code_signing_key.json` | 코드 팩 서명 열쇠 | 이미 나간 exe 가 새 코드 팩을 받는 유일한 길 | 없음 |

**노트북(`C:\claude\…`)에만 있는 것**: `hots_extract`(위키 생성기) · 최신 `hots_xml` 해석기(`judge.py`·`xml_online.py`·`range_audit.py`) ·
`HotS\히오스_3D_튜토리얼\만들기\그림책.py` · `HotS\report\system_cards_en`. 이 PC 에는 없다.

## 8. 한 곳에만 있어서 잃으면 못 되살리는 것

git 원격에 없고 다시 만들 수도 없는 것. 크기가 작으니 **외장 디스크나 비공개 저장소에 사본**을 둘 것(권장 순).

| 무엇 | 어디 | 크기 | 잃으면 |
|---|---|---|---|
| 코드 팩 서명 열쇠 | `~/.hotsdonut/code_signing_key.json` | 1.5KB | 나간 exe 가 새 계산 코드를 영영 못 받는다(exe 재배포 필요) |
| 번역 메모리 | `hots_scrap/raw/translate/`(memory.json·out/) | 2MB | 번역판을 다시 못 만든다(git 의 translated/ 37건은 남음) |
| 전장 도감 원본 | `hots_scrap/raw/maps_art_src/` | 12MB | 전장 도감을 고칠 수 없다(git 의 결과 HTML 은 남음) |
| 해석기 | `hots_xml/engine` `tools` `README.md`(PC·노트북이 서로 다른 판) | 3MB | 도감·위키를 새 패치에 못 맞춘다 |
| 위키 생성기 | 노트북 `hots_extract` | ? | 위키를 다시 못 만든다 |
| 세부 통계 정본 | `03_도구/히오스_리플레이_세부통계/tools`(특히 `catalog_cal` 8MB) | 10MB | 새 빌드 팩을 못 만든다 |
| 관전 인터페이스 원본 | `…/Galaxy-Observer-UI/dev/heroes/hots-scrap-obs_*` | 작음 | 인터페이스를 못 고친다 |
| 범위 표시·전장 배치 도구 | `02_뷰어/hots_skill_range/tools` · `hots_maps/00_scripts` | 0.3MB | 그 자료를 다시 못 만든다 |
| PC 자동 갱신 | `hotscrap_xyz/auto_update.py`·bat | 20KB | 다시 쓰면 됨(이 문서로) |
| 보관소 거울 | `hots_archive/mirrors` | 0.6GB | 원본이 기록을 갈아엎으면 옛 빌드·옛 아이콘을 잃는다 |
| Claude 기억·예약 작업 지시문 | `~/.claude/projects/…/memory` · `~/.claude/scheduled-tasks/` | 0.5MB | 작업 요령을 다시 가르쳐야 |

`03_claude\hotscrap_backup_date261031.zip`(1.09GB)은 2026-10-31 의 통째 사본이다 — 지금은 이것이 유일한 오프라인 백업이다.

## 9. 2026-12-06 전수조사에서 고친 것 · 남긴 것

고친 것
- 올리는 길을 하나로([WORKFLOW.md](WORKFLOW.md)) · `tools/work.py` · main 직접 커밋 막는 훅 · PC 자동 갱신이 직접 배포하지 않게.
- PC 자동 갱신의 "GitHub 가 맡고 있나" 확인이 403 으로 한 번도 성공한 적 없던 것(User-Agent).
- 묶음 순서가 네 군데에 따로 적혀 있던 것 → `pipeline/run.py` 한 곳. 워크플로·PC 자동 갱신이 그것을 부른다.
- `pages.yml`: 사이트가 안 바뀐 push 는 배포하지 않음 · 옛 주소 넘겨주기는 `pages-redirect.yml` 로 분리(잇단 push 에 40번 중 11번 실패하던 것).
- 색인을 다시 만들면 영어판 이력에서 데이터 회차가 빠지던 것(`build_patch_index.py` — 노트 없는 회차의 `diffEn`) · 새 빌드의 영어 변경점을 묶음에 넣음.
- 서버에서 한국어 노트가 오면 색인이 영어 이력 단계에서 멈출 수 있던 것(`SystemExit`) · `ci_prepare.py` 가 heroes-data2 를 늘 갖추게.
- 번역 대상이 37회차 → 224회차로 불어날 뻔한 것(`extract_strings.todo_files`).
- 새 영웅 미니맵 아이콘이 죽은 폴더(`replay/icons`)로 가던 것 → `shared/icons`.
- 번역 원본 7건·번역 메모리에 남아 있던 '유령 광산' → 공식 이름 '죽음의 광산'(생성 파일만 고쳐져 있어 다시 만들면 되돌아갈 참이었다).
- 허브 상태(`hub.json`)에 세부 통계 앱이 빠져 있던 것 · 죽은 단계 `step10_build_hero_data.py` 삭제 · `CLAUDE.md` 58KB → 8KB(화면별 문서로).

남긴 것(알고만 있을 것)
- `adapt_herodata.py` 와 `build_talent_data.py` 에 같은 이름 바꿈 표가 두 벌 · `build_hero_history_en.py` 는 `build_patch_index.py` 의 이력 고리를 베낀 것 — 한쪽을 고치면 다른 쪽도.
- `passive_flags.json` 은 옛 도감에서 뜬 고정 표라 새 영웅 기술은 전부 '액티브' 로 본다.
- `build_glossary.py` 는 97039 판·손으로 둔 파일에 묶여 있고 `../hots_scrap/…` 를 읽는다 — 다시 돌릴 일이 생기면 먼저 고칠 것.
- `build_i18n.py` 의 기본 입력은 노트북 폴더 배치(`../HotS/…`)다.
- `fetch_heroes_data.py` 를 전체로 돌리면 `builds.json` 의 `local-install` 줄이 사라진다(원본이 그 빌드를 올린 뒤에는 괜찮다).
- `raw/maps_art_src/make_bases.py` 가 가리키는 `hots_svg_out`·`hots_minimap_view` 는 `_끝남/전장도구_옛판/` 으로 옮겨졌다.
- `hots_skill_range/tools/xmlindex.py` 는 98348 판에 묶여 있다.
- `/hero3d/` 는 GitHub 배포(저장소 복제)와 PC 비상 배포(작업 폴더)의 내용이 다르다(`data/anims_all/`).
- 03_claude 맨 위의 안 쓰는 것: 빈 `_hs_push2` · 빈 `03_도구\replay_mode_sinonis_date261030` · 무관한 `Cu111_B_NEB` · 낡은 `README.md`·`노트북_안내.md`.
