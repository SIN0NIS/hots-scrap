# -*- coding: utf-8 -*-
"""HotS Scrap 작업 도구 — 여러 곳(이 PC 의 여러 Claude 세션·자동 갱신·노트북·GitHub 봇)이 같은 저장소를 고쳐도
서로 엇갈리지 않게 하는 한 가지 길. 규칙 전문은 docs/WORKFLOW.md.

  정본은 GitHub 의 origin/main 하나다. 배포는 거기에 push 됐을 때 GitHub Actions 만 한다.
  PC 의 저장소 폴더(거울)는 origin/main 을 따라가기만 한다 — 거기서 직접 고치지 않는다.
  사람·Claude 의 수정은 작업마다 따로 만든 사본(작업 사본)에서 하고, 올릴 때 최신 위에 다시 얹어 올린다.

  python tools/work.py status                 지금 상태(거울이 최신인가 · 작업 사본들 · 안 올린 커밋)
  python tools/work.py start <이름>           작업 사본 ../hots_scrap_wt/<이름> 을 최신 origin/main 에서 만든다
  python tools/work.py serve [포트]           이 사본을 개발 서버로 연다(작업 사본마다 다른 포트를 준다)
  python tools/work.py check                  올리기 전 검사만(금지 파일 · JSON · JS · 파이썬 문법 · 남의 자리)
  python tools/work.py preview                올리지 않고 무엇이 올라갈지만 본다(커밋 · 자리별 파일 · 배포 여부 · 검사)
  python tools/work.py ship                   최신 위에 다시 얹고 → 미리보기·검사 → 확인 → origin/main 에 올린다(= 배포)
                                              터미널이면 y/N 을 묻고, Claude 처럼 물을 수 없는 곳이면 미리보기만 하고 3 으로 끝난다
                                              → 그 내용을 사용자에게 보여 주고 "올려" 를 받은 뒤 ship --yes
  python tools/work.py gate                   [서버용] 사이트에 나갈 파일 전부 검사 — pages.yml 이 배포 직전에 돌린다
  python tools/work.py done [이름]            다 올린 작업 사본을 치운다
  python tools/work.py sync [--push]          거울을 origin/main 에 맞춘다(--push: 거울에 남은 커밋도 올린다)
  python tools/work.py publish -m "제목" 경로…  [자동 작업용] 거울에서 만든 자료를 커밋하고 바로 올린다
  python tools/work.py setup                  이 PC 에 한 번 — main 직접 커밋·직접 push 를 막는 훅을 건다

종료 코드: 0 됨 · 1 사람이 봐야 함(충돌·검사 걸림) · 2 쓰는 법 틀림 · 3 미리보기만 함(확인 대기) · 4 올리지 못함(네트워크 등 — 커밋은 남아 있다)
"""
import argparse, json, os, pathlib, shutil, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
TOP = HERE.parent                      # 이 파일이 든 사본(거울일 수도, 작업 사본일 수도)
REMOTE, MAIN = "origin", "main"
PORT0 = 8832                           # 작업 사본 개발 서버 포트는 여기부터(거울은 8801)
SHIP_ENV = {"HOTS_SCRAP_SHIP": "1"}     # pre-push 훅의 문을 여는 표시 — 이 도구의 ship·publish·sync --push 만 단다
AUTO_MARK = "(PC 자동 갱신)"            # 자동 작업이 만든 커밋 제목의 표시 — 이것만 있는 커밋은 서버와 부딪치면 접는다

# 올리면 안 되는 것 — 경기 파일(선수 이름)·게임 원본·실행 파일·비밀값
BAD_EXT = {".hsd", ".stormreplay", ".sc2replay", ".exe", ".zip", ".7z", ".m3", ".m3a", ".dds", ".tga", ".cascfile",
           ".pem", ".key"}
