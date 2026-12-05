# -*- coding: utf-8 -*-
"""영어판 영웅별·전장별 패치 이력 — heroes_en/<id>.json, battlegrounds_en/<slug>.json (2026-12-02).

    python pipeline/steps/build_hero_history_en.py

build_patch_index.py 가 만드는 heroes/·battlegrounds/ 와 같은 꼴이다. 다른 점만:
  공식 블록 = 블리자드 영어 원문(index.json 의 en), 제목 = titleEn, 데이터 변경 = 영어 게임 글로 비교한 diffEn,
  current(지금 기술·특성 목록) = 최신 본 서버 빌드의 영어 이름.
index.json 이 먼저 만들어져 있어야 한다(build_patch_index → diff_heroes_data_en → 이것).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PN = ROOT / "site" / "data" / "patchnotes"
sys.path.insert(0, str(Path(__file__).resolve().parent))


def main():
    rows = json.loads((PN / "index.json").read_text(encoding="utf-8"))
    hist_h, hist_b, cache = {}, {}, {}

    def doc(p):
        if p not in cache:
            cache[p] = json.loads((PN / p).read_text(encoding="utf-8"))
        return cache[p]

    for r in rows:
        key = {"date": r["date"], "kind": r["kind"], "title": r.get("titleEn") or r["title"], "build": r["build"], "version": r["version"],
               "newsId": r["newsId"], "isPtr": bool(r.get("isPtr")) or r["kind"] == "ptr", "translated": None, "lang": "en"}
        slot = r["date"] + "|" + str(r["build"])
        if r.get("en") and (PN / r["en"]).exists():
            d = doc(r["en"])
            for sec in d.get("sections", []):
                for h in sec.get("heroes", []):
                    for hid in h.get("heroIds") or ([h["heroId"]] if h.get("heroId") else []):
                        hist_h.setdefault(hid, {}).setdefault(slot, {**key, "official": [], "data": None})["official"].append(
                            {"section": sec["name"], "html": h["html"], "changes": h.get("changes", [])})
                for it in sec.get("items", []):
                    for hid in it.get("heroIds") or ([it["heroId"]] if it.get("heroId") else []):
                        hist_h.setdefault(hid, {}).setdefault(slot, {**key, "official": [], "data": None})["official"].append(
                            {"section": sec["name"] + (" · " + it["under"] if it.get("under") else ""), "html": it["html"], "changes": it.get("changes", [])})
                    if it.get("battleground"):
                        hist_b.setdefault(it["battleground"], {}).setdefault(slot, {**key, "official": []})["official"].append(
                            {"section": sec["name"] + (" · " + it["under"] if it.get("under") else ""), "html": it["html"]})
        dp = r.get("diffEn") or None
        if dp and (PN / dp).exists():
            dd = doc(dp)
            for hid, h in dd["heroes"].items():
                e = hist_h.setdefault(hid, {}).setdefault(slot, {**key, "official": [], "data": None})
                e["data"] = {"from": dd["from"], "to": dd["to"], "added": h.get("added", False), "removed": h.get("removed", False), "changes": h["changes"]}

    # 지금 기술·특성 목록 — 최신 본 서버 빌드를 영어 게임 글로
    current = {}
    try:
        import diff_heroes_data as D
        import build_talent_data as B
        builds = json.loads((PN / "builds.json").read_text(encoding="utf-8"))
        live = [b for b in builds if not b["isPtr"]][-1]
        hero, en = B.resolve(live["version"], "enus")
        norm = D.normalize(hero, en)
        for hid, cur in norm.items():
            current[hid] = {"build": live["version"],
                            "abilities": [{"id": k, "name": v["name"], "type": v["type"], "icon": v["icon"]} for k, v in cur["abilities"].items()],
                            "talents": sorted([{"id": k, "name": v["name"], "level": v["level"], "type": v["type"], "icon": v["icon"], "sort": v.get("sort") or 0}
                                               for k, v in cur["talents"].items()], key=lambda t: (t["level"], t["sort"]))}
    except (Exception, SystemExit) as e:   # 자료가 없으면 한국어판의 current 를 그대로 쓴다 (resolve 는 SystemExit 를 던진다)
        print("  최신 빌드 영어 목록을 못 만듦:", e)

    (PN / "heroes_en").mkdir(exist_ok=True)
    (PN / "battlegrounds_en").mkdir(exist_ok=True)
    for hid, m in hist_h.items():
        cur = current.get(hid)
        if cur is None and (PN / "heroes" / f"{hid}.json").exists():
            cur = json.loads((PN / "heroes" / f"{hid}.json").read_text(encoding="utf-8")).get("current")
        entries = [m[k] for k in sorted(m, reverse=True)]
        (PN / "heroes_en" / f"{hid}.json").write_text(json.dumps({"id": hid, "lang": "en", "current": cur, "entries": entries}, ensure_ascii=False), encoding="utf-8")
    for slug, m in hist_b.items():
        entries = [m[k] for k in sorted(m, reverse=True)]
        (PN / "battlegrounds_en" / f"{slug}.json").write_text(json.dumps({"id": slug, "lang": "en", "entries": entries}, ensure_ascii=False), encoding="utf-8")
    ko_h = {p.stem for p in (PN / "heroes").glob("*.json")}
    print(f"영어 영웅 이력 {len(hist_h)}개(한국어판 {len(ko_h)}개 · 영어판에만 없는 것 {sorted(ko_h - set(hist_h))[:8]}), 전장 이력 {len(hist_b)}개")


if __name__ == "__main__":
    main()
