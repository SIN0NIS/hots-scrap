# -*- coding: utf-8 -*-
"""게임 자료(XML) 변경점 — 툴팁 글에 안 드러나는 변경을 잡는다 (2026-12-09)

왜: 2.57.1.98858 에서 가즈로 '폭탄 던지기'(20레벨)의 터진다늄 폭탄 재사용 대기시간 감소가 3초 → 2초로 바뀌었는데
    블리자드가 툴팁 글은 그대로 "3초" 로 두었다. diff_heroes_data 는 툴팁 글(HDP 가 푼 결과)만 견주므로 놓쳤다.
    그래서 원본 XML 을 빌드끼리 직접 견준다.

    python pipeline/steps/diff_xml.py              # builds.json 의 이웃 빌드 중 XML 이 둘 다 있는 쌍만(있는 것은 건너뜀)
    python pipeline/steps/diff_xml.py --extract    # 최신 빌드의 XML 이 창고에 없으면 설치본에서 먼저 꺼낸다(--ptr 테스트 서버)
    python pipeline/steps/diff_xml.py --force      # 있는 것도 다시

읽기: ../hots_xml/<버전>[_ptr]/mods   (저장소 밖 원본 창고. 꺼내는 도구는 ../hots_xml/tools/extract_xml.py)
쓰기: site/data/patchnotes/xml/<a>-<b>[_ptr].json   ← **커밋 대상**. 서버(Actions)에는 원본 XML 이 없으므로
      diff_heroes_data(·_en) 가 이 파일을 읽어 변경점에 합친다(merge). 툴팁 변경에 이미 나온 것은 합칠 때 뺀다.

무엇을 잡나 (영웅 파일만: heromods/<영웅>.stormmod · heroesdata/…/heroes/<영웅>data)
  값   같은 항목·같은 자리의 숫자가 바뀜(재사용 대기시간·피해량·지속시간·특성 보정값 …)
  동작 효과·검사·행동이 붙거나 빠짐(숫자가 아닌 변경) — 버그 수정이 대부분이라 '동작 수정' 한 줄로 묶는다
빼는 것: 겉모습(CActor·CModel·CSound·스킨·컷신·CButton 의 표시용 칸)
"""
import argparse
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from collections import Counter, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILDS = ROOT / "site" / "data" / "patchnotes" / "builds.json"
OUT = ROOT / "site" / "data" / "patchnotes" / "xml"


def store():
    """원본 창고 — 거울(hots_scrap)이면 ../hots_xml, 작업 사본(hots_scrap_wt/<이름>)이면 ../../hots_xml"""
    for p in (ROOT.parent / "hots_xml", ROOT.parent.parent / "hots_xml"):
        if p.is_dir():
            return p
    return ROOT.parent / "hots_xml"


SKIP_TAG = re.compile(r"^C(Actor|Model|Sound|Texture|Skin|Button|Cutscene|Light|Terrain|Footprint|Camera|Preload|Kinetic)")
SKIP_PATH = re.compile(r"skindata|cutscene|announcer|voiceover|banner|spray|emoji", re.I)
SKIP_KEY = re.compile(r"Cutscene|Model|Sound|Actor|Icon|Tooltip|Portrait|ReleaseDate|SortName|InfoText|Rarity|Name$|Description|Hyperlink|Art", re.I)
VISUAL = re.compile(r"Splat|FX|Cursor|Actor|Model|Sound", re.I)
NUM = re.compile(r"^-?\d+(?:\.\d+)?$")
ID_TOK = re.compile(r"[A-Za-z_][A-Za-z0-9_]{5,}")

# 칸 이름 → (한국어, 영어, 단위)
LABELS = [
    (r"TimeUse|Cooldown", "재사용 대기시간", "Cooldown", "초", "s"),
    (r"CountMax|CountStart|CountUse", "충전 횟수", "Charges", "", ""),
    (r"Vital|Energy", "자원 소모", "Cost", "", ""),
    (r"Amount", "양(피해·치유)", "Amount", "", ""),
    (r"Duration|TimedLife|Lifetime", "지속시간", "Duration", "초", "s"),
    (r"Period", "주기", "Period", "초", "s"),
    (r"Radius", "반경", "Radius", "", ""),
    (r"Range|Distance", "거리", "Range", "", ""),
    (r"Arc", "각도", "Arc", "", ""),
    (r"Modifier|Fraction|Factor|Multiplier|Scale", "배율", "Multiplier", "", ""),
    (r"Speed", "속도", "Speed", "", ""),
    (r"Count|Max|Stack", "횟수·상한", "Count", "", ""),
]