BAD_NAME = ("admin_key", ".dev.vars", "api_token", "token.txt")
OK_BIG = ()                            # 25MB(Cloudflare Pages 한도)를 넘어도 되는 것은 없다
LIMIT = 25 * 1024 * 1024
# 자동 작업이 만드는 자리 — 사람이 작업 사본에서 고치면 다음 자동 갱신과 부딪친다(고칠 땐 만드는 코드를 고친다)
OWNED = [
    ("site/data/patchnotes/", "패치 기록 자동 갱신(update-patchnotes.yml · pipeline/run.py)"),
    ("site/data/builds/", "빌드 자료(build_talent_data.py)"),
    ("site/data/hub.json", "허브 상태(build_status.py)"),
    ("site/data/notice.json", "최근 소식(build_patch_index.py)"),
    ("site/images/", "아이콘 임시본·목록(fetch_missing_icons.py)"),
    ("site/wiki/", "위키 생성기(노트북 hots_extract)"),
    ("site/data/herodex/", "도감 자료(노트북 update_wiki.py)"),
    ("site/data/tooltip_hidden_auto.json", "툴팁 미표기 자동 감지(노트북 herodex_update → tooltip_hidden_auto.py)"),
    ("site/data/tooltip_hidden_all.json", "툴팁 미표기 자동 감지(노트북 herodex_update → tooltip_hidden_auto.py)"),
    ("site/data/map_power.json", "전장 목표 강화(노트북 herodex_update → map_power.py)"),
    ("site/maps/book/", "그림 길잡이 생성기(노트북 그림책.py)"),
    ("site/donut/code/", "세부 통계 코드 팩(프로그램 저장소의 make_dist)"),
]


def say(*a):
    print(*a, flush=True)


def git(*args, cwd=TOP, check=True, quiet=False, env=None):
    p = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env=dict(os.environ, **(env or {})),
                       creationflags=0x08000000 if os.name == "nt" else 0)
    out = (p.stdout or "").strip()
    if check and p.returncode != 0:
        if not quiet:
            say(f"git {' '.join(args)} 실패:\n{(p.stderr or out).strip()}")
        raise SystemExit(1)
    return out if check else (p.returncode, out, (p.stderr or "").strip())


def mirror():
    """거울 = 처음 받은 저장소 폴더(.git 이 폴더인 곳). 작업 사본은 그 옆 hots_scrap_wt/ 아래."""
    common = pathlib.Path(git("rev-parse", "--path-format=absolute", "--git-common-dir"))
    return common.parent


def branch(cwd=TOP):
    rc, out, _ = git("symbolic-ref", "--short", "-q", "HEAD", cwd=cwd, check=False)
    return out if rc == 0 else ""


def dirty(cwd=TOP):
    return [l for l in git("status", "--porcelain", cwd=cwd).splitlines() if l and not l.startswith("??")]


def fetch(cwd=TOP):
    rc, _, err = git("fetch", "-q", REMOTE, cwd=cwd, check=False)
    if rc:
        say(f"원격을 못 읽었습니다(네트워크?): {err.splitlines()[-1] if err else rc}")
    return rc == 0


def ahead_behind(cwd=TOP, ref="HEAD"):
    a, b = git("rev-list", "--left-right", "--count", f"{ref}...{REMOTE}/{MAIN}", cwd=cwd).split()
    return int(a), int(b)


def worktrees():
    out, cur, res = git("worktree", "list", "--porcelain"), {}, []
    for line in out.splitlines() + [""]:
        if not line:
            if cur:
                res.append(cur)
            cur = {}
        elif line.startswith("worktree "):
            cur["path"] = pathlib.Path(line[9:])
        elif line.startswith("branch "):
            cur["branch"] = line[7:].replace("refs/heads/", "")
    return res


def wt_dir():
    return mirror().parent / (mirror().name + "_wt")


# ───────────── 검사 ─────────────
def changed(base=f"{REMOTE}/{MAIN}", cwd=TOP):
    """base 에서 갈라진 뒤 이 사본이 바꾼 파일 [(상태, 경로)] — 지운 것은 D."""
    out = git("-c", "core.quotepath=false", "diff", "--name-status", "--no-renames", f"{base}...HEAD", cwd=cwd)
    return [tuple(l.split("\t", 1)) for l in out.splitlines() if "\t" in l]


