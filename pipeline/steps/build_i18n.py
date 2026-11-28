# -*- coding: utf-8 -*-
"""영어판 공통 낱말표 — site/shared/i18n/common.json 을 만든다(2026-11-28).

    python pipeline/steps/build_i18n.py [--xml <hots_xml/판 폴더>]

게임 이름(영웅·칭호·유닛·기술·특성·버프)은 게임의 한국어(kokr)·영어(enus) 글 파일을 **같은 열쇠끼리** 짝지어 얻는다.
같은 한국어가 여러 영어로 갈리면 가장 많이 쓰인 쪽. 거기에 위키 자료의 전장 영문 이름·용어(terms.json)와
손으로 쓴 사이트 공통 낱말(shared/i18n/common_ui.json)을 더한다. 화면별 낱말표(hub.json 등)는 손으로 쓴다.
"""
import argparse
import collections
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
OUT = SITE / "shared" / "i18n" / "common.json"
PREFIX = ("Hero/Name/", "Hero/Title/", "Unit/Name/", "Button/Name/", "Abil/Name/", "Behavior/Name/",
          "UI/HeroUtil/Role/", "UI/HeroUtil/ExpandedRole/")
TAG = re.compile(r"<[^>]+>")


def latest_xml():
    base = ROOT.parent / "HotS" / "hots_xml"
    vs = sorted([p for p in base.iterdir() if p.is_dir() and re.match(r"^\d+\.\d+\.\d+\.\d+$", p.name)],
                key=lambda p: [int(x) for x in p.name.split(".")])
    return vs[-1]


def read(lang, xml):
    d = {}
    for f in (xml / "mods").rglob("gamestrings.txt"):
        if f"{lang}.stormdata" not in str(f).replace("\\", "/"):
            continue
        for line in f.read_text(encoding="utf-8", errors="replace").splitlines():
            k, _, v = line.partition("=")
            if k.startswith(PREFIX) and v:
                d.setdefault(k, TAG.sub("", v).strip())
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--xml")
    a = ap.parse_args()
    xml = Path(a.xml) if a.xml else latest_xml()
    ko, en = read("kokr", xml), read("enus", xml)
    votes = collections.defaultdict(collections.Counter)
    for k, v in ko.items():
        e = en.get(k)
        if e and v != e and re.search(r"[가-힣]", v) and len(v) <= 40 and not re.search(r"[가-힣]", e):
            votes[v][e] += 1
    out = {"_doc": "영어판 공통 낱말표 — pipeline/steps/build_i18n.py 가 만든다(손으로 고치지 말 것, 손 낱말은 common_ui.json)",
           "_판": xml.name}
    for v, c in votes.items():
        out[v] = c.most_common(1)[0][0]
    # 위키 자료 — 전장 영문 · 용어 · 세부 칸
    wd = SITE / "wiki" / "data"
    try:
        for m in json.loads((wd / "maps.json").read_text(encoding="utf-8"))["전장"]:
            if m.get("이름") and m.get("영문"):
                out[m["이름"]] = m["영문"]
    except (OSError, ValueError, KeyError):
        pass
    try:
        t = json.loads((wd / "terms.json").read_text(encoding="utf-8"))
        for x in t.get("용어", []):
            if x.get("공식") and x.get("영어"):
                out.setdefault(x["공식"], x["영어"])
        for x in t.get("세부 칸", []):
            if x.get("칸") and x.get("영어"):
                out.setdefault(x["칸"], x["영어"])
    except (OSError, ValueError):
        pass
    # 영웅 이름은 특성 찍기 목록의 영문 이름이 기준(게임 글은 '길 잃은 바이킹' 같은 표기가 여럿)
    try:
        for h in json.loads((SITE / "data" / "builds" / "index.json").read_text(encoding="utf-8"))["heroes"]:
            out[h["name_ko"]] = h["name_en"]
    except (OSError, ValueError, KeyError):
        pass
    ui = SITE / "shared" / "i18n" / "common_ui.json"
    if ui.exists():
        out.update({k: v for k, v in json.loads(ui.read_text(encoding="utf-8")).items() if not k.startswith("_")})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT} — 낱말 {len(out) - 2}개 · 판 {xml.name} · {OUT.stat().st_size // 1024}KB")
    wiki_dicts()


def pair(k, e, out):
    """한국어판·영어판 JSON(같은 해석기가 만든 같은 짜임새)을 칸 차례대로 맞대어 한국어 글 → 영어 글."""
    if isinstance(k, dict) and isinstance(e, dict):
        for a, b in zip(k.values(), e.values()):
            pair(a, b, out)
    elif isinstance(k, list) and isinstance(e, list) and len(k) == len(e):
        for a, b in zip(k, e):
            pair(a, b, out)
    elif isinstance(k, str) and isinstance(e, str) and k != e and re.search(r"[가-힣]", k) and not re.search(r"[가-힣]", e):
        out.setdefault(k.strip(), e.strip())


def wiki_dicts():
    """위키 영웅 문서용 — 영웅마다 shared/i18n/wiki/<id>.json(기술·특성 이름·설명·판정 글), 전장은 wiki/maps.json.
    위키가 영웅 문서를 열 때 scrapLang.load('wiki/<id>') 로 받는다. 뜻이 붙은 JSON(hots_json ko·en)이 원천."""
    src = ROOT.parent / "HotS" / "hots_json"
    dst = SITE / "shared" / "i18n" / "wiki"
    if not (src / "ko" / "heroes").is_dir():
        print("  hots_json 이 없어 위키 낱말표는 건너뜀")
        return
    dst.mkdir(parents=True, exist_ok=True)
    n = tot = 0
    for kf in sorted((src / "ko" / "heroes").glob("*.json")):
        ef = src / "en" / "heroes" / kf.name
        if not ef.exists():
            continue
        out = {}
        pair(json.loads(kf.read_text(encoding="utf-8")), json.loads(ef.read_text(encoding="utf-8")), out)
        (dst / kf.name).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        n += 1
        tot += (dst / kf.name).stat().st_size
    out = {}
    for kf in sorted((src / "ko" / "maps").glob("*.json")):
        ef = src / "en" / "maps" / kf.name
        if ef.exists():
            pair(json.loads(kf.read_text(encoding="utf-8")), json.loads(ef.read_text(encoding="utf-8")), out)
    (dst / "_maps.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{dst} — 영웅 {n}명 · 평균 {tot // max(n, 1) // 1024}KB · 전장 낱말 {len(out)}개")


if __name__ == "__main__":
    main()
