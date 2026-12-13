# 고치고 올리는 길 — 여러 곳에서 고쳐도 안 꼬이게

2026-12-06 에 정했다. 그 전까지 이 저장소는 **다섯 곳**이 제각각 고쳤고, 그래서 꼬였다.

| 누가 | 어디서 | 예전에 어떻게 했나 | 무슨 일이 났나 |
|---|---|---|---|
| GitHub 봇 | GitHub 서버 | 6시간마다 자료를 만들어 origin/main 에 push | (정상) |
| PC 자동 갱신 `hotscrap_xyz/auto_update.py` | PC 저장소 폴더 | 로컬 커밋만 하고(push 안 함) **그 폴더를 통째로 Cloudflare 에 배포** | 폴더가 origin 보다 뒤처져 있으면 사이트가 옛 내용으로 되돌아감. "GitHub 가 맡고 있나" 확인이 403 으로 늘 실패해 6시간마다 따로 돌았다 |
| Claude 예약 작업(매일 10시) | PC 저장소 폴더 | 로컬 커밋 → 위 스크립트로 배포, "절대 push 하지 마라" | 같은 일. `git pull --ff-only` 는 폴더가 갈라진 뒤로 조용히 실패 |
| Claude 세션 여러 개 | PC 저장소 폴더 | 같은 폴더의 main 에 저마다 커밋, 올릴 때는 임시 사본에 골라 옮겨 push | 로컬 main 이 origin 과 갈라짐(앞 36 · 뒤 44). 올린 줄 알았던 기능(타임라인 미리보기)이 한 번도 안 올라감 |
| 노트북 예약 작업 | 노트북 저장소 | 위키·도감을 다시 만들어 자동 push | PC 에서 손으로 덧붙인 칸(비례 피해 상한)을 다음 생성이 덮음 |

## 규칙 다섯 줄

1. **정본은 GitHub 의 `origin/main` 하나.** 사이트에 나가는 길은 "origin/main 에 push → GitHub Actions 가 배포" 하나뿐이다.
   어떤 PC 도 자기 폴더를 직접 Cloudflare 에 올리지 않는다(GitHub 에 닿지 않을 때의 비상 배포만 예외 — 그때도 폴더가 origin/main 과 같을 때만).
2. **PC 의 저장소 폴더(`hots_scrap`)는 거울이다.** origin/main 을 따라가기만 한다. 거기서 직접 고치거나 커밋하지 않는다(훅이 막는다).
3. **사람·Claude 의 수정은 작업마다 따로 만든 사본에서.** `python tools/work.py start <이름>` → `../hots_scrap_wt/<이름>`.
   세션마다 자기 사본·자기 포트라 서로의 파일을 건드리지 않는다.
4. **올릴 때는 `python tools/work.py ship`.** 그 사이 올라온 것 위에 내 커밋을 다시 얹고(rebase) → 미리보기·검사 → 확인 → push. 밀리면 스스로 다시 맞춘다.
   같은 파일을 양쪽에서 고쳐 부딪치면 **아무것도 올리지 않고** 어느 파일인지 알려 준다.
5. **자동으로 만드는 자료는 만드는 코드만 고친다.** 생성 파일을 손으로 고치면 다음 자동 갱신이 덮거나 부딪친다
   (`ship` 이 "자동 작업 자리" 라고 알려 준다 — 아래 표).

## 사람·Claude 가 고칠 때

```bash
cd D:/03-Fun/01_Game/03_claude/hots_scrap
python tools/work.py start replay-minimap        # 최신 origin/main 에서 작업 사본을 만든다
cd ../hots_scrap_wt/replay-minimap
python tools/work.py serve                        # 이 사본의 개발 서버(사본마다 다른 포트: 8832~)
# … 고치고, 브라우저로 확인하고 …
git add -A && git commit -m "리플레이: 타임라인 미리보기"
python tools/work.py ship                         # 올라갈 내용을 보여 주고 묻는다(y/N). 올리면 2~4분 뒤 사이트에 나온다
python ../../hots_scrap/tools/work.py done replay-minimap   # 다 올렸으면 사본을 치운다
```

- **push 는 여전히 사용자가 시킬 때만.** 안 올린 작업은 거울이 아니라 `work/<이름>` 가지에 남으므로 main 이 갈라지지 않는다.
  며칠 뒤 이어서 해도 `ship` 이 그때의 최신 위에 얹어 준다.
- `python tools/work.py status` — 거울이 최신인지, 어떤 작업 사본에 안 올린 커밋이 있는지 한눈에.
- Claude 미리보기: `03_claude/.claude/launch.json` 의 `hots-scrap-wt1`~`wt3` 이 포트 8832~8834 의 작업 사본을 연다
  (`work.py serve` 가 사본에 정해 준 포트와 같은 것을 고른다).