def label_of(path):
    for pat, ko, en, uk, ue in LABELS:
        if re.search(pat, path):
            return ko, en, uk, ue
    tail = re.sub(r"\[\d+\]|#\d+|@value", "", path.split("/")[-1])
    return tail, tail, "", ""


def nfmt(v):
    f = float(v)
    s = f"{f:.4f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


# ---------------- XML 읽기 ----------------
def hero_files(ver_dir):
    """영웅 파일만 — 상대 경로(소문자 /) → 실제 경로"""
    mods = ver_dir / "mods"
    out = {}
    for p in mods.rglob("*.xml"):
        rel = p.relative_to(mods).as_posix().lower()
        if ("heromods/" in rel or "/gamedata/heroes/" in rel) and "/gamedata/" in rel and not SKIP_PATH.search(rel):
            out[rel] = p
    return out


def owner_hero(rel):
    m = re.search(r"heromods/([a-z0-9_]+)\.stormmod/", rel) or re.search(r"/gamedata/heroes/([a-z0-9_]+?)data/", rel)
    return m.group(1) if m else None


def parse(p):
    try:
        return ET.parse(p).getroot()
    except ET.ParseError:
        txt = p.read_text(encoding="utf-8", errors="replace")
        try:
            return ET.fromstring(txt)
        except ET.ParseError:
            return None


def flatten(el, base="", out=None):
    """요소 → {자리: 값}. 같은 이름이 여럿이면 index 속성(없으면 차례)으로 자리를 가른다."""
    out = {} if out is None else out
    for k, v in el.attrib.items():
        if k not in ("id", "parent") or base:
            out[f"{base}@{k}"] = v
    seen = Counter()
    for ch in el:
        if not isinstance(ch.tag, str):
            continue
        idx = ch.attrib.get("index")
        key = f"{ch.tag}[{idx}]" if idx is not None else f"{ch.tag}#{seen[ch.tag]}"
        seen[ch.tag] += 1
        flatten(ch, f"{base}/{key}", out)
    return out


def catalog(files):
    """{(태그,id): (상대경로, 평탄화, 요소)} — 영웅 파일 전부"""
    cat = {}
    for rel, p in files.items():
        root = parse(p)
        if root is None:
            continue
        for el in root:
            if not isinstance(el.tag, str):
                continue
            eid = el.attrib.get("id")
            if not eid:
                continue
            cat[(el.tag, eid)] = (rel, flatten(el), el)
    return cat


# ---------------- 누가 쓰는 항목인가 ----------------
def referrers(cat):
    """id → 그 id 를 가리키는 항목 id 들(거꾸로 잇기)"""
    ids = {eid for _, eid in cat}
    rev = {}
    for (tag, eid), (_, flat, _) in cat.items():
        if tag == "CHero" or (tag == "CUnit" and eid.startswith("Hero")):
            continue                      # 영웅 본체는 모든 기술을 가리킨다 — 거쳐 가면 엉뚱한 기술에 붙는다
        for v in flat.values():
            for tok in ID_TOK.findall(v):
                if tok in ids and tok != eid:
                    rev.setdefault(tok, set()).add(eid)
    return rev


def owners_of(norm_hero):
    """XML id → (갈래, 변경점 키). 특성은 talentId, 기술은 abilityId·buttonId → 'button|type'"""
    own = {}
    for key, r in (norm_hero.get("abilities") or {}).items():
        for i in (r.get("id"), r.get("button")):
            if i:
                own.setdefault(i, ("ability", key))
    for key, r in (norm_hero.get("subs") or {}).items():
        for i in (r.get("id"), r.get("button")):
            if i:
                own.setdefault(i, ("sub", key))
    for key, r in (norm_hero.get("talents") or {}).items():
        for i in (key, r.get("id"), r.get("button")):
            if i:
                own[i] = ("talent", key)          # 특성 id 와 같은 이름이면 특성이 이긴다(특성 전용 효과)
    return own


