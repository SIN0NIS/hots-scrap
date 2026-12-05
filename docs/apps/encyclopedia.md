# 번역 도감 (`site/encyclopedia/`)

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](../ARCHITECTURE.md).

- `site/encyclopedia/index.html` 영웅 도감 (HotS wiki 번역) — **단일 파일(4MB, 위키 자료 내장)**, 직접 편집
  - **2026-11-12 영웅마다 나눔**: 기술·특성(abilities·talents·subAbilities)과 위키 상세 칸은 `encyclopedia/hero/<id>.json` 에 있다(`pipeline/steps/split_encyclopedia.py`). 화면은 영웅을 열 때 그 영웅 것만 받는다(index.html 의 hero-split 코드가 renderHeroPage 를 감쌈). index.html 은 0.8MB(압축 191KB, 예전 814KB). 기술·특성을 고칠 땐 hero/<id>.json 을 고친다. `?hero=<id>` 로 영웅을 바로 연다. hots_extract/enc_next.py(시안 도구)는 옛 한 파일 꼴을 가정해 이제 그대로는 안 돈다.
  - **수치 제원은 도감(herodex) 자료를 받아 쓴다** — 영웅을 고를 때 `data/herodex/<영웅>.json`
    하나(30KB) + `index.json`(눈금·판 번호). 예전에는 옛 파서가 뽑은 `XML_SPECS` 2.1MB 가
    박혀 있었는데 값이 날것이라(재사용 0.0625초 = 연타 잠금, 반경 500 = 무제한 표식) 2026-08 부터
    아예 안 그리고 있었다. 박아 두지 않으니 도감을 갱신하면 여기도 따라온다.
    **목록(index.json)에 없는 id 는 안 부른다** — 공생체·은신 발리라 같은 딸린 유닛이라 404 가 난다.
  - 범위 그림도 **같은 `shared/shape.js`** 가 그린다(다이얼 셋이 따라온다). 우리 도형이 없는
    기술만 예전 그림(`aoeSvg` + 위키 `geom`)으로 넘어간다 — 그 길을 지우지 마라.
  - `XS_GLOSS`(용어 사전)의 통계 수는 **옛 추출 기준**이다. 칸 카탈로그는 도감 `stats.html` 로 간다.
