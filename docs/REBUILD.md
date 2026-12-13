# 빈 상태에서 지금 사이트까지 — 다시 세우는 순서

"아무 자료도 없다" 에서 hotscrap.com 의 지금 모습까지 가는 길. 무엇이 무엇에 기대는지는 [ARCHITECTURE.md](ARCHITECTURE.md).

먼저 알아 둘 것: **사이트 자료는 세 가지**로 나뉜다.

| 갈래 | 뜻 | 예 | 다시 세울 때 |
|---|---|---|---|
| ㉮ 공개 원료에서 다시 만들 수 있다 | 누구나 받을 수 있는 원료 + 이 저장소의 코드 | 패치 노트·변경점·변천도·빌드 자료·색인·아이콘 목록·허브 상태 | 아래 3단계 — PC 없이 GitHub 러너에서도 된다 |
| ㉯ 내 PC·노트북의 도구와 원본이 있어야 한다 | 게임 설치본, 저장소 밖 도구, 손으로 모은 원본 | 위키·도감·범위 표시·전장 도감·그림 길잡이·번역판·세부 통계 팩·3D 뷰어 | 4단계 — 그 도구·원본이 살아 있어야 한다(ARCHITECTURE 8절) |
| ㉰ 손으로 쓴 것 | 화면 코드, 사용법 글, 번역 도감, 영어 낱말표, 예제 리플레이, 고정 표 | `site/*.html`·`shared/`·`encyclopedia/`·`data/97650/heroes.json` | git 이 유일한 원본 — 다시 만드는 법이 없다 |

그래서 현실의 답은 한 줄이다: **git 이 살아 있으면 `git clone` 이 곧 지금 사이트다.** 아래는 그보다 더 잃었을 때,
그리고 "자료 폴더를 비우고 처음부터 다시 만들면 같은 것이 나오는가" 를 확인하는 순서다.

## 0. 준비물

| 무엇 | 왜 | 어디에 필요한가 |
|---|---|---|
| git · GitHub CLI(`gh auth login`) | 저장소·워크플로·릴리스 | 전부 |
| Python 3.12 이상 + `pip install requests beautifulsoup4 jsonpatch` | 파이프라인 ㉮ | 서버·PC |
| `pip install pillow playwright mpyq heroprotocol` + PC 에 크롬 | 그림 굽기 · 사용법 사진 · 리플 재생 자료 | PC |
| Node 22(`C:\Program Files\nodejs`) | wrangler(배포) · `work.py` 의 JS 문법 검사 | 배포하는 곳 |
| .NET + `dotnet tool install -g HeroesDataParser`(새 영웅이 나오면 `update`) | 게임 설치본·블리자드 서버에서 꺼내기 | PC ㉯ |
| 히오스 설치본(본 서버 · 테스트 서버) — 배틀넷이 켜져 있어야 새 판으로 올라간다 | 도감·역할군·리플레이 영웅표·범위 표시 | PC ㉯ |
| Cloudflare 계정 · 도메인 | 호스팅 | 1단계 |

## 1. 호스팅부터 (사이트가 통째로 없어졌을 때)

1. **저장소**: `SIN0NIS/hots-scrap`(이것) · `images` · `hots-scrap-assets` · `hots_hero_m3` 가 GitHub 에 있어야 한다.
   릴리스: `hots-scrap-custom-viewer`(HotsReplayView.exe) · `hots-scrap-obs`(*.StormInterface). 없으면 `pages.yml` 의 그 줄이 실패한다.
2. **Cloudflare Pages 프로젝트** `hotscrap`(직접 올리기 방식 — Git 연결 아님): `cloudflare/` 에서
   `npx wrangler pages project create hotscrap --production-branch main`.
3. **건의함 DB**: `npx wrangler d1 create hotscrap-feedback` → 나온 id 를 `cloudflare/wrangler.toml` 의 `database_id` 에 →
   `npx wrangler d1 execute hotscrap-feedback --remote --file schema.sql` → 관리 비밀번호 `npx wrangler pages secret put ADMIN_KEY --project-name hotscrap`.
4. **도메인**: Pages 프로젝트에 `hotscrap.com`·`www` 를 붙이고, 존의 Browser Cache TTL 을 'Respect Existing Headers' 로
   (`cloudflare/extra/_headers` 가 캐시를 정한다).
5. **GitHub 가 배포하게**: 저장소 Settings → Secrets `CLOUDFLARE_API_TOKEN`(Account > Cloudflare Pages > Edit) · Variables `CLOUDFLARE_DEPLOY=1`.
   계정 id 는 `pages.yml` 과 `hotscrap_xyz/auto_update.py` 에 적혀 있다 — 계정이 바뀌면 둘 다.
6. **옛 주소 넘겨주기**(선택): 저장소 Pages 를 GitHub Actions 방식으로 켜고 `pages-redirect.yml` 을 한 번 돌린다.
7. main 에 push 하거나 `gh workflow run pages.yml` → 2~4분 뒤 `https://hotscrap.com/deploy.json` 에 `by: github-actions`.

