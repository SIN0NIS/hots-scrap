# -*- coding: utf-8 -*-
"""파이프라인 실행기 — "무슨 일에는 어떤 단계를 어떤 순서로" 를 한 곳에만 적는다.

예전에는 같은 순서가 네 군데(GitHub 워크플로 · PC 자동 갱신 · Claude 예약 작업 지시문 · 운영 문서)에 따로 적혀 있어
한 곳만 고치면 조용히 어긋났다. 이제 넷 다 이 파일의 묶음 이름을 부른다. 단계마다 무엇을 읽고 쓰는지는
pipeline/steps.json, 빈 상태에서 다시 세우는 순서는 docs/REBUILD.md.

  python pipeline/run.py list                     묶음과 단계 목록
  python pipeline/run.py <묶음> [--dry-run] …     묶음을 순서대로 돌린다(--dry-run 은 무엇을 돌릴지만 찍는다)

묶음
  check                      새 것이 있나만(요청 3개). 종료 코드는 check_updates 그대로: 0 없음 · 1 있음 · 2 확인 실패
  notes-ko --ids a,b         새 한국어 공식 노트 받기 → 색인
  notes-en --ids a,b         한국어판 없는 영문 노트 받기 → 자동 번역(비공식) → (색인은 따로)
  builds [--live]            새 게임 빌드: 빌드 목록 → 변경점 → (--live 면 변천도) → 빌드 자료 → 아이콘 → 색인
  icons                      아이콘 목록 맞추기만
  index                      색인·허브 상태만 다시(ci_prepare 포함)
  auto                       check 를 보고 위의 것 중 필요한 것만 — PC 자동 갱신이 부른다. 끝에 한 줄 JSON 요약
  translate-finish [--at D]  Claude 가 번역 묶음을 out/ 에 쓴 뒤: 메모리 합치기 → 검사 → 적용 → 색인
  local-build [--ptr] [--date D]   원본이 늦을 때 PC 설치본에서 직접(게임 설치본 필요) → 변경점 → 빌드 자료 → 아이콘 → 색인
  new-hero                   새 영웅이 나왔을 때 더 필요한 둘(역할군 · 리플레이 영웅표, 게임 설치본 필요) → 색인

단계는 한 번에 하나씩 순서대로 돈다(동시에 띄우지 않는다 — PC 과부하로 꺼진 적이 있다).
아이콘을 다 못 받은 것(종료 코드 3)은 실패로 치지 않고 알리기만 한다: GitHub Actions 에서는 icons_pending=1 을 출력에 적는다.
"""
import argparse, datetime, json, os, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
STEPS = ROOT / "pipeline" / "steps"
UNMATCHED = ROOT / "site" / "data" / "patchnotes" / "unmatched.json"   # 진단 출력 — 올리지 않는다
SOFT = "soft"          # 실패해도 계속(알리기만)


def today():
    return datetime.date.today().isoformat()


def ids(a):
    return [x for x in (a.ids or "").replace(" ", ",").split(",") if x]


# ───────────── 묶음 = [(단계 파일, 인자…) | (SOFT, 단계 파일, 인자…) | 함수] ─────────────
def index_tail(prepare=True):
    return ([("ci_prepare.py",)] if prepare else []) + [("build_patch_index.py",), (SOFT, "wiki_growth.py"), (SOFT, "tiperr_index.py"), (SOFT, "tooltip_hidden.py"), ("build_status.py",), cleanup]


def cleanup():
    UNMATCHED.unlink(missing_ok=True)


def chain_notes_ko(a):
    plan = []
    for i in ids(a):
        plan += [("fetch_official_patchnotes.py", "--id", i), ("parse_official_patchnotes.py", "--id", i)]
    return plan + (index_tail() if plan and not a.no_index else [])


def chain_notes_en(a):
    plan = []
    for i in ids(a):
        plan += [("fetch_official_patchnotes.py", "--en", "--id", i), ("parse_official_patchnotes.py", "--en", "--id", i)]
    if plan:
        plan += [("extract_strings.py",), ("make_chunks.py",), ("pretranslate.py",),
                 ("apply_translation.py", "--at", a.at or today())]
    return plan


