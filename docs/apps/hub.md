# 허브 (`site/index.html`)

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](../ARCHITECTURE.md).

- `site/index.html` 허브 — **`site/data/hub.json` 하나만** 읽는다(요청 1개).
  앱 추가는 `site/apps.json` 에 적고 `pipeline/steps/build_status.py` 를 돌린다 (hub.json 은 생성 파일).
  카드에는 **기준만** 적는다(빌드 번호·회차 수). 갱신 날짜를 앱마다 늘어놓으면 기록처럼 보여서,
  가장 최근 것 하나만 위에 "마지막 업데이트 <날짜>" 로 둔다. hub.json 에는 앱별 시각이 그대로 있다.
  로고는 파일이 아니라 HTML 안에 박혀 있다.

- **허브 '최근 소식'**(2026-11-17, 사용자 그림 "하단부에 길게 최근 뉴스") — `site/index.html` 카드 아래, 꼬리글 위에 길게.
  네 자리(라이브 패치 노트 — 공식/비공식 번역 중 더 새것 · 테스트 서버 패치 노트 · 데이터 변경점 라이브 · 테스트 서버) 가운데
  **가장 최근 하나만** 띄운다(사용자 "4개 다 띄우는 게 아니라 그중 최근"), 2주 안이면 '새'. 자료 `site/data/notice.json` 의 `news`(+ `latest` · 갈래별 `byKind`) — `build_patch_index.py` 의
  `write_notice()` 가 만든다(깃허브 6시간 작업, 날짜를 안 보니 돌릴 때마다 안 바뀐다). 예전 모든 페이지 아래 띄우던 `shared/notice.js` 알림은 지웠다.
  × 는 이 세션만 숨김, 그 노트를 보는 페이지에서는 안 띄운다. 빌드메이커처럼 아래 칸이 있으면 `data-scrap-back-bottom` 높이를 따른다.
- **허브 '참고한 외부 사이트'**(2026-11-18, 사용자 "참고하라고 준 외부 사이트 리스트 하단부에") — `site/index.html` 최근 소식 아래·꼬리글 위 `.refs`.
  블리자드 뉴스 · 히어로즈 위키(팬덤, 영문) · HeroesToolChest · Nexus Patch Notes. 새 곳이 생기면 `<li>` 한 줄 더.
  **HotS Analytics(hots.herossearch.com)는 참고한 곳이 아니다** — 사용자가 만든 리플레이 뷰어를 **가져다 쓰는 곳**이라 아래 'HotS Scrap 을 쓰는 곳' 묶음에 따로 둔다(2026-11-19 사용자 정정 "반대로 표기하면 어캐").