- 사용법 사진을 다시 찍을 땐 `GUIDE_PORT=<그 포트> python tools/guide_shots.py <id>`.
- 거울에서 고치던 것이 남아 있으면: 작업 사본을 만들고 그 파일을 복사한 뒤, 거울에서는 `git checkout -- <파일>`.

## 올리기 전에 거치는 문 세 개 (2026-12-06)

| 문 | 어디서 | 무엇을 하나 | 넘으려 하면 |
|---|---|---|---|
| ① 미리보기 | `ship` (PC) | 커밋 목록 · 자리별 파일 수 · 배포가 일어나는지 · 검사 결과를 한 화면으로 보여 주고 **확인을 받는다**. 터미널이면 y/N, Claude 처럼 물을 수 없는 곳이면 보여 주기만 하고 끝난다(종료 코드 3) → 사용자에게 전하고 "올려" 를 받은 뒤 `ship --yes` | `preview` 로 미리 볼 수도 있다(올리지 않음) |
| ② 훅 | `git push` (훅을 건 PC) | main 으로 가는 push 가 이 도구(`ship`·`publish`·`sync --push`)를 거치지 않았으면 막는다 | `--no-verify` 로 넘지 않는다. 다른 가지를 올리는 것은 막지 않는다 |
| ③ 문지기 | GitHub Actions(`pages.yml` 첫 단계) | 사이트에 나갈 파일 **전부**를 검사(`work.py gate`): 금지 파일 · 25MB 초과 · 깨진 JSON · JS 문법 · 충돌 표식 | 걸리면 **배포하지 않고** 이슈("배포 전 검사에 걸려 배포하지 않았습니다")를 연다. 사이트는 앞 판 그대로 |

①②는 훅을 건 PC 에서만 선다(`work.py setup` — 노트북에도 한 번 돌려 두면 좋다). ③은 누가 어디서 올렸든(노트북·봇·GitHub 웹 편집) 반드시 거친다.
자동 작업(`publish`)은 사람이 없으므로 ①의 확인 없이 검사만 하고 올린다 — 대신 ③이 본다.

## 자동 작업이 자료를 만들 때 (PC 자동 갱신 · Claude 예약 작업 · 노트북)

파이프라인은 git 에 없는 `vendor/`(게임 자료 사본)·`raw/`(번역 작업 파일)가 있어야 해서 **거울에서** 돈다. 대신 순서를 지킨다.

```bash
python tools/work.py sync --push          # 1. 거울을 최신으로(올리다 만 자동 커밋이 있으면 얹어 올린다). 실패하면 여기서 멈춘다
python pipeline/run.py auto               # 2. 만들기(묶음은 pipeline/run.py 에)
python tools/work.py publish -m "패치 기록: … (PC 자동 갱신)" site/data site/images    # 3. 커밋하고 바로 올린다
```

- `publish` 는 검사(JSON·금지 파일)를 하고, 커밋하고, 최신 위에 얹어 push 한다. 종료 코드 4 = 올리지 못함(네트워크) — 커밋은 거울에 남고 다음 `sync --push` 가 올린다.
- 제목에 `(PC 자동 갱신)` 이 든 커밋만 남아 있는데 서버가 같은 자료를 먼저 올려 부딪치면, 내 쪽을 접고(`refs/backup/auto-…` 에 보관) 거울을 최신으로 돌린다 — 다시 만들 수 있는 자료라서다.
- 배포는 push 를 받은 GitHub Actions 가 한다. `hotscrap_xyz/auto_update.py` 가 직접 Cloudflare 에 올리는 것은 GitHub 에 닿지 않을 때뿐이다.
- 노트북(위키·도감·그림 길잡이 생성)도 같다: `git pull --rebase` 로 최신에 맞춘 뒤 만들고, `publish`(또는 commit + `git pull --rebase` + push).

## 누가 어느 자리를 쓰나

같은 자리를 두 곳이 쓰지 않으면 부딪칠 일이 없다. **굵은 쪽만** 그 자리를 쓴다.