# ---------------- 두 빌드 견주기 ----------------
def talent_mod_label(flat, path):
    """CTalent 의 AbilityModificationArray/Modifications#n/Value → 그 줄의 Entry·Field"""
    m = re.match(r"(.*/Modifications#\d+)/Value#\d+@value$", path)
    if not m:
        return None
    pre = m.group(1)
    entry = next((v for k, v in flat.items() if k.startswith(pre + "/Entry") and k.endswith("@value")), "")
    field = next((v for k, v in flat.items() if k.startswith(pre + "/Field") and k.endswith("@value")), "")
    typ = next((v for k, v in flat.items() if k.startswith(pre + "/Type") and k.endswith("@value")), "")
    return entry, field, typ


def compare(dir_a, dir_b):
    fa, fb = hero_files(dir_a), hero_files(dir_b)
    changed = [r for r in sorted(set(fa) & set(fb)) if fa[r].read_bytes() != fb[r].read_bytes()]
    by_hero = {}
    for rel in changed:
        by_hero.setdefault(owner_hero(rel), []).append(rel)
    out = []
    for hdir, rels in sorted(by_hero.items(), key=lambda x: str(x[0])):
        # 이 영웅의 파일 전부(쓰는 곳 찾기용) — 바뀐 파일만이 아니라
        mine = {r: p for r, p in fb.items() if owner_hero(r) == hdir}
        cat_b = catalog(mine)
        cat_a = catalog({r: fa[r] for r in rels})
        cat_bc = {k: v for k, v in cat_b.items() if v[0] in rels}
        for key in sorted(set(cat_a) | set(cat_bc)):
            tag, eid = key
            if SKIP_TAG.search(tag):
                continue
            a = cat_a.get(key, (None, {}, None))[1]
            b = cat_bc.get(key, (None, {}, None))[1]
            if a == b:
                continue
            vals, adds, rms = [], [], []
            for p in sorted(set(a) | set(b)):
                if SKIP_KEY.search(p):
                    continue
                va, vb = a.get(p), b.get(p)
                if va == vb:
                    continue
                if va is not None and vb is not None and NUM.match(va) and NUM.match(vb) and float(va) != float(vb):
                    vals.append((p, va, vb))
                else:
                    if vb is not None and not NUM.match(vb):
                        adds.append(vb)
                    if va is not None and not NUM.match(va):
                        rms.append(va)
            # 자리만 밀린 목록(EffectArray 사이에 끼움)은 값 묶음으로 견준다
            ca, cb = Counter(v for v in a.values() if not NUM.match(v)), Counter(v for v in b.values() if not NUM.match(v))
            adds = sorted((cb - ca).elements())
            rms = sorted((ca - cb).elements())
            if not key in cat_a:
                adds, rms = [f"{tag} {eid}"], []
            elif not key in cat_bc:
                adds, rms = [], [f"{tag} {eid}"]
            rec = {"heroDir": hdir, "tag": tag, "id": eid, "file": cat_bc.get(key, cat_a.get(key))[0]}
            if vals:
                rec["values"] = []
                for p, va, vb in vals:
                    tm = talent_mod_label(b, p) if tag == "CTalent" else None
                    item = {"path": p, "before": nfmt(va), "after": nfmt(vb)}
                    if tm:
                        item["entry"], item["field"], item["modType"] = tm
                    rec["values"].append(item)
            if adds or rms:
                rec["added"], rec["removed"] = adds[:12], rms[:12]
            if rec.get("values") or rec.get("added") or rec.get("removed"):
                out.append(rec)
        # 쓰는 곳 찾기 자료는 merge 때 다시 만들지 않도록 여기서 잇는다
        rev = referrers(cat_b)
        for rec in out:
            if rec["heroDir"] == hdir:
                rec["chain"] = chain_ids(rec["id"], rev)
    return out


