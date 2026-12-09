# -*- coding: utf-8 -*-
"""툴팁 오류 예상 목록의 작은 색인 — 특성 찍기가 '⚠ 툴팁 오류 예상' 꼬리표를 달 때 읽는다(site/data/builds/tiperr.json, 2KB 안팎).

원본 site/data/tooltip_errors.json(노트북이 만든다, 80KB)은 '자세히' 칸을 열 때만 받고, 늘 받는 것은 이 색인뿐이다.
꼴: {"판": 원본 판, "영웅": {영웅 id: ["sk-<기술 id>" | "tal-<특성 id>", ...]}}
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "site" / "data" / "tooltip_errors.json"
OUT = ROOT / "site" / "data" / "builds" / "tiperr.json"


def main():
    if not SRC.exists():
        print("툴팁 오류 목록이 없다:", SRC); return 0
    d = json.loads(SRC.read_text(encoding="utf-8"))
    idx = {h: sorted(v) for h, v in sorted((d.get("영웅") or {}).items()) if v}
    OUT.write_text(json.dumps({"판": d.get("판"), "영웅": idx}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"tiperr.json: 영웅 {len(idx)}명 · {sum(map(len, idx.values()))}곳 · {OUT.stat().st_size}B")
    return 0


if __name__ == "__main__":
    sys.exit(main())
