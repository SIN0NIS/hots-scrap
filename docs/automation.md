# 자동 갱신 — 누가 · 언제 · 무엇을

> **2026-12-06 바뀐 것**: ① 자료를 만든 쪽은 누구든 **커밋해서 올리고**(`tools/work.py publish`) 배포는 GitHub Actions 가 한다 — PC 가 자기 폴더를 직접 Cloudflare 에 올리던 길은 GitHub 에 닿지 않을 때의 비상용으로만 남았다([WORKFLOW.md](WORKFLOW.md)). ② 단계 순서는 `pipeline/run.py` 의 묶음 한 곳에만 있다(아래 글의 `python pipeline/steps/…` 줄은 그 묶음이 하는 일의 설명으로 읽을 것). ③ 이 PC 에서는 도감을 만들지 않는다(노트북이 만든다).
>
> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다. 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](ARCHITECTURE.md).

**노트북이 하는 일(2026-11-12~)** — Claude 예약 작업 `hotscrap-data-watch`(매일 08시대). 서버는 게임 설치본이 없어 **XML 위키를 못 만든다** — 그래서 노트북이 `update_wiki.py --check` 로 설치본 판을 보고, 새 판이면 `update_wiki.py` 로 영웅 자료부터 위키까지 이 저장소에 다시 만들고, 검사(영웅 수 줄었나·위키 파일 비었나·지운 줄 과다)를 통과하면 **자동으로 커밋·push** 한다(사용자 결정 2026-11-12). 달라진 점은 `docs/wiki-auto-log.md` 에 적는다. 검사에 걸리면 올리지 않고 알린다. 노트북이 꺼져 있던 날은 다음에 켜졌을 때 돈다.

**설치본을 못 올릴 때 — 블리자드 서버에서 XML 받기**(2026-11-24, 사용자 "내가 못 눌러, 온라인에서 못 해?" → "올려"): 배틀넷이 로그인 화면이면 게임이 업데이트되지 않고,
이 노트북의 HeroesDataParser 는 윈도 앱 제어 정책에 막혀 있다(보안 설정 — 건드리지 않는다). 그때는 `python ../HotS/hots_xml/tools/xml_online.py` →
`.github/workflows/extract-xml-online.yml`(손으로 깨우는 작업)이 깃허브 서버에서 블리자드 서버로부터 mods 의 xml·txt·galaxy 등만 꺼내 하루짜리 묶음으로 두고,
도구가 받아 `hots_xml/<판>/` 에 푼 뒤 **바로 깃허브 묶음을 지운다**(게임 원본을 공개 저장소에 남기지 않음). 그다음 `HOTS_INSTALLED_VERSION=<판>` 을 주고 `update_wiki.py`
(`herodex_update.installed_version` 이 설치본 대신 그 판). 새 판에 처음 나온 그림은 이 노트북에서 못 꺼낸다 — 아이콘 저장소가 채운다.
사용자가 시킬 때만 쓴다(예약 작업이 스스로 쓰지는 않는다 — 예약 작업은 '배틀넷 업데이트 필요' 를 알리기만).

**위키 갱신에 같이 묶인 것(2026-12-09)** — `herodex_update.py` 가 도감 뒤에 `tooltip_hidden_auto.py`(툴팁 미표기 자동 감지, 몇 분) 와 `tooltip_hidden.py`(사람이 고른 목록 다시 맞대기)를 부른다.
노트북이 위키를 다시 만들 때마다 `site/data/tooltip_hidden_auto.json`·`tooltip_hidden_all.json`·`tooltip_hidden.json` 도 바뀐다 — 함께 올린다. 자세히는 [apps/wiki.md](apps/wiki.md).
2026-12-12 부터 `map_power.py`(전장 목표 강화, 몇 초)도 같이 돈다 — `site/data/map_power.json` 도 함께 올린다.