def check(files, cwd=TOP, data_ok=False, grep=True):
    """올리기 전 검사. (막는 것, 알리는 것) 을 돌려준다."""
    stop, warn, owned = [], [], {}
    node = shutil.which("node") or (r"C:\Program Files\nodejs\node.exe" if os.name == "nt" else None)
    if node and not pathlib.Path(node).exists():
        node = None
    for st, rel in files:
        low = rel.lower()
        for prefix, who in OWNED:
            if rel.startswith(prefix) and not data_ok:
                owned.setdefault((prefix, who), []).append(rel)
                break
        if st == "D":
            continue
        p = cwd / rel
        if not p.is_file():
            continue
        ext = p.suffix.lower()
        if (ext in BAD_EXT and "replay/samples/" not in low) or any(b in low for b in BAD_NAME):
            stop.append(f"올리면 안 되는 파일: {rel}")
            continue
        if p.stat().st_size > LIMIT:
            stop.append(f"25MB 넘음(Cloudflare Pages 한도): {rel} ({p.stat().st_size >> 20}MB)")
        try:
            if ext == ".json" and p.stat().st_size < 30_000_000:
                raw = p.read_bytes()
                if raw[:3] == b"\xef\xbb\xbf":
                    raw = raw[3:]
                json.loads(raw.decode("utf-8"))
            elif ext == ".py":
                compile(p.read_bytes(), rel, "exec")
            elif ext == ".js" and node and "/vendor/" not in low and not low.endswith(".min.js"):
                r = subprocess.run([node, "--check", str(p)], capture_output=True, text=True, encoding="utf-8",
                                   errors="replace")
                if r.returncode:
                    # 모듈 문법(import/export)이면 모듈로 다시 본다
                    if "import" in r.stderr or "export" in r.stderr:
                        r = subprocess.run([node, "--input-type=module", "--check"], input=p.read_text("utf-8"),
                                           capture_output=True, text=True, encoding="utf-8", errors="replace")
                    if r.returncode:
                        stop.append(f"JS 문법: {rel}\n      {r.stderr.strip().splitlines()[0] if r.stderr.strip() else ''}")
        except json.JSONDecodeError as e:
            stop.append(f"JSON 깨짐: {rel} — {e}")
        except UnicodeDecodeError:
            stop.append(f"UTF-8 이 아님: {rel}")
        except SyntaxError as e:
            stop.append(f"파이썬 문법: {rel} — {e.lineno}줄 {e.msg}")
    for (prefix, who), rels in owned.items():
        warn.append(f"자동 작업 자리 {prefix} — {len(rels)}개(예: {rels[0]})  ← {who}. 일부러 고친 것이면 --data")
    # 충돌 표식이 남았나
    rc, out, _ = git("grep", "-nI", "-e", "^<<<<<<< ", "-e", "^>>>>>>> ", "--", *[f for s, f in files if s != "D"][:400],
                     cwd=cwd, check=False) if files and grep else (1, "", "")
    if rc == 0 and out:
        stop.append("충돌 표식(<<<<<<<)이 남았습니다:\n      " + "\n      ".join(out.splitlines()[:5]))
    return stop, warn


def report(stop, warn):
    for w in warn[:12]:
        say("  ! " + w)
    if len(warn) > 12:
        say(f"  ! … 그 밖에 {len(warn) - 12}건")
    for s in stop:
        say("  ✗ " + s)
    return not stop


DEPLOYS = ("site/", "cloudflare/", ".github/workflows/pages.yml")     # pages.yml 의 paths 와 같다


def area(rel):
    """파일이 속한 자리 — 미리보기에서 묶어 보여 주는 단위."""
    parts = rel.split("/")
    if parts[0] == "site" and len(parts) > 2:
        return "/".join(parts[:3]) if parts[1] == "data" and len(parts) > 3 else "/".join(parts[:2])
    return parts[0] if len(parts) > 1 else "(맨 위)"