def chain_ids(eid, rev, depth=6, limit=40):
    """이 항목을 가리키는 위쪽 항목들(가까운 순) — merge 가 특성·기술을 찾을 때 쓴다"""
    seen, q, out = {eid}, deque([(eid, 0)]), []
    while q and len(out) < limit:
        cur, d = q.popleft()
        if d >= depth:
            continue
        for r in sorted(rev.get(cur, ())):
            if r not in seen:
                seen.add(r)
                out.append(r)
                q.append((r, d + 1))
    return out


# ---------------- 변경점에 합치기 (diff_heroes_data · _en 이 부른다) ----------------
def hero_id_of(hdir, norm):
    for hid in norm:
        if hid.lower() == hdir:
            return hid
    return None


def owner_from(rec, own):
    if rec["id"] in own:
        return rec["id"]
    for i in rec.get("chain") or []:
        if i in own:
            return i
    return max((i for i in own if rec["id"].startswith(i) and len(i) >= 8), key=len, default=None)


NUMS = re.compile(r"-?\d+(?:\.\d+)?")


def tooltip_nums(changes):
    """툴팁 변경에서 빠진 숫자·생긴 숫자(절댓값)"""
    gone, came = set(), set()
    for c in changes:
        for f in c.get("changes") or []:
            d = f.get("diff")
            if d:
                for m in re.finditer(r"\[\[-([\s\S]*?)-\]\]", d):
                    gone |= {abs(float(x)) for x in NUMS.findall(m.group(1))}
                for m in re.finditer(r"\{\{\+([\s\S]*?)\+\}\}", d):
                    came |= {abs(float(x)) for x in NUMS.findall(m.group(1))}
            else:
                gone |= {abs(float(x)) for x in NUMS.findall(str(f.get("before", "")))}
                came |= {abs(float(x)) for x in NUMS.findall(str(f.get("after", "")))}
        if c.get("type") == "stat":
            gone |= {abs(float(x)) for x in NUMS.findall(json.dumps(c.get("before")))}
            came |= {abs(float(x)) for x in NUMS.findall(json.dumps(c.get("after")))}
    return gone, came


def shown(va, vb, gone, came):
    a, b = abs(float(va)), abs(float(vb))
    for k in (1, 100):
        if any(abs(a * k - g) < 1e-6 for g in gone) and any(abs(b * k - c) < 1e-6 for c in came):
            return True
    return False


def put(heroes, hid, H, item, fields):
    entry = heroes.setdefault(hid, {"name": H["name"], "changes": []})
    same = next((c for c in entry["changes"] if c.get("type") == item["type"] and c.get("id") == item["id"]), None)
    if same is not None:
        same.setdefault("changes", []).extend(fields)
        same["xmlPart"] = True
    else:
        entry["changes"].append({**item, "xml": True, "changes": list(fields)})


