# -*- coding: utf-8 -*-
"""3D 뷰어(/hero3d/) 영어 낱말표 — site/shared/i18n/hero3d.json 을 만든다(2026-12-14).

    python pipeline/steps/build_i18n_hero3d.py [--web <hots_hero_web>] [--xml <hots_xml/판 폴더>]

3D 뷰어는 다른 저장소(hots_hero_m3)지만 이 사이트의 scrap.js 를 부르므로 낱말표만 여기 두면 영어로 바뀐다.
화면 글(단추·안내)은 hero3d_ui.json 에 손으로 쓴다. 스킨·색배합 이름은 게임 글 Skin/Name 의 한국어·영어 짝에서
영웅 이름을 뺀 것이다. 같은 한국어가 영웅마다 다른 영어면 "@<영웅>" 칸에 따로 담는다(i18n.js 가 그 영웅 것만 쓴다).
"""
import argparse
import collections
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "site" / "shared" / "i18n"
HAN = re.compile(r"[가-힣]")


def skins(xml, lang):
    d = {}
    for f in (xml / "mods").rglob("gamestrings.txt"):
        if f"{lang}.stormdata" in f.as_posix():
            for ln in f.read_text(encoding="utf-8", errors="replace").splitlines():
                k, _, v = ln.partition("=")
                if k.startswith(("Skin/Name/", "Hero/Name/")) and v:
                    d.setdefault(k.lower(), re.sub(r"<[^>]+>", "", v).strip().strip('"'))
    return d


def short(full, hero):
    """'Mad Axe Garrosh' → 'Mad Axe'. 영웅 이름이 이름 속에 녹아 있으면(El Jefe Garrosh 아닌 꼴) 통째로"""
    for n in (hero, hero.split()[-1], hero.split()[0]):
        s = re.sub(r"\s*,?\s*\b" + re.escape(n) + r"\b\s*,?\s*", " ", full).strip(" ,")
        if s and s != full:
            return s
    return full


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--web", default=str(ROOT.parent / "hots_hero_web"))
    ap.add_argument("--xml", required=True)
    a = ap.parse_args()
    web, xml = Path(a.web), Path(a.xml)
    ko, en = skins(xml, "kokr"), skins(xml, "enus")
    names = {h["name_ko"]: h["name_en"] for h in json.loads((ROOT / "site/data/builds/index.json").read_text(encoding="utf-8"))["heroes"]}
    # 색배합 이름(영웅 이름 뺀 한국어)이 화면 글자다. 게임 글 전체에서 «한국어 이름 빼기» 가 같은 것을 찾는다
    per, miss = {}, collections.Counter()
    labels = collections.defaultdict(set)
    for p in (web / "h").glob("*.html"):
        m = re.search(r"window\.PAGE=(\{.*?\});</script>", p.read_text(encoding="utf-8", errors="replace"), re.S)
        if not m:
            continue
        pg = json.loads(m.group(1))
        slug = re.sub(r"^[\d-]+_", "", p.stem)
        for s in pg["skins"]:
            labels[(slug, pg["title"])].add(s["label"])
        vf = web / "data" / "variations" / f"{pg.get('varsKey')}.js"
        if vf.exists():
            labels[(slug, pg["title"])].update(json.loads('"' + x + '"') for x in re.findall(r'"label":"((?:[^"\\]|\\.)*)"', vf.read_text(encoding="utf-8", errors="replace")))
    byhero = collections.defaultdict(list)
    for k, v in ko.items():
        if k.startswith("skin/name/") and en.get(k):
            byhero[v].append(en[k])
    pairs = [(v, e) for v, es in byhero.items() for e in es]
    for (slug, title), ls in labels.items():
        hk = re.sub(r"\s*\(.*", "", title)
        he = names.get(hk, "")
        out = {}
        for lab in ls:
            if not HAN.search(lab):
                continue
            norm = lab.replace(" ", "")
            c = [e for v, e in pairs if hk in v and v.replace(hk, "").replace(" ", "").strip(",") == norm]
            c = c or [e for v, e in pairs if v.replace(" ", "") == norm and (not he or he.split()[0] in e or len(byhero[v]) == 1)]
            c = c or [e for v, e in pairs if hk in v and norm in v.replace(" ", "")][:1]
            if c:
                out[lab] = short(collections.Counter(c).most_common(1)[0][0], he) if he else c[0]
            else:
                miss[f"{slug}:{lab}"] += 1
        # 색배합 이름에는 스킨 이름이 같이 붙어 온다('Charged Zann Esu') — 한국어 단추처럼 앞말만 남긴다
        base = sorted({v for v in out.values() if len(v) > 3}, key=len, reverse=True)
        for k, v in out.items():
            for b in base:
                if b != v and re.search(r"\s" + re.escape(b) + r"$", v):
                    out[k] = v[:-len(b)].strip()
                    break
        per[slug] = out
    votes = collections.defaultdict(collections.Counter)
    for o in per.values():
        for k, v in o.items():
            votes[k][v] += 1
    ui = json.loads((D / "hero3d_ui.json").read_text(encoding="utf-8"))
    doc = {"_doc": "3D 뷰어 영어 낱말표 — build_i18n_hero3d.py 가 만든다(손 낱말은 hero3d_ui.json)", "_판": xml.name}
    doc.update({k: c.most_common(1)[0][0] for k, c in sorted(votes.items())})
    doc.update({k: v for k, v in ui.items() if not k.startswith("_")})
    for slug, o in sorted(per.items()):
        d = {k: v for k, v in o.items() if doc.get(k) != v and k not in ui}
        if d:
            doc["@" + slug] = d
    (D / "hero3d.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("낱말", len(doc), "· 못 찾은 이름", len(miss), list(miss)[:60])


if __name__ == "__main__":
    main()
