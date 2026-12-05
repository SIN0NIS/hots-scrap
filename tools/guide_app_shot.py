# -*- coding: utf-8 -*-
"""사용법의 '리플레이 세부 통계 프로그램 창' 사진(site/guide/shots/donut-app.jpg)을 찍는다.

프로그램(HotSDonut)은 이 저장소 밖에 있고 창에는 내 계정·리플레이 이름이 뜬다. 그래서 진짜 자료 대신
**지어낸 계정 둘·리플레이 몇 판**을 끼워 창을 띄우고(설정 파일도 건드리지 않는다) 화면을 찍는다.
번호 상자 자리는 위젯 자리에서 재어 shots.json 의 donut-app 에 적는다(guide_shots.py 는 이 항목을 그대로 둔다).

    python tools/guide_app_shot.py [프로그램 tools 폴더]
        기본: ../03_도구/replay_mode_sinonis_date261030/tools  (donut_app.py 가 있는 곳)
준비물: pip install pillow. 창이 2초쯤 화면 맨 앞에 떴다가 닫힌다.
"""
import ctypes, io, json, os, pathlib, sys, tempfile, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "guide"
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "03_도구" / "replay_mode_sinonis_date261030" / "tools"

try:
    ctypes.windll.shcore.SetProcessDpiAwareness(1)      # 위젯 자리와 화면 사진이 같은 픽셀을 쓰게
except Exception:
    pass
sys.path.insert(0, str(SRC))
import tkinter as tk                                     # noqa: E402
import donut_app as A                                    # noqa: E402
from PIL import ImageGrab                                # noqa: E402

MAPS = ["브락시스 전초기지", "은빛 도시", "브락시스 항전", "공포의 정원", "영원의 전쟁터", "잃어버린 동굴", "공업 지구", "용의 둥지",
        "저주받은 골짜기", "하늘 사원", "불지옥 신단", "파멸의 탑"]
now = time.time()


class Fake(type(pathlib.Path())):
    """있지도 않은 리플레이 파일 — 창은 이름(stem)과 시각만 쓴다"""


def replays(n, off):
    out = []
    for i in range(n):
        t = now - off - i * 2400 - (i // 4) * 60000
        out.append((t, pathlib.Path(time.strftime("%Y-%m-%d %H.%M.%S ", time.localtime(t)) + MAPS[(i + off) % len(MAPS)] + ".StormReplay")))
    return out


ACCS = [("100000001/3-Hero-1-1234567", replays(14, 0)), ("100000002/3-Hero-1-7654321", replays(6, 90000))]
TAGS = {ACCS[0][0]: "플레이어#1234", ACCS[1][0]: "부계정#5678"}
MEM = {"lang": "ko", "fixed": True, "acc_tags": TAGS, "account": ACCS[0][0]}

tmp = pathlib.Path(tempfile.mkdtemp(prefix="guide_app_"))
for i, kind in ((0, ""), (1, " (간이)"), (3, ""), (6, " (간이)")):      # 결과가 있는 판 넷(세부 둘 · 간이 둘)
    f = tmp / (ACCS[0][1][i][1].stem + kind + ".hsd")
    f.write_bytes(b"")
    os.utime(f, (ACCS[0][1][i][0] + 900, ACCS[0][1][i][0] + 900))

A.accounts = lambda: ACCS
A.settings = lambda: MEM
A.save_settings = lambda **kw: MEM.update(kw)
A.OUT_DIR = tmp
A.GD.mode = lambda: "pack"
A.GD.builds = lambda: [98785]
A.LANG = "ko"

root = tk.Tk()
try:
    root.iconbitmap(default=str(SRC / "donut.ico"))
except Exception:
    pass
app = A.App(root)
root.attributes("-topmost", True)
root.geometry("+60+40")
root.update()
time.sleep(0.6)
root.update()
row = next(i for i in app.tree.get_children(ACCS[0][0]) if i in app.paths)
app.tree.selection_set(row)
root.update()

# 창 테두리까지(그림자 빼고)
rect = (ctypes.c_long * 4)()
hwnd = ctypes.windll.user32.GetParent(root.winfo_id()) or root.winfo_id()
if ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(rect), ctypes.sizeof(rect)) != 0:
    ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect))
X0, Y0, X1, Y1 = rect[0], rect[1], rect[2], rect[3]
time.sleep(0.4)
img = ImageGrab.grab(bbox=(X0, Y0, X1, Y1), all_screens=True)


def wbox(*ws, pad=4):
    x0 = min(w.winfo_rootx() for w in ws); y0 = min(w.winfo_rooty() for w in ws)
    x1 = max(w.winfo_rootx() + w.winfo_width() for w in ws); y1 = max(w.winfo_rooty() + w.winfo_height() for w in ws)
    return [max(0, x0 - pad - X0), max(0, y0 - pad - Y0), x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]


def rowbox(tree, iid, pad=2):
    x, y, w, h = tree.bbox(iid)
    return [tree.winfo_rootx() + x - pad - X0, tree.winfo_rooty() + y - pad - Y0, tree.winfo_width() - 20 + 2 * pad, h + 2 * pad]


def btn(text):
    def walk(w):
        for c in w.winfo_children():
            try:
                if c.winfo_class() == "TButton" and c.cget("text") == text:
                    return c
            except tk.TclError:
                pass
            r = walk(c)
            if r:
                return r
    return walk(root)


done = next(i for i in app.tree.get_children(ACCS[0][0]) if app.tree.item(i, "values")[0].startswith("✔"))
marks = [
    rowbox(app.tree, ACCS[0][0]),                                   # 1 계정 폴더
    rowbox(app.tree, done),                                         # 2 결과가 있는 판
    wbox(app.go),                                                   # 3 통계 만들기
    wbox(btn("간이 통계 (재생 없이)")),                              # 4 간이 통계
    wbox(btn("결과 보기")),                                          # 5 결과 보기
    wbox(btn("파일 고르기…")),                                       # 6 파일 고르기
    wbox(app.res),                                                  # 7 처리된 결과
    wbox(app.bar, pad=6),                                           # 8 진행 막대(위가 상태 글)
    wbox(btn("계정 이름 바꾸기 (F2)")),                               # 9 계정 이름
]
marks[7][1] -= 26; marks[7][3] += 26                                 # 상태 글 줄까지
(OUT / "shots").mkdir(parents=True, exist_ok=True)
img.convert("RGB").save(OUT / "shots" / "donut-app.jpg", quality=86)
p = OUT / "shots.json"
data = json.loads(p.read_text(encoding="utf-8"))
data["donut-app"] = {"w": img.width, "h": img.height, "marks": [[round(v) for v in m] for m in marks]}
io.open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
root.destroy()
for f in tmp.glob("*"):
    f.unlink()
tmp.rmdir()
print("donut-app", img.size, len(marks))
