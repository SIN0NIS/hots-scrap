# 전장 도감 · 그림 길잡이 (`site/maps/`)

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](../ARCHITECTURE.md).

- `site/maps/book/` **그림 길잡이**(2026-12-02) — 15전장 길잡이를 자막마다 그림 한 장으로. **생성물 — 여기서 직접 고치지 마라.**
  `C:\claude\HotS\히오스_3D_튜토리얼\만들기\그림책.py --site C:/claude/hots_scrap/site/maps/book` 이 만든다(그림 854×480 WebP 595장 · 약 21MB).
  게임 화면 그림은 이 가벼운 판만 공개(사용자 결정) — 원본 화질·길잡이 영상은 올리지 않는다. 전장 도감 제목 옆 '그림 길잡이 →' 단추는
  `raw/maps_art_src/make_site.py` 가 끼운다(다시 만들어도 남음).

## 만드는 법과 성장 숫자 (2026-12-12)

- `site/maps/index.html` 도 **생성물 — 직접 고치지 않는다.** 원천은 PC 의 `hots_scrap/raw/maps_art_src/`(git 에 없음). 작업 사본에 쓰게 자리를 꼭 적는다(거울에 쓰지 않게 막아 두었다):

      python make_objs.py --repo <작업 사본>          # 성장표 objs.json (작업 사본의 map_power.py 를 불러 쓴다)
      python build_maps.py                            # maps_art.html
      python make_site.py --site <작업 사본>/site      # site/maps/index.html · img/

  화면 글과 셈은 `demo_block.js`(계산 · 보상과 효과 · 성장 한계), 규칙 글은 `rules.json`·`flows.json`(← `make_rules.py`·`patch_flows3.py`).
  2026-12 까지 사이트 파일에만 직접 넣었던 것(og 메타 · 패치 이력/고화질 지도 단추 · `?bg=` 주소 · 그림 길잡이 단추)은 원천으로 옮겼다 — 다시 만들어도 남는다.
- **성장 숫자는 위키 '전장 목표 강화'(`site/data/map_power.json`)와 같은 코드로 셈한다** — `pipeline/steps/map_power.py` 의 `by_minute`. 규칙은 그 파일 머리글과 [wiki.md](wiki.md).
  2026-12-12 에 고친 것: 첫 칸이 빈 성장표(대부분)를 1분 늦게 셈 · 탈것 기술(용기사 · 수호자) 성장 빠짐 · 과성장 식물이 오른다고 적음(생명 1,800 고정) · 해골을 100개까지 넣을 수 있었음(팀마다 55개까지) ·
  이긴 불멸자 남은 생명 하한 50.5%(근거 없음 — 절반은 첫 결투에서 자리를 옮기는 조건일 뿐) · 알터랙 핵을 공통 핵 값으로 셈(장군 생명 20,000, 보호막 없음).
  고친 뒤 도감이 싣는 값 52가지 × 0~60분, 해골 0~55개 배율을 `map_power.json` 과 전부 견줘 일치를 확인했다. 성장을 건드리면 다시 견줄 것.
- 성장이 멈추는 급(눈금 ▲·'성장 한계')은 `demo_block.js` 의 `성장끝`·`핵끝` 에 손으로 적혀 있다 — 게임 판이 바뀌어 표가 달라지면 같이 고친다.
- 해골 겹은 게임처럼 1/4096 단위로 셈한다(`⌊(5289s − 22s²)/4096⌋`). 소수 그대로 셈하면 46·54개에서 한 겹 적게 나온다.