def chain_builds(a):
    plan = [("fetch_heroes_data.py", "--data2-only", "--pull"),      # 가벼운 길(heroes-data2 만)
            ("diff_heroes_data.py",), ("diff_heroes_data.py", "--ptr"),
            ("diff_heroes_data_en.py",)]                             # 영어판 변경점(있는 것은 건너뛴다)
    if a.live:                                                       # 변천도는 본 서버 빌드 전부가 필요하다
        plan += [("fetch_heroes_data.py", "--pull"), ("build_series.py",), (SOFT, "build_series.py", "--en")]
    plan += [("build_talent_data.py",), (SOFT, "fetch_missing_icons.py")]
    return plan + ([] if a.no_index else index_tail(prepare=a.prepare))


def chain_icons(a):
    return [(SOFT, "fetch_missing_icons.py")]


def chain_index(a):
    return index_tail()


def chain_translate_finish(a):
    return [("merge_translation.py",), ("verify_translation.py",), ("make_chunks.py",), ("pretranslate.py",),
            ("apply_translation.py", "--at", a.at or today())] + index_tail()


def chain_local_build(a):
    first = ("extract_local_build.py",) + (("--ptr",) if a.ptr else ()) + (("--date", a.date) if a.date else ())
    xml = ("diff_xml.py", "--extract") + (("--ptr",) if a.ptr else ())   # 툴팁에 안 나오는 변경(원본 XML) — 창고에 없으면 설치본에서 꺼냄
    return [first, (SOFT,) + xml, ("diff_heroes_data.py",), ("diff_heroes_data.py", "--ptr"), ("diff_heroes_data_en.py",),
            ("build_talent_data.py",),
            (SOFT, "fetch_missing_icons.py")] + index_tail(prepare=False)


def chain_new_hero(a):
    return [("extract_hero_roles.py",), ("build_replay_heroes.py",)] + index_tail(prepare=False)


CHAINS = {
    "notes-ko": chain_notes_ko, "notes-en": chain_notes_en, "builds": chain_builds, "icons": chain_icons,
    "index": chain_index, "translate-finish": chain_translate_finish, "local-build": chain_local_build,
    "new-hero": chain_new_hero,
}


# ───────────── 돌리기 ─────────────
def py():
    return sys.executable.replace("pythonw.exe", "python.exe")


def run_step(name, *args, soft=False, dry=False, capture=False):
    cmd = [py(), str(STEPS / name), *args]
    print("$ python pipeline/steps/" + " ".join([name, *args]), flush=True)
    if dry:
        return 0, ""
    p = subprocess.run(cmd, cwd=ROOT, env=dict(os.environ, PYTHONIOENCODING="utf-8"),
                       capture_output=capture, text=capture or None, encoding="utf-8" if capture else None,
                       errors="replace" if capture else None,
                       creationflags=0x08000000 if os.name == "nt" and not sys.stdout.isatty() else 0)
    if p.returncode and soft:
        print(f"  ! {name} 이 {p.returncode} 로 끝났습니다 — 계속합니다(다음 회차가 다시 시도).", flush=True)
        out = os.environ.get("GITHUB_OUTPUT")
        if out and name == "fetch_missing_icons.py":
            with open(out, "a", encoding="utf-8") as f:
                f.write("icons_pending=1\n")
        return p.returncode, (p.stdout or "") if capture else ""
    if p.returncode:
        raise SystemExit(f"✗ {name} 실패(종료 코드 {p.returncode}) — 여기서 멈춥니다.")
    return 0, (p.stdout or "") if capture else ""


def run_plan(plan, dry=False):
    pending = False
    for item in plan:
        if callable(item):
            if dry:
                print(f"# {item.__name__}()")
            else:
                item()
            continue
        soft = item[0] == SOFT
        rc, _ = run_step(*(item[1:] if soft else item), soft=soft, dry=dry)
        pending = pending or (soft and rc != 0)
    return pending


def chain_check(a):
    """check_updates 의 종료 코드를 그대로 돌려준다."""
    cmd = [py(), str(STEPS / "check_updates.py")] + (["--json"] if a.json else [])
    if a.dry_run:
        print("$ python pipeline/steps/check_updates.py" + (" --json" if a.json else ""))
        return 0
    return subprocess.call(cmd, cwd=ROOT, env=dict(os.environ, PYTHONIOENCODING="utf-8"))