| 자리 | 쓰는 쪽 | 고치고 싶으면 |
|---|---|---|
| `site/data/patchnotes/**` · `site/data/builds/**` · `site/data/notice.json` · `site/images/**` | **자동 갱신**(GitHub 봇, 못 하면 PC) — `pipeline/run.py` | `pipeline/steps/*.py` 를 고치고 다시 만든다. 번역 문장은 `raw/translate/memory.json`(PC) → `run.py translate-finish` |
| `site/data/hub.json` | **`build_status.py`**(모든 묶음의 끝) | `site/apps.json` 을 고치고 `python pipeline/run.py index` |
| `site/wiki/**` · `site/data/herodex/**` · `site/shared/i18n/common.json` · `site/shared/i18n/wiki/**` | **노트북**(`hots_extract/update_wiki.py`, 예약 작업 `hotscrap-data-watch`) | 생성기를 고친다. PC 에서 급히 직접 고쳤으면 `docs/apps/wiki.md` 에 "생성기에도 넣을 것" 을 적는다 — 안 그러면 다음 생성이 덮는다 |
| `site/maps/book/**` | **노트북**(`그림책.py`) | 생성기 |
| `site/maps/index.html` · `site/maps/img/` | **PC**(`raw/maps_art_src/make_site.py`) | 그 스크립트 |
| `site/donut/code/**` · `site/donut/packs/**` · `site/donut/index.html` | **세부 통계 프로그램 쪽**(`03_도구/…/tools/make_repo.py`·`make_dist`) | 프로그램 폴더에서 고치고 그 도구로 내보낸다(작업 사본에 내보낸 뒤 `ship --data`) |
| `site/dots/data/**` · `list.json` · `dot3d.js` | **PC**(도트 작업 폴더 `30_voxel/만들기/make_site.py`) | 그 폴더에서 고치고 그 도구로 내보낸다. 화면(`index.html`·`dots.js`)은 사람·Claude |
| `site/guide/shots/**` · `shots.json` | **`tools/guide_shots.py`**(사람이 돌림) | 화면을 바꾼 세션이 그 장면만 다시 찍는다 |
| 그 밖의 `site/**`(화면 코드) · `pipeline/` · `tools/` · `docs/` · `cloudflare/` · `.github/` | **사람·Claude**(작업 사본 → `ship`) | — |

`ship` 은 위 "자동 작업 자리" 를 건드린 커밋을 보면 알려 준다(막지는 않는다). 일부러 고친 것이면 `ship --data`.

## 왜 이렇게 하면 안 꼬이나

- **쓰는 곳이 여럿이어도 모이는 곳은 하나**다. 누구든 올리기 직전에 최신 위에 얹으므로(rebase) 남의 것을 덮지 못한다.
- **배포가 한 곳**이라 "누가 마지막에 올렸나" 로 사이트 내용이 바뀌지 않는다. 사이트 = origin/main.
- **작업 사본은 세션마다 따로**라 한 세션의 고치다 만 파일이 다른 세션의 커밋·사진·배포에 섞이지 않는다.
- **안 올린 것은 가지에 보인다.** `work.py status` 한 번이면 "올린 줄 알았는데 안 올라간 것" 이 드러난다.

## 문제가 생기면

| 증상 | 할 일 |
|---|---|
| `main 에는 직접 커밋하지 않습니다` | 거울에서 커밋하려 했다. `work.py start <이름>` 후 그 사본에서 |
| `ship`: "같은 파일을 양쪽에서 고쳐 부딪쳤습니다" | 아무것도 안 올라갔다. 자동 작업 자리면 내 쪽 변경을 빼고 만드는 코드로 다시. 화면 코드면 `git rebase origin/main` 으로 손수 풀고 다시 `ship` |
| `status`: 거울에 안 올린 커밋 | `git -C <거울> log --oneline origin/main..HEAD` 로 무엇인지 보고 — 자동 커밋이면 `sync --push`, 사람 커밋이면 작업 사본으로 옮긴다 |
| `sync`: "커밋 안 한 파일이 새 것과 겹칩니다" | 거울에서 누가 파일을 고쳐 놨다. 작업 사본으로 옮기고 거울은 `git checkout -- <파일>` |
| `ship`: "미리보기만 했습니다" (종료 코드 3) | 정상이다. 보여 준 내용이 맞으면 `ship --yes` |
| `main 은 git push 로 바로 올리지 않습니다` | `git push` 를 직접 쳤다. `ship`(작업 사본) 이나 `publish`(거울의 자동 자료)로 |
| 이슈 "배포 전 검사에 걸려 배포하지 않았습니다" | 이슈에 적힌 ✗ 를 고쳐 다시 올린다. PC 에서 미리 보려면 `python tools/work.py gate` |
| 올렸는데 사이트가 그대로 | `gh run list -w pages.yml -L 3` · `https://hotscrap.com/deploy.json`. 문서·도구만 바꾼 push 는 배포하지 않는다(사이트가 그대로라서) |
| GitHub 가 죽었다 | `hotscrap_xyz/hotscrap 지금 업데이트.bat` — 거울이 origin/main 과 같을 때만 이 PC 가 직접 올린다 |
