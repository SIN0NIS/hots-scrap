# 리플레이 뷰어 (`site/replay/`)

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](../ARCHITECTURE.md).

- `site/replay/` 리플레이 뷰어 — `index.html` + `css/` + `js/`(클래식 스크립트, ES 모듈 아님). `js/data_*.js` 는 생성 파일

## 동선 통계 (route.js, 2026-12-10)

- 세부 통계 .hsd(재생 자료 `rv` 든 것)를 열면 조작 막대에 [📊 세부 통계] 가 생긴다. **바로 펴지 않는다** — 누를 때만 오른쪽 레일 자리에
  `../donut/?embed=1` 을 iframe 으로 띄운다(사용자 결정: 원하는 사람만). 지도 [구간 동선] 체크도 기본 꺼짐, 패널을 펴면 켜짐.
- 구간 = stats.js 의 markA/markB(⟦ ⟧·[ ] 키) + 타임라인 끌기(4px 넘게 움직였을 때만, 그냥 누르면 예전처럼 이동). 시간은 양쪽 다 «문 열린 뒤 초».
- 앱 간 함수 공유 금지라 패널과는 postMessage 로만: → `{donut:'open',buf}` · `{donut:'range',r:[a,b]|null}`, ← `{donut:'opened'|'error'}` · `{donut:'range',r}`
  (r 이 undefined = 패널이 레벨·팀별 범위라 시각으로 못 찍음). 받는 쪽은 같은 출처만. 패널 쪽 코드는 세부 통계 저장소 make_donut.py(routeTell)·make_repo.py(embed).
- 세부 통계 프로그램 [동선 통계…] 는 `replay/?src=http://127.0.0.1:<port>/files/<경기>.hsd` 로 연다. 피해 기록은 5초 칸(2026-12-10 전 .hsd 는 15초).

## 외부 연동 통로 (깨뜨리면 안 되는 공개 API)

- 리플레이: `replay/?src=<URL>` (`?replay=` 동일), 허용 호스트는 `replay/js/main.js` 의 `SRC_ALLOW`
- 빌드: `builds/?b=[T코드,영웅]`, `builds/?hero=<hyperlinkId>` (자료 적재 뒤에 실행되도록 `__bootQuery` 로 미뤄 둠)