def merge(heroes, name, norm, lang="ko"):
    """diff 문서의 heroes 에 XML 변경을 더한다. 툴팁 변경에 이미 나온 숫자는 뺀다. 더한 항목 수를 돌려준다."""
    fp = OUT / name
    if not fp.exists():
        return 0
    doc = json.loads(fp.read_text(encoding="utf-8"))
    ko = lang == "ko"
    added, beh = 0, {}
    # 주인 먼저 — 못 찾은 항목은 같은 영웅의 주인 찾은 항목 중 이름 앞부분이 가장 길게 겹치는 것을 따른다
    #   (케리건 UltraliskWeaponDamageSet 은 소환된 유닛의 무기라 위로 거슬러 가도 특성이 안 나온다 → UltraliskCharge… 를 따름)
    oids = {}
    for rec in doc.get("changes", []):
        hid = hero_id_of(rec["heroDir"], norm)
        if hid:
            oids[(hid, rec["id"])] = owner_from(rec, owners_of(norm[hid]))
    for (hid, eid), oid in list(oids.items()):
        if oid:
            continue
        bare = eid.lstrip("$")
        best = max(((len(os.path.commonprefix([bare, o.lstrip("$")])), oids[(h, o)]) for (h, o) in oids if h == hid and oids[(h, o)]), default=(0, None))
        if best[0] >= len(hid) + 8:
            oids[(hid, eid)] = best[1]
    for rec in doc.get("changes", []):
        hid = hero_id_of(rec["heroDir"], norm)
        if not hid:
            continue
        H = norm[hid]
        own = owners_of(H)
        gone, came = tooltip_nums((heroes.get(hid) or {}).get("changes", []))
        oid = oids.get((hid, rec["id"]))
        kind, key = own.get(oid, (None, None))
        if kind == "talent":
            r = H["talents"][key]
            item = {"type": "talent", "id": key, "name": r.get("name") or key, "level": r.get("level")}
        elif kind in ("ability", "sub"):
            r = (H["abilities"] if kind == "ability" else H["subs"])[key]
            item = {"type": "ability", "id": key, "name": r.get("name") or key, "abilityType": r.get("type")}
        else:
            item = {"type": "ability", "id": "xml|other", "name": "기타 게임 자료" if ko else "Other game data"}
        fields = []
        short_id = re.sub(r"^\$?" + re.escape(hid), "", rec["id"], flags=re.I) or rec["id"]
        for v in rec.get("values") or []:
            if shown(v["before"], v["after"], gone, came):
                continue
            if VISUAL.search(v.get("entry") or ""):
                continue                  # 특성이 범위 표시(Splat·FX)만 바꾸는 줄 — 겉모습
            if v.get("field"):
                lk, le, uk, ue = label_of(v["field"])
                tgt = next((x.get("name") for x in H["abilities"].values() if x.get("id") == v.get("entry")), None) or v.get("entry", "")
                lab = f"{tgt} {lk} 보정" if ko else f"{tgt} {le} modifier"
            else:
                lk, le, uk, ue = label_of(v["path"])
                lab = lk if ko else le
                if rec["tag"] == "const" or not re.search(r"[가-힣]", lk):
                    lab = short_id + ("" if rec["tag"] == "const" or lab.lower() in ("", "value") else " " + lab)
            u = uk if ko else ue
            fields.append({"field": lab, "before": v["before"] + u, "after": v["after"] + u,
                           "xml": f"{rec['tag']} {rec['id']} · {v.get('field') or v['path'].lstrip('/')}"})
        slot = (hid, item["type"], item["id"])
        if rec.get("added") or rec.get("removed"):
            beh.setdefault(slot, {"item": item, "ids": []})["ids"].append(rec["id"])
        if fields:
            put(heroes, hid, H, item, fields)
            added += len(fields)
    # 동작 수정(숫자가 아닌 변경)은 기술·특성마다 한 줄로 — 툴팁 글이 이미 바뀐 기술은 그 설명으로 충분하다
    for (hid, typ, iid), g in beh.items():
        entry = heroes.get(hid) or {"changes": []}
        if any(c.get("type") == typ and c.get("id") == iid and not c.get("xml") for c in entry["changes"]):
            continue
        n = len(g["ids"])
        text = f"게임 자료 {n}곳 수정(툴팁에 안 나옴)" if ko else f"{n} game data change{'' if n == 1 else 's'} (not in tooltip)"
        f = {"field": "동작 수정" if ko else "Behavior change", "diff": "{{+" + text + "+}}", "after": text,
             "xml": " · ".join(g["ids"][:8]) + (f" … +{n - 8}" if n > 8 else ""), "behavior": True}
        put(heroes, hid, norm[hid], g["item"], [f])
        added += 1
    added += merge_tips(heroes, doc, norm, ko)
    return added


# ---------------- 툴팁과 실제가 다른 자리 ----------------
# 블리자드가 영어 툴팁 글만 고치고 한국어는 그대로 두는 일이 있다(2.57.1.98858: 가즈로 '폭탄 던지기' 3→2초는
# 실제 너프인데 한국어는 3초 그대로, 스투코프 '악취의 손길' 은 실제 6초 그대로인데 영어만 5→6 으로 바로잡음).
# 한국어 글만 견주는 변경점은 둘 다 못 본다. 영어 글이 바뀌고 한국어 글이 한 글자도 안 바뀐 자리를 모아
# xml/<a>-<b>.json 의 tips 에 둔다 — 서버에는 게임 글 자료가 없어 여기서 만들어 커밋한다.
TIPNUM = re.compile(r'hlt-name="#TooltipNumbers">([^<]*)<')
NUMV = re.compile(r"\d+(?:\.\d+)?")
TIP_FIELDS = ("fullText", "shortText", "cooldownText", "energyText")