## 2. PC 한 대를 작업할 수 있게

```bash
mkdir D:/03-Fun/01_Game/03_claude && cd D:/03-Fun/01_Game/03_claude        # 폴더들이 형제 경로로 서로를 찾는다
git clone https://github.com/SIN0NIS/hots-scrap hots_scrap                   # 거울
cd hots_scrap && python tools/work.py setup && python tools/work.py status   # main 직접 커밋 막는 훅
python tools/devserver.py 8801                                               # http://localhost:8801/site/ — 여기까지면 사이트가 뜬다
```

- 자동 갱신을 이 PC 에 둘 때만: `../hotscrap_xyz/`(`auto_update.py`·bat 셋 — 백업에서, 없으면 ARCHITECTURE 6절대로 다시 쓴다) +
  `token/<이름>.txt`(Cloudflare API 토큰) → `자동 갱신 켜기.bat`. **자동 갱신은 한 PC 에만.**
- 보관소 작업(토 12:00)은 등록 스크립트가 없다 — 작업 스케줄러에 `pythonw.exe <거울>\pipeline\steps\archive_builds.py --log <보관소>\archive.log` 를 손으로.
- Claude 예약 작업·기억은 `~/.claude/scheduled-tasks/`·`~/.claude/projects/<경로 이름>/memory/` 를 옮긴다.
- ㉯ 를 하려면 ARCHITECTURE 7절의 형제 폴더들을 같은 자리에(백업에서).

## 3. ㉮ 공개 원료에서 자료 다시 만들기

`site/data/patchnotes`·`site/data/builds`·`site/images`·`site/data/hub.json` 이 비었다고 치고. **한 번에 한 줄씩, 끝난 것을 보고 다음으로.**
거울에서 돌린다(시작 전에 `python tools/work.py sync`).

| # | 명령 | 하는 일 | 받는 양 · 시간 |
|---|---|---|---|
| 1 | `python pipeline/steps/fetch_official_patchnotes.py` 그리고 `… --en` | 블리자드 뉴스의 패치 노트 원문 전부(한·영) → `raw/official*/` | 요청 ~450개(쉬엄쉬엄 받는다), 12MB |
| 2 | `python pipeline/steps/parse_official_patchnotes.py` 그리고 `… --en` | → `official/`(187) · `en/`(224). `glossary.json`·`aliases.json`·`data/97650/heroes.json`·`replay/js/data_maps.js` 가 있어야 한다(㉰) | 1~2분 |
| 3 | `python pipeline/steps/fetch_heroes_data.py` | HeroesToolChest 저장소 둘 → `vendor/` · `builds.json`(빌드 145개와 날짜) | **614MB + 10MB**, 수 분. 얕은 복제 금지(날짜가 뭉개진다 — 스스로 막는다) |
| 4 | `python pipeline/steps/diff_heroes_data.py --force --ptr` | 빌드 사이 변경점 전부 → `diff/`·`fills/` | 수 분, **단독으로** |
| 5 | `python pipeline/steps/diff_heroes_data_en.py` | 영어 변경점 — heroes-data2 에 있는 최근 빌드만 | 1분. 2019~2026-07 것은 ㉰(git) |
| 6 | `python pipeline/steps/build_series.py` | 영웅별 변천도 → `series/` | 수 분 |
| 7 | `python pipeline/steps/build_talent_data.py` | 빌드메이커 자료 → `data/builds/` | 10초 |
| 8 | `python pipeline/run.py translate-finish --at <날짜>` | 번역판 37건 → `translated/` — **`raw/translate/memory.json` 이 있어야**(㉯). 없으면 git 의 것을 되살린다 | 1분 |
| 9 | `python pipeline/run.py icons` | 아이콘 목록 → `site/images/index.json` | 요청 3~5개 |
| 10 | `python pipeline/run.py index` | 색인·영웅/전장별 이력·말풍선·최근 소식·허브 상태 | 12초 |

확인: `git status --short site` 가 비면(또는 시각·열쇠 순서만 다르면) 같은 것이 나온 것이다. 2026-12-06 에 10번을 실제로 돌려
git 의 자료와 내용이 같음을 확인했다(1~7번은 PC 부하 때문에 통째로는 다시 돌리지 않았다 — 평소 자동 갱신이 조금씩 돌리는 바로 그 단계들이다).

평소에는 이 표가 필요 없다: `python pipeline/run.py auto` 가 새 것만 골라 한다.

## 4. ㉯ 내 도구·원본이 있어야 하는 것

위에서부터 — 뒤의 것이 앞의 것을 읽는다. 각 폴더의 README 가 자세하다.

