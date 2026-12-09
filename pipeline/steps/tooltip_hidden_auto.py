# -*- coding: utf-8 -*-
"""툴팁 미표기 **자동 감지** — 모든 기술·특성의 효과를 게임 XML 에서 끝까지 따라가 툴팁과 맞대고, 걸러서, 교차 검증한다.

    python pipeline/steps/tooltip_hidden_auto.py [--build <판>]

차례(한 줄씩, 동시에 아님 — 조사가 몇 분 걸린다)
    ① tiphid/scan.py    모든 기술·특성 → <hots_xml>/tooltip_hidden/all.json (저장소 밖)
    ② tiphid/export.py  잡음 거르기 → site/data/tooltip_hidden_auto.json(걸러 낸 것) · tooltip_hidden_all.json(거르기 전 전부, 뺀 까닭)
    ③ tiphid/verify.py  다른 길(거꾸로 추적·영문 툴팁·부모 틀)로 교차 검증 — 떨어진 것은 빼고 까닭을 all 에 적는다

게임 원본 XML 과 해석기(hots_xml 의 engine/)가 있어야 해서 **노트북**에서 돈다 —
herodex_update.py 가 도감을 만든 뒤 이것을 부른다(update_wiki.py → 위키 갱신 때마다 같이).
해석기 자리: HOTS_XML(update_wiki.py 가 넘긴다) > 저장소 옆 hots_xml.
사람이 고른 목록(tooltip_hidden.json, PICKS)은 따로다 — 그건 tooltip_hidden.py.
"""
import argparse, os, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "site" / "data" / "tooltip_hidden_auto.json"


def run(name, *args):
    env = dict(os.environ, PYTHONIOENCODING="utf-8")
    p = subprocess.run([sys.executable, str(HERE / "tiphid" / name), *args], cwd=str(ROOT), env=env)
    if p.returncode:
        raise SystemExit(f"!! {name} 실패({p.returncode})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", default=None, help="판(없으면 창고의 최신)")
    a = ap.parse_args()
    b = ["--build", a.build] if a.build else []
    run("scan.py", *b)
    if not a.build:                                   # export·verify 에도 같은 판을 박아 넘긴다
        sys.path.insert(0, str(HERE / "tiphid"))
        import importlib.util
        sp = importlib.util.spec_from_file_location("th_scan", HERE / "tiphid" / "scan.py")
        m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
        b = ["--build", m.builds()[-1]]
    run("export.py", str(OUT), *b)
    run("verify.py", str(OUT), *b)


if __name__ == "__main__":
    main()
