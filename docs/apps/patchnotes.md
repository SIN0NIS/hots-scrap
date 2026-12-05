# 패치 기록 (`site/patchnotes/` · `site/data/patchnotes/`)

> CLAUDE.md 에서 2026-12-06 에 옮겨 온 글이다(내용은 그대로). 이 화면을 고칠 때만 읽으면 된다. 전체 지도는 [ARCHITECTURE.md](../ARCHITECTURE.md).

- `site/patchnotes/` 노트 속 **기술·특성 이름을 누르면 설명 말풍선**(`wireTips`·`openTip`) — 영웅 머리(h4) 아래 굵은 이름을
  `data/patchnotes/tips/<live|ptr>/<영웅>.json`(평균 11KB, 누른 영웅 것만 받는다)과 잇는다. **늘 본 서버(LIVE) 설명** —
  테스트 서버 노트도 지금 라이브와 견주게. 본 서버에 없는 새 기술·특성만 ptr 로 메운다. 설명 칸은 떠 있는 창이 아니라
  **누른 줄(li) 끝에 끼워 넣는다** — 노트 글을 가리지 않고 함께 보이게.
  자료는 `build_patch_index.py` 의 `write_tips()` 가 `data/builds/<판>.ko.json` 을 쪼개 만든다(레벨 성장치는 "(+4%)").
  테스트 서버 자료에 한국어가 비면 다른 판 같은 칸(nameId|buttonId)의 한국어로 메우고 `from` 을 적는다(잘아타스 28칸).
  ⚠ 본문은 `.panel div.official` 로 찾는다 — `.official` 만 쓰면 제목 옆 배지(`span.badge.official`)가 먼저 걸린다.
- `site/patchnotes/` **카드 이미지로 저장**(2026-11-24, `wireCardBtn` + `cards.js` — 누를 때만 받는다) — 한국어 탭의 노트를 영웅·갈래별 카드로 나눠
  실제로 재어 두 줄로 쌓고 쪽마다 PNG 로 저장(폰은 공유 창). 영웅만 보기 중이면 그 영웅 카드만. 주황색: 공식판은 `.pn-new`,
  번역판은 영문 원문 잎을 바로 앞 테스트 서버 영문 노트와 견줘 칠한다(밸런스·버그 수정만). 같은 규칙의 PC용 도구 `tools/patch_cards.py`.
- `site/patchnotes/` **영웅별 이력의 테스트 서버 → 라이브 묶기**(`linkPtr`·`sameChange`·`ptrTag`) — 같은 변경이 테스트 서버 노트·테스트 서버
  데이터·라이브 노트로 날짜만 달리 두세 번 나오던 것. 테스트 서버 줄마다 90일 안 첫 라이브 회차에서 같은 이름(레벨은 안 봄)을 찾아
  숫자를 견준다(겹침 60% 넘으면 같음, 값 불확실 데이터 줄은 견주지 않음). 같으면 기본으로 접고(`ptr=1` 로 펼침) 라이브 줄에
  '테스트 서버 날짜부터', 다르면 '라이브에서 달라짐', 없으면 '라이브에 안 들어감' 꼬리표.
  옛 노트는 이후 이름이 바뀐 특성이 많아 '지금 자료에 없음' 이 뜬다(2018-03: 36 중 8 연결) — 정상이다.

**데이터 변경점(diff) 엔진** — `pipeline/steps/diff_heroes_data.py` (2026-09-21 재작성, 조사 근거는 계획 파일에)
- 기술 키는 `buttonId|type` 이다. nameId/abilityId 는 HDP 판마다 부모/자식 선택이 바뀌지만(이렐 응징의 격노) buttonId 는 같다.
- **원본(HDP)이 수식을 못 풀면 숫자 자리에 0 을 뱉는다.** 7년치 diff 에서 진짜 "→0" 변경은 0건이었다.
  5.x 는 따옴표 없는 마크업(`<c val=#TooltipNumbers>0</c>`)이 표식이고 그 문자열의 0 아닌 숫자도 낡은 값이다(라그나로스 90≠정상 110).
  4.x 는 91093 까지 `##ERROR##`, 그 뒤로는 표식이 없어 앞 빌드와 문장 골격을 맞춰 잡는다. 잡은 자리는 **앞 빌드 값을 이어 쓴다**(carry-forward).
  이어 쓴 자리는 `site/data/patchnotes/fills/<version>[_ptr].json` 에 남고 `load_norm()` 이 적용한다 — series·index·빌드메이커가 모두 이것을 쓴다.
  서버(Actions)는 직전 라이브 + 최신 두 빌드만 복원하므로 **fills 는 커밋 대상**이다(없으면 서버 diff 가 로컬과 달라진다).
  이어 쓸 값이 없으면 `?` 로 두고 항목에 `suspect` 를 단다(화면 "값 불확실"). 0 을 그대로 찍지 않는다.