def preview(files, data_ok=False, cwd=TOP):
    """올라갈 내용을 한 화면으로 보여 주고 검사한다. 검사를 통과했으면 True."""
    base = f"{REMOTE}/{MAIN}"
    commits = git("log", "--format=%h %s", f"{base}..HEAD", cwd=cwd).splitlines()
    say(f"── 올라갈 내용 ── 커밋 {len(commits)}개 · 파일 {len(files)}개"
        f" ({git('diff', '--shortstat', f'{base}...HEAD', cwd=cwd).split('changed,')[-1].strip() or '내용 변화 없음'})")
    for c in commits[:15]:
        say("  " + c[:100])
    if len(commits) > 15:
        say(f"  … 그 밖에 {len(commits) - 15}개")
    groups = {}
    for st, rel in files:
        g = groups.setdefault(area(rel), {"n": 0, "del": 0, "ex": rel})
        g["n"] += 1
        g["del"] += st == "D"
    say("  자리별:")
    for name, g in sorted(groups.items(), key=lambda kv: -kv[1]["n"]):
        say(f"    {name:<28} {g['n']:>4}개" + (f" (지움 {g['del']})" if g["del"] else "")
            + (f"   {g['ex']}" if g["n"] == 1 else f"   예: {g['ex']}"))
    hit = [rel for _, rel in files if rel.startswith(DEPLOYS)]
    say(f"  배포: " + (f"일어납니다 — 2~4분 뒤 hotscrap.com 에 나옵니다(사이트 파일 {len(hit)}개)" if hit
                    else "일어나지 않습니다(문서·도구만 바뀜 — 사이트는 그대로)"))
    ok = report(*check(files, cwd=cwd, data_ok=data_ok))
    say("  검사: " + ("통과" if ok else "걸림 — 위의 ✗ 를 고쳐야 올릴 수 있습니다"))
    return ok


def cmd_preview(a):
    """올리지 않고 무엇이 올라갈지만 본다."""
    fetch()
    files = changed()
    if not files:
        say("origin/main 과 다른 커밋이 없습니다.")
        return 0
    _, bh = ahead_behind()
    if bh:
        mine = {f for _, f in files}
        theirs = set(git("-c", "core.quotepath=false", "diff", "--name-only", f"HEAD...{REMOTE}/{MAIN}").splitlines())
        both = sorted(mine & theirs)
        say(f"(그 사이 origin/main 에 {bh}개가 올라왔습니다 — ship 이 그 위에 다시 얹습니다"
            + (f". 양쪽이 같이 고친 파일 {len(both)}개: {', '.join(both[:5])}" if both else ". 겹치는 파일 없음") + ")")
    return 0 if preview(files, data_ok=a.data) else 1


def cmd_gate(a):
    """서버 문지기 — 배포 직전에 사이트에 나갈 파일 전부를 검사한다(누가 어디서 올렸든 여기는 거친다)."""
    rels = git("-c", "core.quotepath=false", "ls-files", "--", "site", "cloudflare").splitlines()
    stop, _ = check([("M", r) for r in rels], data_ok=True, grep=False)
    rc, out, _ = git("grep", "-nI", "-e", "^<<<<<<< ", "-e", "^>>>>>>> ", "--", "site", "cloudflare", check=False)
    if rc == 0 and out:
        stop.append("충돌 표식(<<<<<<<)이 남았습니다:\n      " + "\n      ".join(out.splitlines()[:5]))
    say(f"배포 전 검사: 파일 {len(rels)}개")
    if report(stop, []):
        say("✔ 통과")
        return 0
    say("✗ 걸렸습니다 — 배포하지 않습니다.")
    return 1


