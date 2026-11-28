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
        # 위키 용어표의 영어는 게임 글의 근거 열쇠로 확인한 공식 영어다 — 다수결로 고른 게임 글 짝보다 앞선다
        # (다수결은 '핵'→Nuke, '정화'→Purge 처럼 같은 한국어가 여러 영어로 쓰일 때 틀렸다). 'A (B)'·'A / B' 꼴은 앞 것만
        for x in t.get("용어", []):
            if x.get("공식") and x.get("영어"):
                out[x["공식"]] = re.split(r"\s*(?:\(|/)\s*", x["영어"])[0].strip()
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
        # 열쇠 이름으로 맞댄다(위키가 카드에 칸을 더해도 어긋나지 않게). 열쇠가 언어마다 다르면(hots_json ko·en) 차례로
        if len(set(k) & set(e)) >= 0.8 * max(len(k), len(e)):
            for key in k:
                if key in e:
                    pair(k[key], e[key], out)
        else:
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
    # 시스템 문서 — 번역한 영어판 report/system_cards_en/<id>.json 을 한국어판과 칸끼리 짝짓는다.
    # 문서마다 wiki/s/<id>.json(그 문서를 열 때만 받음) + 모든 위키 화면이 받는 문서 이름표 wiki/s/_names.json
    # 공식 이름표(common.json)에 있는 낱말은 빼서 덮어쓰지 않는다 — 번역이 문맥 따라 고른 말(레가르 '정화' = Purge)이
    # 사이트 전체의 공식 용어(정화 = Cleanse)를 바꾸면 안 된다
    rep = ROOT.parent / "HotS" / "report"
    official = json.loads(OUT.read_text(encoding="utf-8"))
    sd = dst / "s"
    sd.mkdir(exist_ok=True)
    names, cnt = {}, 0
    # 한국어 쪽은 위키에 **실제로 실린** 글(site/wiki/data/systems.json — wiki_build 가 공식 용어로 다듬은 것)을 쓴다.
    # report/system_cards 원본과 글자가 다르면('주문력' → '기술 위력') 화면 글과 안 맞는다
    sysj = json.loads((SITE / "wiki" / "data" / "systems.json").read_text(encoding="utf-8"))
    shown = {c.get("id"): c for c in sysj.get("카드", [])}
    for ef in sorted((rep / "system_cards_en").glob("*.json")):
        if ef.name == "_overview.json":
            kd = sysj.get("한눈에")
        elif ef.name.startswith("_"):
            continue
        else:
            kd = shown.get(ef.stem)
        if not kd:
            continue
        ed = json.loads(ef.read_text(encoding="utf-8"))
        so = {}
        pair(kd, ed, so)
        so = {k: v for k, v in so.items() if k not in official}
        (sd / ef.name).write_text(json.dumps(so, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        cnt += len(so)
        if isinstance(kd, dict) and kd.get("이름") and isinstance(ed, dict) and ed.get("이름"):
            names[kd["이름"]] = ed["이름"]
            for k in ("갈래", "상태 요약", "요약", "한줄"):   # 시스템 목록·관련 문서에 보이는 칸
                if kd.get(k) and ed.get(k) and kd[k] not in official:
                    names[kd[k]] = ed[k]
    kp = rep / "system_cards_en" / "_keys.json"   # 카드마다 지은 칸 이름(조건 아래 등) — 손 번역
    if kp.exists():
        for k, v in json.loads(kp.read_text(encoding="utf-8")).items():
            if not k.startswith("_") and k not in official:
                names.setdefault(k, v)
    (sd / "_names.json").write_text(json.dumps(names, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  시스템 문서 낱말 {cnt}개 · 문서 이름 {len(names)}개")
    old = dst / "_systems.json"
    if old.exists():
        old.unlink()
    print(f"{dst} — 영웅 {n}명 · 평균 {tot // max(n, 1) // 1024}KB · 전장 낱말 {len(out)}개")


if __name__ == "__main__":
    main()