- `heroUnits`(공생체·조종사·용암 거인·바이킹…)와 `subAbilities`(기술·특성이 주는 버튼)도 비교한다. 본체와 글자까지 같은 버튼·탈것 해제류는 뺀다.
- **삭제/신규는 상대 빌드의 펼친 색인(본체+유닛+하위)에 없을 때만** 보고한다(데스윙 맹격↔용암 폭발 같은 배치 이동은 변경이 아니다).
- **형식 경계(heroes-data → heroes-data2, 96881→97039)에서는 유닛·하위 기술의 삭제/신규와 하위 기술 비교를 하지 않는다**(5.x 만 특성 활성기를 하위에 넣어 +243 이 뜬다). diff 문서에 `schemaBoundary` 가 붙는다.
- 이름이 같은 removed/added 는 `renamed`(개편, ID 변경)로 묶고, 같은 단계에 removed 1·added 1 이면 `*_replaced`(칸 교체, 추정)로 묶는다. ID 공통 접두 규칙은 정탐 0 이라 넣지 않았다.
- 재사용 대기시간·자원은 숫자만 비교한다("마나: 10"→"기력: 10" 은 라벨 오류). 특성은 양쪽 다 값이 있을 때만. 무기는 `isDisabled` 를 빼고 nameId 로 비교.
- 전체 재생성은 `--force --ptr` 로 한 번에, **단독으로** 돌린다(빌드 136개 순차, 수 분).

**손으로 확인**: `python pipeline/steps/check_updates.py` (할 일이 있으면 종료 코드 1, 요청 3개)
새 영문 노트: fetch --en --id → parse --en → extract_strings → make_chunks → (번역) →
merge_translation → verify → apply_translation → build_patch_index

**공식 한글판이 없는 노트는 바로 자동 번역(비공식)으로 올린다** (라이브·테스트 서버 모두, 2026-11-10~)
- PC 자동 갱신(`../hotscrap_xyz/auto_update.py`)이 새 영문 노트를 보면 fetch --en → parse --en → extract_strings →
  make_chunks → **`pretranslate.py`** → apply_translation → ci_prepare → build_patch_index 까지 하고 배포한다.
- `pretranslate.py` 는 번역기를 부르지 않는다. ① 번역 메모리 그대로 ② 링크 주소만 다른 메모리 문장 ③ 이름 줄
  (최신 빌드 게임 문자열 enus↔kokr + glossary.json — 이름이 둘로 갈리면 안 옮긴다) ④ 제목 날짜 ⑤ "X increased/reduced
  from A to B" 꼴(X 의 한국어는 메모리 속 같은 꼴 문장에서 배운다, 조사는 받침으로). 모르는 문장은 **영어로 둔다**.
  2026-11-09 노트로 잰 값: 181문장 중 136 옮김, 오역 0(말만 다른 것 10).
- 결과 `raw/translate/auto.json` 은 **메모리에 섞지 않는다**(out/ 밖). apply_translation 이 메모리에 없는 문장만 채우고
  문서·색인에 `translated.auto`(채운 수)를 적는다 → 화면 배지 '자동 번역(비공식)'. Claude 예약 작업이 make_chunks 로
  그 문장들을 그대로 다시 잡아 번역하면 auto 가 사라지고 'Claude 번역' 이 된다.
- 블리자드 한국어판이 나중에 같은 newsId 로 나오면 check_updates 가 새 글로 잡고(공식 한글로 가진 것과만 견준다),
  build_patch_index 가 번역판을 빼고 공식판을 쓴다.
- apply_translation 은 내용이 안 바뀐 문서의 번역 날짜(at)를 그대로 둔다(예전엔 돌릴 때마다 37개 파일이 날짜만 바뀌었다).
- ⚠ `merge_translation` 은 out/ 의 **모든** 묶음을 다시 읽어 메모리를 덮는다. 메모리를 손으로 고쳤으면 out/ 묶음도 같이 고쳐라
  (2026-11-10: 옛 out/chunk_001 의 '살라타스·공허 연발' 이 메모리의 고친 번역 35개를 되돌렸다 → out 을 메모리에 맞춰 둠).