def chain_auto(a):
    """check 를 보고 필요한 것만 한다(PC 자동 갱신). 마지막 줄에 {"done": [...], "message": …} 를 찍는다."""
    print("$ python pipeline/steps/check_updates.py --json", flush=True)
    if a.dry_run:
        print("# 그 결과에 따라: notes-en → notes-ko → builds[--live] → index")
        return 0
    p = subprocess.run([py(), str(STEPS / "check_updates.py"), "--json"], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONIOENCODING="utf-8"),
                       creationflags=0x08000000 if os.name == "nt" and not sys.stdout.isatty() else 0)
    rc, out = p.returncode, p.stdout or ""
    if rc not in (0, 1):            # 0 = 없음, 1 = 있음, 2 = 확인 실패
        raise SystemExit(f"✗ 확인 실패(종료 코드 {rc})")
    check = json.loads(out[out.index("{"):out.rindex("}") + 1])
    if check.get("ok") is False:
        raise SystemExit(f"✗ 확인 실패: {check.get('error')}")
    ko, builds, en = check["newKo"], check["newBuilds"], check["newEnOnly"]
    print(f"새 한국어 노트 {len(ko)} · 새 빌드 {len(builds)} · 한국어판 없는 영문 노트 {len(en)}", flush=True)
    done, ns = [], argparse.Namespace(no_index=True, at=None, prepare=True)
    if en:
        ns.ids = ",".join(x["newsId"] for x in en)
        run_plan(chain_notes_en(ns))
        done.append(f"공식 한글판 없는 노트 {len(en)}건 자동 번역(비공식)")
    if ko:
        ns.ids = ",".join(x["newsId"] for x in ko)
        run_plan(chain_notes_ko(ns))
        done.append(f"새 한국어 공식 노트 {len(ko)}건")
    if builds:
        ns.live = any(not b.get("isPtr") for b in builds)
        run_plan(chain_builds(ns))
        done.append("새 게임 빌드 " + ", ".join(b["version"] + (" (테스트 서버)" if b.get("isPtr") else "") for b in builds))
    if done:
        run_plan(index_tail())
    print(json.dumps({"done": done, "message": ("패치 기록: " + " · ".join(done) + " 반영") if done else None},
                     ensure_ascii=False), flush=True)
    return 0


def cmd_list():
    meta = {}
    try:
        meta = {s["file"]: s for s in json.loads((ROOT / "pipeline" / "steps.json").read_text("utf-8"))["steps"]}
    except Exception:
        pass
    print("묶음: check · " + " · ".join(CHAINS) + " · auto\n")
    for f in sorted(p.name for p in STEPS.glob("*.py")):
        m = meta.get(f, {})
        print(f"  {f:34s} {m.get('where', '?'):8s} {m.get('what', '')}")
    missing = sorted(set(meta) - {p.name for p in STEPS.glob('*.py')})
    if missing:
        print("\n  steps.json 에만 있는 것(파일 없음):", ", ".join(missing))
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("chain")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--ids", help="뉴스 id 들(쉼표)")
    ap.add_argument("--live", action="store_true", help="builds: 본 서버 빌드가 있다(변천도까지)")
    ap.add_argument("--no-index", action="store_true", help="끝의 색인 단계를 빼고")
    ap.add_argument("--no-prepare", dest="prepare", action="store_false", help="builds: 색인 앞의 ci_prepare 를 빼고")
    ap.add_argument("--at", help="번역 날짜 YYYY-MM-DD (기본 오늘)")
    ap.add_argument("--ptr", action="store_true")
    ap.add_argument("--date")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    if a.chain == "list":
        return cmd_list()
    if a.chain == "check":
        return chain_check(a)
    if a.chain == "auto":
        return chain_auto(a)
    if a.chain not in CHAINS:
        ap.error(f"모르는 묶음: {a.chain} (python pipeline/run.py list)")
    pending = run_plan(CHAINS[a.chain](a), dry=a.dry_run)
    if pending:
        print("  ! 다 받지 못한 것이 있습니다(아이콘) — 다음 회차가 이어 받습니다.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