# ───────────── 명령 ─────────────
def cmd_status(a):
    m = mirror()
    ok = fetch()
    say(f"정본   {REMOTE}/{MAIN} @ {git('rev-parse', '--short', f'{REMOTE}/{MAIN}')}"
        f"  {git('log', '-1', '--format=%cd %s', '--date=format:%m-%d %H:%M', f'{REMOTE}/{MAIN}')[:70]}"
        + ("" if ok else "   (원격 확인 실패 — 마지막으로 받은 것 기준)"))
    for w in worktrees():
        p, b = w["path"], w.get("branch", "(떨어진 HEAD)")
        if not p.exists():
            say(f"  ? {p} — 폴더가 없습니다(git worktree prune 으로 정리)")
            continue
        ah, bh = ahead_behind(p)
        d = len(dirty(p))
        kind = "거울  " if p == m else "작업  "
        state = []
        if ah:
            state.append(f"안 올린 커밋 {ah}")
        if bh:
            state.append(f"뒤처짐 {bh}")
        if d:
            state.append(f"커밋 안 한 파일 {d}")
        mark = "✔" if not state else ("✗" if p == m and (ah or b != MAIN) else "…")
        say(f"{mark} {kind}{p}  [{b}]  " + (" · ".join(state) or "최신"))
        if p == m and b != MAIN:
            say(f"    거울이 {MAIN} 이 아닙니다 → git -C \"{m}\" switch {MAIN}")
        if p == m and ah:
            say("    거울에 안 올린 커밋이 있습니다 → 무엇인지 보고: python tools/work.py sync (다시 얹기) · sync --push (올리기)")
    hooks = git("config", "--get", "core.hooksPath", check=False)[1]
    if hooks != "tools/githooks":
        say("  ! main 직접 커밋을 막는 훅이 안 걸려 있습니다 → python tools/work.py setup")
    return 0


def cmd_setup(a):
    git("config", "core.hooksPath", "tools/githooks")
    say("훅을 걸었습니다(core.hooksPath = tools/githooks). 이제 main 에 직접 커밋하거나 git push 로 바로 올리면 막고 길을 알려 줍니다.")
    return 0


def cmd_start(a):
    name = a.name.strip().replace(" ", "-")
    if not name or "/" in name or "\\" in name:
        say("이름은 한 낱말로(예: replay-minimap)")
        return 2
    fetch()
    dest = wt_dir() / name
    if dest.exists():
        say(f"이미 있습니다: {dest}")
        return 2
    dest.parent.mkdir(exist_ok=True)
    br = f"work/{name}"
    rc, _, _ = git("rev-parse", "-q", "--verify", f"refs/heads/{br}", check=False)
    if rc == 0:
        git("worktree", "add", str(dest), br)
        say(f"(가지 {br} 가 이미 있어 그것을 폈습니다 — 최신에 맞추려면 그 안에서 git rebase {REMOTE}/{MAIN})")
    else:
        git("worktree", "add", "-b", br, str(dest), f"{REMOTE}/{MAIN}")
    if git("config", "--get", "core.hooksPath", check=False)[1] != "tools/githooks":
        cmd_setup(a)
    port = free_port(dest)
    say(f"작업 사본: {dest}   (가지 {br}, 기준 {git('rev-parse', '--short', f'{REMOTE}/{MAIN}')})")
    say(f"  미리보기: python tools/work.py serve   → http://localhost:{port}/site/   (Claude: launch 구성 hots-scrap-wt{port - PORT0 + 1})")
    say("  끝나면:   커밋 → python tools/work.py ship (사용자가 올리라고 했을 때) → python tools/work.py done")
    return 0


def free_port(dest):
    """작업 사본마다 포트를 하나 정해 적어 둔다(여러 세션이 같이 열어도 안 겹치게)."""
    book = mirror() / ".git" / "hots-scrap-ports.json"
    try:
        ports = json.loads(book.read_text("utf-8"))
    except Exception:
        ports = {}
    live = {str(w["path"]) for w in worktrees()}
    ports = {k: v for k, v in ports.items() if k in live}
    key = str(dest)
    if key not in ports:
        used = set(ports.values())
        ports[key] = next(p for p in range(PORT0, PORT0 + 50) if p not in used)
        book.write_text(json.dumps(ports, ensure_ascii=False, indent=1), "utf-8")
    return ports[key]


def cmd_serve(a):
    """이 사본을 연다. --slot N 은 N 번째 포트(8832+N-1)를 받은 작업 사본을 연다 — Claude 미리보기(launch.json)용."""
    top = TOP
    if a.slot:
        port = PORT0 + a.slot - 1
        try:
            ports = json.loads((mirror() / ".git" / "hots-scrap-ports.json").read_text("utf-8"))
        except Exception:
            ports = {}
        hit = [k for k, v in ports.items() if v == port and pathlib.Path(k).exists()]
        if not hit:
            say(f"포트 {port} 를 받은 작업 사본이 없습니다. 먼저: python tools/work.py start <이름>")
            return 1
        top = pathlib.Path(hit[0])
    else:
        port = a.port or (8801 if TOP == mirror() else free_port(TOP))
    say(f"개발 서버: http://localhost:{port}/site/   (폴더 {top})")
    return subprocess.call([sys.executable, str(top / "tools" / "devserver.py"), str(port)], cwd=top)