def _nums(t):
    out = []
    for s in TIPNUM.findall(t or ""):
        m = NUMV.search(s)
        if m:
            out.append(m.group())
    return out


def tip_gaps(pa, pb):
    try:
        import build_talent_data as BT
        import diff_heroes_data as D
        va, vb = folder(pa), folder(pb)
        _, ka = BT.resolve(va, "kokr"); _, ea = BT.resolve(va, "enus")
        _, kb = BT.resolve(vb, "kokr"); _, eb = BT.resolve(vb, "enus")
    except (SystemExit, Exception) as e:            # 게임 글 자료(heroes-data2)가 없는 PC
        print(f"  툴팁 비교 건너뜀: {e}")
        return []
    g = lambda r: r.get("items", r)
    ka, ea, kb, eb = g(ka), g(ea), g(kb), g(eb)
    out = []
    for tab in ("ability", "talent"):
        for f in TIP_FIELDS:
            K0, E0 = (ka.get(tab) or {}).get(f) or {}, (ea.get(tab) or {}).get(f) or {}
            K1, E1 = (kb.get(tab) or {}).get(f) or {}, (eb.get(tab) or {}).get(f) or {}
            for k, e1 in E1.items():
                e0, k0, k1 = E0.get(k), K0.get(k), K1.get(k)
                if not all(isinstance(x, str) and x for x in (e0, e1, k0, k1)):
                    continue
                if e0 == e1 or k0 != k1 or D.plain(e0) == D.plain(e1):
                    continue
                n0, n1, nk = _nums(e0), _nums(e1), _nums(k1)
                pairs = []
                if len(n0) == len(n1):
                    m = {}
                    if not any(m.setdefault(x, y) != y for x, y in zip(n0, n1)):
                        pairs = sorted([x, y] for x, y in m.items() if x != y)
                out.append({"tab": tab, "key": k, "field": f, "pairs": pairs,
                            "enBefore": D.plain(e0), "enAfter": D.plain(e1), "ko": D.plain(k1),
                            "koStale": sorted({x for x, _ in pairs if x in nk})})
    return out