**서버(GitHub Actions)가 하는 일** — `.github/workflows/update-patchnotes.yml`, **6시간마다** — cron 은 UTC 00:10·06:10·12:10·18:10 = 한국 09:10·15:10·21:10·03:10
- 확인은 요청 **3개**로 끝난다(한국어 뉴스 1 + 영어 뉴스 1 + GitHub 빌드 목록 1). 새 것이 없으면 그대로 끝난다.
- 블리자드 뉴스에 **한국어 공식 노트**가 새로 뜨면 받아서 파싱하고 색인을 다시 만든 뒤 바로 커밋·푸시한다.
  PC 가 꺼져 있어도 돈다.
- **배포는 직접 깨워야 한다.** `GITHUB_TOKEN` 으로 한 푸시는 다른 워크플로를 깨우지 못한다(재귀 방지 규칙).
  `pages.yml` 은 `push` 로 도는데 봇 푸시는 무시되므로, 커밋한 뒤 `gh workflow run pages.yml` 로 배포를 깨운다.
  (`workflow_dispatch` 와 `repository_dispatch` 만 그 규칙의 예외다.)
- 색인 생성에 필요한 빌드 자료는 **두 개뿐**이라 `ci_prepare.py` 가 heroes-data2 를 얕게 받아 그 둘만 복원한다
  (vendor 전체를 받지 않는다). `vendor/full` 은 캐시한다.
- **새 게임 빌드도 서버가 반영한다.** 변경점(diff) · 빌드메이커 자료 · 아이콘 · 색인 · 허브 상태.
  - 테스트 서버 빌드는 가벼운 길: `fetch_heroes_data.py --data2-only` (옛 저장소 614MB 를 안 받는다.
    옛 저장소는 2026-07 에 멈춰서 builds.json 에 적힌 것을 이어 쓰면 된다 — 전체 경로와 결과가 글자까지 같다)
  - 본 서버 빌드는 변천도(`build_series.py`)가 본 서버 빌드 전부를 훑어야 해서 옛 저장소까지 받는다(한 달에 한두 번).
    러너 안에서 도는 일이라 내 Pages 에는 요청이 가지 않는다.
  - 실패하면 이슈에 "자동 반영 실패"를 적고 그 실행을 실패로 남긴다(메일). 다 끝나 할 일이 없으면 열린 이슈를 닫는다.
- 번역이 필요한 영문 노트만 **이슈로 알린다**(라벨 `auto-update`). 번역은 로컬 예약 작업이 한다.
- **빌드 날짜는 커밋 기록에서 뽑는다 → 얕은 클론이면 날짜가 한 날로 뭉개진다.**
  `fetch_heroes_data.py` 가 얕은 클론을 보면 스스로 `--unshallow` 하고, 못 하면 멈춘다. 이 보호 장치를 빼지 마라
  (2026-09-20: 빌드 7개가 전부 같은 날로 찍혀 공식 노트 3건의 짝이 풀렸었다. `ci_prepare.py` 의 `--depth 1` 클론이 원인).

**저장소는 이것 하나다.** 옛 작업 저장소(`hots_nexus_kor_date260912`)는 은퇴했다 — 번역 작업 파일 `raw/`(git 무시)도 여기로 옮겼다.
거기 자료는 뒤처져 있으니 거기서 파이프라인을 돌리거나 파일을 맞춰 넣지 마라.

**로컬에서 하는 일** — Claude 예약 작업 `hots-scrap-patch-update` (매일 10시대, 앱이 켜져 있을 때)
- 한국어판이 없는 영문 노트 번역
- 내 PC 보관소 쌓기(`archive_builds.py`)
- 서버가 새 게임 빌드 반영에 실패했을 때만 대신 돌리기

**내 PC 보관소** — `python pipeline/steps/archive_builds.py` → `D:/03-Fun/01_Game/03_claude/hots_archive` (저장소 **밖**, GitHub 에 안 올라간다)
- `mirrors/*.git` 원본 저장소 통째 거울(모든 언어·전 기록, 약 200MB). 지우는 동기화(prune)를 하지 않고,
  받을 때마다 `refs/archive/<커밋>` 을 남겨 원본이 기록을 갈아엎어도 옛 커밋이 안 버려진다.