def cmd_check(a):
    fetch()
    files = changed()
    if not files:
        say("origin/main 과 다른 커밋이 없습니다.")
        return 0
    say(f"바뀐 파일 {len(files)}개 검사")
    return 0 if report(*check(files, data_ok=a.data)) else 1


def cmd_ship(a):
    m = mirror()
    if TOP == m or branch() == MAIN:
        say("거울(main)에서는 ship 을 쓰지 않습니다. 작업 사본에서 하세요: python tools/work.py start <이름>")
        say("(자동 작업이 거울에서 만든 자료는 publish)")
        return 2
    if dirty():
        say("커밋 안 한 변경이 있습니다 — 먼저 커밋하세요:")
        for l in dirty()[:10]:
            say("   " + l)
        return 1
    for attempt in range(1, 4):
        if not fetch():
            return 4
        ah, bh = ahead_behind()
        if not ah:
            say("올릴 커밋이 없습니다.")
            return 0
        if bh:
            say(f"그 사이 origin/main 에 {bh}개가 올라왔습니다 — 그 위에 다시 얹습니다.")
            rc, out, err = git("rebase", f"{REMOTE}/{MAIN}", check=False)
            if rc:
                conf = git("-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=U", check=False)[1]
                git("rebase", "--abort", check=False)
                say("✗ 같은 파일을 양쪽에서 고쳐 부딪쳤습니다(되돌려 놓았습니다 — 아무것도 안 올라갔습니다):")
                for f in conf.splitlines():
                    owner = next((w for p, w in OWNED if f.startswith(p)), "")
                    say(f"   {f}" + (f"   ← 자동 작업 자리({owner}): 내 쪽 변경을 빼고, 만드는 코드로 다시 만든다" if owner else ""))
                say("  손으로 풀려면: git rebase origin/main → 파일 고치기 → git add → git rebase --continue → 다시 ship")
                return 1
        if not preview(changed(), data_ok=a.data):
            say("검사에 걸려 올리지 않았습니다.")
            return 1
        if not a.yes:
            # 미리 본 사람이 올리라고 해야 올린다. Claude 는 위 내용을 사용자에게 보여 주고 "올려" 를 받은 뒤 --yes 로 다시 부른다
            answer = None
            if sys.stdin.isatty():
                try:
                    say("이대로 올릴까요? [y/N]")
                    answer = input().strip().lower()
                except EOFError:           # 윈도우의 NUL 은 터미널로 보이지만 읽으면 바로 끝난다
                    answer = None
            if answer is None:
                say("미리보기만 했습니다 — 아직 아무것도 안 올라갔습니다. 이 내용이 맞으면: python tools/work.py ship --yes"
                    + (" --data" if a.data else ""))
                return 3
            if answer not in ("y", "yes", "ㅛ"):
                say("올리지 않았습니다.")
                return 3
            a.yes = True
        rc, out, err = git("push", REMOTE, f"HEAD:{MAIN}", check=False, env=SHIP_ENV)
        if rc == 0:
            head = git("rev-parse", "--short", "HEAD")
            say(f"✔ 올렸습니다: {head} → {REMOTE}/{MAIN}   (GitHub Actions 가 배포합니다, 2~4분)")
            fetch()
            sync_mirror(quiet=True)
            say("  배포 확인: gh run list -w pages.yml -L 1   ·   https://hotscrap.com/deploy.json")
            say(f"  다 끝났으면: python tools/work.py done {TOP.name}")
            return 0
        if "non-fast-forward" in err or "fetch first" in err or "rejected" in err:
            say(f"  그 사이 누가 먼저 올렸습니다 — 다시 맞춥니다({attempt}/3).")
            time.sleep(2)
            continue
        say("✗ 올리지 못했습니다: " + (err.splitlines()[-1] if err else str(rc)))
        return 4
    say("✗ 세 번 맞춰도 계속 밀렸습니다 — 잠시 뒤 다시 ship.")
    return 4