| # | 무엇 | 어디서 · 명령 | 필요한 것 | 사이트 자리 |
|---|---|---|---|---|
| 1 | 게임 원본 XML | `hots_xml`: `python tools/extract_xml.py [--ptr]` (설치본이 옛 판이면 노트북의 `tools/xml_online.py` → `extract-xml-online.yml`) | 설치본 · HDP | (원료) |
| 2 | 영웅 상세 → 도감 자료 | **노트북**: `python ../hots_extract/update_wiki.py` 한 줄(안에서 `herodex_update.py` → `hero_detail.py --all` → 검수 → `build_herodex.py`) | 최신 해석기(노트북) | `data/herodex/` |
| 3 | 위키 | 같은 한 줄이 이어서(`wiki_build` → `wiki_page` → `wiki_changes` → `wiki_site`) | `hots_extract`(노트북) | `wiki/**` · `docs/wiki-auto-log.md` |
| 4 | 영어 낱말표 | **노트북**: `python pipeline/steps/build_i18n.py` | `HotS/hots_xml`·`hots_json`·`report/system_cards_en` | `shared/i18n/common.json`·`wiki/` |
| 5 | 인게임 범위 표시 | PC `02_뷰어/hots_skill_range`: `python -I tools/build_all.py` → `python -I tools/export_site.py` — **거울의 site/wiki/splat 에 바로 쓴다**: 작업 사본으로 옮겨 올릴 것. 케리건 35° 다시 | `hots_xml/2.57.0.98348` · best_qual · 3번의 결과 | `wiki/splat/` |
| 6 | 역할군 · 리플레이 영웅표 | `python pipeline/run.py new-hero` | 설치본 · HDP · Pillow | `patchnotes/roles.json` · `replay/js/data_*.js` · `shared/icons/` |
| 7 | 전장 배치 자료 | PC `hots_maps`: README 의 여덟 줄(`identify` → `extract` → `footprints` → `parse` …) | 설치본 · `01_추출/mods` | (원료) |
| 8 | 전장 도감 | 거울 `raw/maps_art_src`: `python build_maps.py` → `python make_site.py` | **`raw/maps_art_src/`** · `hots_maps` · `hots_json` | `maps/index.html` · `maps/img/` |
| 9 | 그림 길잡이 | **노트북**: `그림책.py --site <저장소>/site/maps/book` | 길잡이 캡처(노트북) | `maps/book/` |
| 10 | 세부 통계 팩·보기 화면 | PC `03_도구/히오스_리플레이_세부통계/tools`: `python make_pack.py <빌드>` → `python make_dist.py --code` → `python make_repo.py`(거울의 site/donut 에 쓴다 → 작업 사본으로 옮겨 `ship --data`) | `catalog_cal` · 서명 열쇠 · `hots_archive` | `donut/` |
| 11 | 고화질 전장 타일 | `python pipeline/steps/build_map_tiles.py` → `hotscrap_xyz/_src/hots-scrap-assets` 에서 commit·push | best_qual `imag_map_hires`(775MB) | `/cdn/assets/maps_hires/` |
| 12 | 3D 뷰어 | PC `hots_hero_web`: `build_heroes.py` → `build_variations.py` → `tools/build_web.py` → `build_icons.py` → push(hots_hero_m3) | `01_추출/mods`(53GB) · `02_뷰어/hots_hero` | `/hero3d/` |
| 12-1 | 도트 3D 뷰어 | PC `30_voxel`: `만들기/build.py` → `만들기/make_site.py <작업 사본>/site` → `ship` | `best_qual_m3_date260829`(원본 m3) | `site/dots/` |
| 13 | 아이콘 저장소 | 저절로(images 워크플로). 통째로 잃었으면 `hots_archive/mirrors/images.git` 에서 되살린다 | 보관소 거울 | `/cdn/images/` |
| 14 | 사용법 사진 | 개발 서버를 띄우고 `python tools/guide_shots.py`(전부) · `python tools/guide_app_shot.py` | 크롬 · `GUIDE_HSD`(이름 가린 경기) · 프로그램 폴더 | `guide/shots/` |

## 5. 끝났는지 보기

```bash
python tools/work.py status                       # 거울 최신 · 안 올린 것 없음
python pipeline/run.py check                      # 새로 할 일 없음(종료 0)
python pipeline/steps/ci_prepare.py --check       # 색인에 필요한 두 빌드 있음
python pipeline/steps/fetch_missing_icons.py --check
gh run list -w pages.yml -L 1                     # 마지막 배포 성공
```
그리고 사이트를 연다: 허브 · 위키(영웅 하나) · 특성 빌드(본 서버/테스트 서버) · 패치 기록(달력 보기) · 리플레이(예제 하나) ·
전장 도감 · 세부 통계 · 사용법 — 콘솔 오류 0, 영어판, 폰 폭.

## 6. 잃지 않으려면

다시 못 만드는 것은 ARCHITECTURE 8절의 표다. 전부 합쳐도 수십 MB 다(보관소 거울 0.6GB 제외) —
비공개 저장소 하나나 외장 디스크에 주기적으로 사본을 두면 4단계가 "백업에서 꺼내기" 로 끝난다.