- `builds/hdp4/<버전>/` 옛 형식(2019-10~2026-07) 원본 그대로 · `builds/hdp5/<버전>/` 새 형식은 JSON Patch 사슬을 붙인 **완성본**.
  `2.55.16.97039` 는 두 형식 모두에 있어서 세대별로 폴더를 나눴다. 기본 언어는 kokr + enus.
- 원본이 `"duplicate"` 로 다른 빌드를 가리키면 그 빌드 파일을 담고 `sameAs` 를 적는다. `extracted:false` 는 `noData` 에 적고 다시 안 찾는다.
- 이미 쌓인 것은 건너뛴다(다시 돌려도 0개). `--status` · `--verify` · `--limit N` · `--locales`(원본에 없는 언어는 막는다).
- **원본은 이미 올린 빌드를 나중에 고치기도 한다**(2026-06-13·07-25 에 뿌리 빌드를 고친 전례). 빌드마다 원본 폴더 지문
  (git tree id, 새 형식은 뿌리~여기까지의 `chainId`)을 적어 두고, 달라지면 그 빌드와 **거기 기대는 뒤 빌드**를 다시 만든다.
- 옛 형식은 **원본 바이트 그대로**다. `git archive` 는 윈도우 기본 설정(autocrlf)대로 줄바꿈을 CRLF 로 바꾸므로
  반드시 `-c core.autocrlf=false` 로 꺼낸다. `--verify` 가 파일마다 git blob id 까지 대조한다(2,451개 일치).
- 새 형식의 정확성은 `vendor/full` 복원본과 JSON 대조로 확인했다(9/9 일치). 복원 로직을 바꾸면 다시 대조해라.
- 한 저장소가 막혀도 다른 저장소는 계속 쌓고, 색인은 '다 쓴 뒤 바꿔치기'(+`.bak`)로 저장한다.
- **윈도우 작업 스케줄러에도 물려 있다** — `\HotS Scrap\Archive game data (weekly)`, 토요일 12:00
  (놓치면 다음에 PC 가 켜졌을 때 돈다). Claude 앱이 꺼져 있어도 쌓인다. 관리자 권한 없이 사용자 계정으로만 돈다.
  `pythonw.exe archive_builds.py --log <보관소>/archive.log` — 창 없이 돌므로 결과는 그 기록 파일에 남는다(1MB 넘으면 스스로 줄인다).
  창 없는 프로세스가 git 을 부르면 콘솔 창이 번쩍이므로 `CREATE_NO_WINDOW` 로 부른다. 이 둘을 빼지 마라.
  파이썬을 새로 깔아 경로가 바뀌면 작업의 실행 파일 경로도 고쳐야 한다(`pythoncore-3.14-64\pythonw.exe`).


**아이콘**: 내 이미지 저장소 `SIN0NIS/images`(Pages) 가 맡고, **그 저장소가 스스로 채운다.**
```
hots-scrap  (6시간마다 :10)  fetch_missing_icons.py → site/images/index.json 의 need 에 "부르는데 없는 것"을 적는다
     ↓ (40분 뒤)
images      (6시간마다 :50)  tools/pick_icons.py → need 만 블리자드 서버(CASC)에서 콕 집어 꺼내 넣는다
     ↓ (다음 회차)
hots-scrap  들어온 것은 site/images/ 임시본을 지우고 missing 에서 뺀다
```
- **전부 다시 뽑지 않는다.** 목록에 없는 것만. 빠진 게 없으면 블리자드에 요청 0개.
  전체 추출(`online -e hero:images`)은 게임 데이터까지 읽어야 해서 10분에 1GB 를 넘기고도 안 끝난다 — 쓰지 마라.
  이름으로 콕 집는 `casc-extract online -i` 는 파일 목록 약 250MB + 아이콘 몇 KB, 1~2분.
- **"어디에도 없다"던 옛 특성 아이콘도 게임 파일 속에는 남아 있다**(현재 데이터가 안 부를 뿐이라 다른 추출본에 없던 것).
  2026-09-23 에 21장을 이렇게 되살렸다. HeroesToolChest 에 없다고 게임에 없는 게 아니다.