def merge_tips(heroes, doc, norm, ko):
    """tips → 변경점의 '툴팁과 실제 다름' 줄. 게임 자료(XML)에 같은 숫자 변경이 있으면 '실제로 바뀜'."""
    import diff_heroes_data as D
    real = {}
    for rec in doc.get("changes", []):
        hid = hero_id_of(rec["heroDir"], norm)
        for v in rec.get("values") or []:
            try:
                real.setdefault(hid, set()).add((abs(float(v["before"])), abs(float(v["after"]))))
            except ValueError:
                pass
    n = 0
    for t in doc.get("tips") or []:
        parts = t["key"].split("|")
        hit = None
        for hid, H in norm.items():
            if t["tab"] == "talent" and parts[0] in (H.get("talents") or {}):
                r = H["talents"][parts[0]]
                hit = (hid, {"type": "talent", "id": parts[0], "name": r.get("name") or parts[0], "level": r.get("level")})
            elif t["tab"] == "ability" and len(parts) >= 3:
                key = f"{parts[1]}|{parts[2]}"
                for sec in ("abilities", "subs"):
                    if key in (H.get(sec) or {}):
                        r = H[sec][key]
                        hit = (hid, {"type": "ability", "id": key, "name": r.get("name") or key, "abilityType": r.get("type")})
            if hit:
                break
        if not hit:
            continue
        hid, item = hit
        pr = t["pairs"]
        is_real = bool(pr) and all((abs(float(a)), abs(float(b))) in real.get(hid, set()) for a, b in pr)
        o = ", ".join(a for a, _ in pr); nn = ", ".join(b for _, b in pr)
        if ko:
            if pr and is_real:
                s = f"실제 게임에서 바뀜({o} → {nn}, 게임 자료 확인) · 영어 툴팁은 고쳐졌고 한국어 툴팁은 아직 {o}"
            elif pr:
                s = f"게임 자료는 그대로 · 영어 툴팁 숫자만 바로잡음({o} → {nn}) · 한국어 툴팁은 아직 {o}"
            else:
                s = "게임 자료는 그대로 · 영어 툴팁 글만 고침 · 한국어 툴팁은 그대로"
        else:
            if pr and is_real:
                s = f"Changed {o} → {nn} in game data · Korean client tooltip still says {o}"
            elif pr:
                s = f"Game data unchanged · English tooltip corrected {o} → {nn} · Korean client tooltip still says {o}"
            else:
                s = "Game data unchanged · English tooltip wording only"
        f = {"field": "툴팁과 실제 다름" if ko else "Tooltip vs game", "after": s, "tipGap": True, "real": is_real,
             "pairs": pr, "koStale": t["koStale"], "ko": t["ko"],
             "enDiff": D.text_diff(t["enBefore"], t["enAfter"])}
        entry = heroes.setdefault(hid, {"name": norm[hid]["name"], "changes": []})
        same = next((c for c in entry["changes"] if c.get("type") == item["type"] and c.get("id") == item["id"]), None)
        if same is not None:
            same.setdefault("changes", []).append(f)
            same["tipGap"] = True
        else:
            entry["changes"].append({**item, "tipGap": True, "changes": [f]})
        n += 1
    return n


# ---------------- 실행 ----------------
def folder(b):
    return b["version"] + ("_ptr" if b["isPtr"] else "")


def pairs(builds, ptr=True):
    """diff_heroes_data 와 같은 짝: 라이브는 직전 라이브와, 테스트 서버는 직전 라이브와"""
    prev = None
    for b in builds:
        if b["isPtr"] and not ptr:
            continue
        if prev is not None:
            yield prev, b
        if not b["isPtr"]:
            prev = b


def extract(ptr):
    tool = store() / "tools" / "extract_xml.py"
    if not tool.exists():
        print(f"  꺼내는 도구가 없습니다: {tool}")
        return
    subprocess.run([sys.executable, str(tool), "--only", "mods"] + (["--ptr"] if ptr else []), cwd=str(store()), check=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--extract", action="store_true", help="최신 빌드의 XML 이 창고에 없으면 설치본에서 꺼낸다")
    ap.add_argument("--ptr", action="store_true", help="--extract 를 테스트 서버 설치본에서")
    a = ap.parse_args()
    builds = json.loads(BUILDS.read_text(encoding="utf-8"))
    S = store()
    if a.extract:
        last = [b for b in builds if b["isPtr"] == a.ptr][-1:]
        if last and not (S / folder(last[0]) / "mods").is_dir():
            print(f"창고에 {folder(last[0])} XML 이 없어 설치본에서 꺼냅니다")
            extract(a.ptr)
    OUT.mkdir(parents=True, exist_ok=True)
    done = 0
    for pa, pb in pairs(builds):
        da, db = S / folder(pa) / "mods", S / folder(pb) / "mods"
        name = f"{pa['build']}-{pb['build']}{'_ptr' if pb['isPtr'] else ''}.json"
        if not (da.is_dir() and db.is_dir()):
            continue
        if (OUT / name).exists() and not a.force:
            continue
        ch = compare(da.parent, db.parent)
        doc = {"from": pa["version"], "to": pb["version"], "fromBuild": pa["build"], "toBuild": pb["build"],
               "toPtr": pb["isPtr"], "changes": ch, "tips": tip_gaps(pa, pb)}
        (OUT / name).write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        nv = sum(len(c.get("values") or []) for c in ch)
        print(f"{name:26s} 항목 {len(ch):3d} · 값 {nv:3d}")
        done += 1
    print(f"완료 {done}개 → {OUT}")


if __name__ == "__main__":
    main()