def sync_mirror(quiet=False, push=False):
    """거울을 origin/main 에 맞춘다. 거울에 안 올린 커밋(자동 작업이 올리다 만 것)이 있으면 최신 위에 다시 얹고,
    push=True 일 때만 올린다 — 무엇인지 모르는 커밋을 sync 가 저절로 공개하지 않게."""
    m = mirror()
    if branch(m) != MAIN:
        say(f"거울이 {MAIN} 가지가 아닙니다({branch(m) or '떨어진 HEAD'}) — 맞추지 않았습니다.")
        return 1
    ah, bh = ahead_behind(m)
    if not ah and not bh:
        if not quiet:
            say("거울은 최신입니다.")
        return 0
    if not ah:
        rc, _, err = git("merge", "--ff-only", f"{REMOTE}/{MAIN}", cwd=m, check=False)
        if rc:
            say("거울을 못 맞췄습니다 — 커밋 안 한 파일이 새 것과 겹칩니다:\n   " + err.splitlines()[-1] if err else "")
            say("   거울에서 고치던 것이 있으면 작업 사본으로 옮기세요(start 후 그 파일을 복사).")
            return 1
        say(f"거울을 최신으로 맞췄습니다(+{bh}).")
        return 0
    say(f"거울에 안 올린 커밋 {ah}개(뒤처짐 {bh}) — 최신 위에 다시 얹습니다.")
    for l in git("log", "--format=   %h %cd %s", "--date=format:%m-%d %H:%M", f"{REMOTE}/{MAIN}..HEAD", cwd=m).splitlines()[:8]:
        say(l[:110])
    rc, _, err = git("pull", "--rebase", "--autostash", REMOTE, MAIN, cwd=m, check=False)
    if rc:
        git("rebase", "--abort", cwd=m, check=False)
        subjects = git("log", "--format=%s", f"{REMOTE}/{MAIN}..HEAD", cwd=m).splitlines()
        if subjects and all(AUTO_MARK in x for x in subjects) and not dirty(m):
            # 자동 갱신끼리 같은 자료를 만들어 부딪친 것(서버가 먼저 올림) — 다시 만들 수 있는 자료라 내 쪽을 접는다
            keep = f"refs/backup/auto-{time.strftime('%Y%m%d-%H%M%S')}"
            git("update-ref", keep, "HEAD", cwd=m)
            git("reset", "-q", "--hard", f"{REMOTE}/{MAIN}", cwd=m)
            say(f"자동 갱신 커밋 {len(subjects)}개가 서버 것과 겹쳐 접었습니다(보관: {keep}). 거울은 최신입니다.")
            return 0
        say("✗ 거울의 커밋이 최신과 부딪칩니다 — 사람이 봐야 합니다:\n   " + (err.splitlines()[-1] if err else ""))
        say(f"   보기: git -C \"{m}\" log --oneline {REMOTE}/{MAIN}..HEAD")
        return 1
    if not push:
        say("   올리지는 않았습니다 — 올릴 것이 맞으면: python tools/work.py sync --push")
        return 0
    rc, _, err = git("push", REMOTE, f"HEAD:{MAIN}", cwd=m, check=False, env=SHIP_ENV)
    if rc:
        say("올리지 못했습니다(커밋은 거울에 남아 있고 다음 sync 가 다시 시도): " + (err.splitlines()[-1] if err else ""))
        return 4
    say("거울의 커밋을 올렸습니다.")
    return 0


def cmd_sync(a):
    if not fetch():
        return 4
    return sync_mirror(push=a.push)