- 게임에도 없는 이름은 images 의 `manifest.json` → `absent` 에 **서버별로** 빌드와 함께 적고, 그 서버 빌드가 바뀔 때까지 안 찾는다
  (안 그러면 없는 이름 하나 때문에 6시간마다 250MB 를 헛받는다. 한쪽 빌드만 바뀌면 그쪽만 다시 찾는다).
- 한쪽 서버를 못 봐도 다른 쪽은 계속하고, 받아 놓은 것은 올린다. 못 본 서버에는 '없다'고 적지 않는다(다음에 다시 찾게).
- **예약은 스스로 깨워 둔다.** GitHub 은 공개 저장소의 예약 작업을 60일 무활동이면 끈다. images 는 채울 게 있을 때만
  커밋하므로 새 영웅이 몇 달 안 나오면 조용히 멈춘다 — 매 회차 workflow enable API 를 불러 살려 둔다.
- images 쪽은 있는 파일을 **지우지도 덮어쓰지도 않는다.** 이름이 같고 그림만 바뀐 경우는 잡지 않는다(2026-01~09 실측 0건).
  필요하면 PC 설치본으로 전체를 뽑아(18초) 픽셀로 대조한다 — 바이트 비교는 안 된다(같은 그림도 인코더 따라 1바이트 다르다).
- 저장소끼리 넘나드는 토큰이 필요 없게, 꺼내는 일은 images 저장소 **자기 워크플로**가 한다.
- PC 는 거울만 뜬다: 주간 보관소 작업(`archive_builds.py`)이 `hots_archive/mirrors/images.git` 을 갱신한다.
- 작업용 사본: `D:\03-Fun\01_Game\03_claude\01_추출\hots_images` (그림은 안 받은 sparse·blobless 사본 — 도구·워크플로만 고친다).

`python pipeline/steps/fetch_missing_icons.py` 가 여기서 하는 일:
- **확인은 요청 3~5개로 끝낸다.** Pages 가 마지막으로 성공한 배포(deployments+statuses)를 찾고, **그 커밋**의
  파일 목록을 트리 API 로 통째로 받아 대조한다. 절대로 아이콘을 하나씩 HEAD 로 찔러 보지 마라(예전 방식 = 내 Pages 에 요청 1,100개).
- **'올라갔다'와 '서빙된다'는 다르다.** Pages 굽기가 실패하면 git 에는 있는데 404 다. 그래서 임시본을 지우는 판단은
  **배포가 확인됐을 때만** 한다(확인 못 하면 그대로 둔다). 안 그러면 그 아이콘이 통째로 사라진다.
- `site/images/index.json` 에 세 목록을 적는다 — `files`(여기 있는 임시본), `missing`(이미지 저장소에도 여기에도 없는 것 —
  앱은 **아예 안 부른다**), `need`(이미지 저장소가 채워 줄 것).
- **이미지 저장소에 들어온 이름은 `missing` 에서 반드시 뺀다.** 안 빼면 들어온 그림이 영영 안 보인다.
- 급한 임시본: 이미지 저장소가 채우기 전에도 그림이 비지 않게 HeroesToolChest/heroes-images(MIT)에서 받아 `site/images/` 에 둔다.
  이미지 저장소가 내주기 시작하면(또는 아무도 그 이름을 안 부르게 되면) 임시본은 **지운다**(남으면 화면이 계속 임시본을 먼저 부른다).
- 목록은 내려받은 게 없어도 **항상** 다시 쓴다(안 그러면 파일을 지운 뒤 유령 목록이 남는다).
- `missing` 에는 **404 만** 적는다. 429·5xx 같은 일시 오류까지 적으면 그 아이콘은 영영 안 받아진다(종료 코드 3 = 일부 못 받음, 다시 돌리면 된다).

**허브 상태 파일**: `python pipeline/steps/build_status.py`
`site/data/hub.json` 을 만든다. 앱마다 자료 파일 지문을 재서 **바뀐 앱만** 갱신 시각이 움직이므로
가만히 두면 파일이 한 글자도 안 바뀐다(쓸데없는 커밋·배포가 안 생긴다).