def cmd_publish(a):
    """자동 작업(패치 자료·번역·도감)이 거울에서 만든 것을 커밋하고 바로 올린다. 못 올리면 4(커밋은 남는다)."""
    m = mirror()
    if TOP != m:
        say("publish 는 거울에서만 씁니다(작업 사본은 ship).")
        return 2
    if branch(m) != MAIN:
        say(f"거울이 {MAIN} 가지가 아닙니다.")
        return 1
    git("add", "-A", "--", *(a.paths or ["site"]), cwd=m)
    rc, _, _ = git("diff", "--cached", "--quiet", cwd=m, check=False)
    if rc == 0:
        say("바뀐 파일이 없습니다.")
    else:
        staged = [tuple(l.split("\t", 1)) for l in git("-c", "core.quotepath=false", "diff", "--cached",
                                                        "--name-status", "--no-renames", cwd=m).splitlines() if "\t" in l]
        stop, warn = check(staged, cwd=m, data_ok=True)
        if not report(stop, []):
            git("reset", "-q", cwd=m)
            say("검사에 걸려 커밋하지 않았습니다.")
            return 1
        git("commit", "-q", "-m", a.message, cwd=m, env={"HOTS_SCRAP_PUBLISH": "1"})
        say(f"커밋: {git('log', '-1', '--format=%h %s', cwd=m)}")
    if a.no_push:
        return 0
    if not fetch(m):
        return 4
    return sync_mirror(push=True)


def cmd_done(a):
    m = mirror()
    fetch()
    targets = []
    for w in worktrees():
        if w["path"] == m or wt_dir() not in w["path"].parents:
            continue
        if a.name and w["path"].name != a.name:
            continue
        targets.append(w)
    if a.name and not targets:
        say(f"그런 작업 사본이 없습니다: {a.name}")
        return 2
    rc_all = 0
    for w in targets:
        p, br = w["path"], w.get("branch", "")
        ah, _ = ahead_behind(p)
        d = dirty(p) + [l for l in git("status", "--porcelain", cwd=p).splitlines() if l.startswith("??")]
        if (ah or d) and not a.force:
            say(f"… {p.name}: 남은 것이 있어 그대로 둡니다(안 올린 커밋 {ah}, 커밋 안 한 파일 {len(d)}). 버리려면 --force")
            rc_all = 1
            continue
        if TOP == p:
            say(f"… {p.name}: 지금 이 사본 안에서 돌고 있어 못 치웁니다 — 거울에서 돌리세요:"
                f"\n     python \"{m / 'tools' / 'work.py'}\" done {p.name}")
            rc_all = 1
            continue
        rc, _, err = git("worktree", "remove", *(["--force"] if a.force else []), str(p), cwd=m, check=False)
        if rc and p.exists():
            shutil.rmtree(p, ignore_errors=True)       # 윈도우: 잠긴 파일 때문에 git 이 폴더를 못 지울 때
            git("worktree", "prune", cwd=m, check=False)
        if br:
            git("branch", "-D", br, cwd=m, check=False)
        say(f"✔ 치움: {p.name}" + (" (폴더가 잠겨 일부 남았을 수 있음)" if p.exists() else ""))
    if not targets:
        say("치울 작업 사본이 없습니다.")
    return rc_all


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("status")
    sub.add_parser("setup")
    s = sub.add_parser("sync"); s.add_argument("--push", action="store_true", help="거울에 남은 커밋도 올린다(자동 작업이 올리다 만 것)")
    s = sub.add_parser("start"); s.add_argument("name")
    s = sub.add_parser("serve"); s.add_argument("port", nargs="?", type=int); s.add_argument("--slot", type=int)
    s = sub.add_parser("check"); s.add_argument("--data", action="store_true", help="자동 작업 자리를 고친 것이 맞다")
    s = sub.add_parser("ship"); s.add_argument("--data", action="store_true", help="자동 작업 자리를 고친 것이 맞다(알림 끔)")
    s.add_argument("--yes", action="store_true", help="미리보기를 보고 확인했다 — 묻지 않고 올린다")
    s = sub.add_parser("preview"); s.add_argument("--data", action="store_true")
    sub.add_parser("gate")
    s = sub.add_parser("done"); s.add_argument("name", nargs="?"); s.add_argument("--force", action="store_true")
    s = sub.add_parser("publish"); s.add_argument("-m", "--message", required=True)
    s.add_argument("--no-push", action="store_true"); s.add_argument("paths", nargs="*")
    a = ap.parse_args()
    if not a.cmd:
        ap.print_help()
        return 2
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    return globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
