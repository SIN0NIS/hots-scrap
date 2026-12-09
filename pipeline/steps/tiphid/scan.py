# -*- coding: utf-8 -*-
"""툴팁 미표기 **전수 조사** — 기술·특성마다 실제로 걸리는 효과를 사슬 끝까지 따라가 모으고, 툴팁 글과 맞댄다.

    python tooltip_hidden/scan.py                       # 전부 → tooltip_hidden/all.json
    python tooltip_hidden/scan.py --only greymane       # 모드 하나만(시험)

한 기술에서 출발해 효과 → 효과 → 버프로 내려가면서
  · 버프의 **부모 틀**(StormStun·StormReveal·StormUnstoppableParent…)로 종류를 가른다(이름 짐작이 아님)
  · ApplyBehavior 의 WhichUnit 으로 **누구에게** 거는지(자신 / 대상)
  · ValidatorArray·CaseArray 의 **특성 검사기**(CValidatorPlayerTalent Find=1)로 '이 특성을 찍어야 켜짐'을 가린다
    → 특성 조건이 붙은 가지는 기술이 아니라 **그 특성의 것**으로 옮긴다
  · Chance=0 효과(특성이 켜 주기 전까지 꺼짐)는 기술 쪽에서 뺀다
그다음 툴팁(kokr)에 그 종류를 뜻하는 말이 있는지 본다. 없으면 '미표기'.
결과는 **모든 효과**(적힌 것까지)를 싣는다 — 사이트 단계가 걸러 쓴다.
"""
import argparse, json, re, sys, time
from collections import Counter, defaultdict
from pathlib import Path

import os
ROOT = Path(__file__).resolve().parents[3]           # 저장소
# 해석기(engine/)와 게임 원본 XML 창고: HOTS_XML(update_wiki.py 가 넘긴다) > 저장소 옆 hots_xml > 그 위 hots_xml(작업 사본)
XML = Path(os.environ["HOTS_XML"]) if os.environ.get("HOTS_XML") else next(
    (p for p in (ROOT.parent / "hots_xml", ROOT.parent.parent / "hots_xml") if (p / "engine").is_dir()), ROOT.parent / "hots_xml")
WORK = XML / "tooltip_hidden"                         # 중간 결과(all.json) — 저장소 밖
sys.path.insert(0, str(XML))
from engine import catalog as C                       # noqa: E402
from engine.hero import load_strings, playable        # noqa: E402
from engine.walk import LINK_TAGS, LINK_ATTRS         # noqa: E402


def hero_buttons(cat, hid):
    """그 영웅의 (단추, 종류, 기술 id, 특성 id) — hots_xml/tooltip_errors/scan.py 와 같은 것(거기에 기대지 않으려고 옮겨 둠)."""
    out = []
    for el in cat.entries.get(("Hero", hid), []):
        for a in el.findall("HeroAbilArray"):
            if a.get("Button"):
                out.append((a.get("Button"), "기술", a.get("Abil"), None))
        for t in el.findall("TalentTreeArray"):
            tid = t.get("Talent")
            face = abil = None
            for te in cat.entries.get(("Talent", tid), []):
                f = te.find("Face")
                if f is not None:
                    face = f.get("value")
                ab = te.find("Abil")
                if ab is not None:
                    abil = ab.get("value")
            if face:
                out.append((face, f"특성 {t.get('Tier')}-{t.get('Column')}", abil, tid))
    seen, uniq = set(), []
    for r in out:
        if r[0] not in seen:
            seen.add(r[0])
            uniq.append(r)
    return uniq


def builds():
    """창고의 판 폴더(2.57.1.98858 꼴), 오래된 것부터."""
    return sorted((p.name for p in XML.iterdir() if re.fullmatch(r"\d+\.\d+\.\d+\.\d+", p.name) and (p / "mods").is_dir()),
                  key=lambda v: tuple(map(int, v.split("."))))


def strings(build, locale):
    """그 판의 글. 최신 판 폴더엔 글이 없을 수 있어(꺼낼 때 빠짐) 있는 가장 가까운 옛 판에서 읽는다."""
    order = [build] + [b for b in reversed(builds()) if b != build]
    for b in order:
        s = load_strings(XML / b, locale) or {}
        if len(s) >= 1000:
            return s
    return {}

# 부모 틀 → 종류. 위에서부터 먼저 맞는 것(조상 사슬을 다 본다)
TEMPLATES = [
    ("StormStun", "기절"), ("StormRoot", "속박"), ("StormSilence", "침묵"), ("StormBlind", "실명"),
    ("StormSleep", "수면"), ("StormPolymorph", "변이"), ("StormFear", "공포"), ("StormTauntParent", "도발"),
    ("StormEaten", "먹힘"), ("StormTimeStopParent", "시간 정지"), ("StormStasisIceBlock", "정지"),
    ("StormStasisAir", "정지"), ("StormStasisRemoved", "정지"), ("StormStasis", "정지"),
    ("StormUnstoppableParent", "저지 불가"), ("StormInvulnerable", "무적"), ("StormProtect", "보호"),
    ("StormEvasion", "회피"), ("StormReveal", "드러냄"), ("StormUnrevealableCloak", "은신"),
    ("StormTempCloak", "은신"), ("StormPersistentCloak", "은신"),
    ("StormDamageReductionAttackSpeedSlow", "공격 속도 감소"), ("StormSlowParent", "감속"),
    ("StormSprint", "이동 속도 증가"), ("StormArmorPermanent", "방어력"), ("StormArmor", "방어력"),
    ("StormDamageReduction", "피해 감소"), ("StormDamageIncrease", "피해 증가"),
    ("StormHealReduction", "치유 감소"), ("StormShield", "보호막"), ("StormDisplacement", "밀침"),
    ("PushPullParent", "밀침"),
]
TPL = dict(TEMPLATES)
SKIP_TPL = {"CarryBehaviorParent", "StormGenericToken", "StormQuestToken", "StormTimedLife", "TimedLife", "HeroXPCurve",
            "StormStackingComboMarker", "TalentBucketBlock", "StormDot", "StormMacguffin", "Mounted"}
# 툴팁에 이 말이 있으면 '적혀 있다' — 좁게(거르기 전 목록의 기준). 넓은 말은 SAID_WIDE(거르는 단계)
SAID = {
    "기절": r"기절|얼어|얼려", "속박": r"이동 불가|속박|묶", "침묵": r"침묵", "실명": r"실명", "수면": r"잠|수면", "변이": r"변이",
    "공포": r"공포", "도발": r"도발", "먹힘": r"먹|삼키|삼켜|가둡", "시간 정지": r"시간|정지|멈", "정지": r"정지|멈|행동|가둡|갇|아무",
    "저지 불가": r"저지 불가|저지불가|저지할 수 없|저지되지", "무적": r"무적|대상으로 지정|피해를 받지 않|피해를 입지 않",
    "보호": r"보호|피해를 받지 않", "회피": r"회피|막아|막습", "드러냄": r"드러", "은신": r"은신|은폐|보이지 않",
    "공격 속도 감소": r"공격 속도", "감속": r"느려|감속|이동 속도", "이동 속도 증가": r"이동 속도|빨라",
    "방어력": r"방어력|받는 피해", "피해 감소": r"피해[^.]{0,20}감소|방어력|받는 피해", "피해 증가": r"피해[^.]{0,20}증가|공격력|위력",
    "치유 감소": r"치유|회복", "보호막": r"보호막", "밀침": r"밀|끌어|끌고|당기|당겨|날려|넘어|튕|던|물러",
}
# 거르는 단계에서 쓰는 넓은 말(같은 뜻의 다른 표현: 기술 위력 감소·돌진·흡수 …)
SAID_WIDE = {
    "기절": r"기절|얼어|얼려", "속박": r"이동 불가|속박|묶", "침묵": r"침묵", "실명": r"실명", "수면": r"잠|수면", "변이": r"변이",
    "공포": r"공포", "도발": r"도발", "먹힘": r"먹|삼키|삼켜|가둡", "시간 정지": r"시간|정지|멈", "정지": r"정지|멈|행동|가둡|갇|아무",
    "저지 불가": r"저지 불가|저지불가|저지할 수 없|저지되지", "무적": r"무적|대상으로 지정|피해를 받지 않|피해를 입지 않",
    "보호": r"보호|피해를 받지 않|면역|흡수|받는 피해", "회피": r"회피|막아|막습|빗나", "드러냄": r"드러", "은신": r"은신|은폐|보이지 않",
    "공격 속도 감소": r"공격 속도", "감속": r"느려|감속|이동 속도", "이동 속도 증가": r"이동 속도|빨라|돌진|약진|질주|미끄러|도약|추적",
    "방어력": r"방어력|받는 피해", "피해 감소": r"피해[^.]{0,20}감소|방어력|받는 피해|위력[^.]{0,12}감소|공격력[^.]{0,20}감소", "피해 증가": r"피해[^.]{0,20}증가|공격력|위력|추가 피해|비례하여 피해",
    "치유 감소": r"치유|회복", "보호막": r"보호막|흡수|방벽", "밀침": r"밀|끌어|끌고|당기|당겨|날려|넘어|튕|던|물러|위치를 바꿉",
}
TAG = re.compile(r"<[^>]+>")


def ancestry(cat, eid, fam="Behavior"):
    out, seen = [], set()
    while eid and eid not in seen:
        seen.add(eid)
        els = cat.entries.get((fam, eid))
        if not els:
            break
        par = next((e.get("parent") for e in reversed(els) if e.get("parent")), None)
        if par:
            out.append(par)
        eid = par
    return out


def kind_of(cat, eid):
    anc = ancestry(cat, eid)
    if any(a in SKIP_TPL for a in anc):
        return None
    for a in [eid] + anc:
        if a in TPL:
            return TPL[a]
    # 틀 없이 직접 적은 것 — 이동 속도 배수로만 가른다
    try:
        v = cat.field("Behavior", eid, "Modification.UnifiedMoveSpeedFactor")
        if isinstance(v, (int, float)) and v:
            return "감속" if v < 0 else "이동 속도 증가"
    except Exception:                                  # noqa: BLE001
        pass
    return None


def talent_gate(cat, vid, depth=0):
    """검사기 하나가 '이 특성을 찍었을 때만' 이면 그 특성 id 들. 아니면 빈 집합."""
    if not vid or depth > 4:
        return set()
    for f in ("Validator",):
        els = cat.entries.get((f, vid))
        if not els:
            continue
        el = els[-1]
        if el.tag == "CValidatorPlayerTalent":
            find = cat.raw("Validator", vid, "Find")
            val = cat.raw("Validator", vid, "Value")
            return {val} if (find == "1" and val) else set()
        if el.tag == "CValidatorCombine":
            neg = cat.raw("Validator", vid, "Negate") == "1"
            typ = (cat.raw("Validator", vid, "Type") or "And")
            subs = [c.get("value") for c in el.iter("CombineArray") if c.get("value")]
            gs = [talent_gate(cat, s, depth + 1) for s in subs]
            if neg:
                return set()
            if typ == "And":
                return set().union(*gs) if gs else set()
            return set.intersection(*gs) if gs and all(gs) else set()
        if el.tag == "CValidatorUnitCompareBehaviorCount":
            # '이 버프가 있을 때만' — 그 버프를 특성이 주면 그 특성, 아니면 '~버프'(다른 기술·효과가 켜져 있을 때만)
            beh = cat.raw("Validator", vid, "Behavior")
            try:
                val = float(cat.raw("Validator", vid, "Value") or 0)
            except ValueError:
                val = 0
            cmp_ = cat.raw("Validator", vid, "Compare") or "GE"
            has = (val >= 1 and cmp_ in ("GE", "EQ", "GT")) or (val == 0 and cmp_ in ("GT", "NE"))
            if not beh or not has:
                return set()
            if beh in TALBEH:
                return set(TALBEH[beh])
            return {"?" + vid} if re.search(r"Talent", vid) else {"~" + beh}
    return set()


TALBEH = {}      # 버프 id → 그 버프를 주는 특성들(영웅마다 main 이 채운다)


def talent_names(tid, face, hp, skill_parts, hid=""):
    """특성을 가리키는 이름 조각들 — 블리자드는 효과 id 에 특성 이름을 넣는다.
    특성 id·단추 id 둘 다에서 영웅 이름·앞뒤 꼬리(Mastery·Talent…)를 떼고, 기술 이름을 앞에서 뗀 것도 넣는다
    (LeoricWraithWalkOminousWraithTalent → WraithWalkOminousWraith · OminousWraith)."""
    out = set()
    for x in (tid, face):
        if not x:
            continue
        # 영웅 앞머리: 영웅 id 전체(MeiOW) 먼저, 아니면 첫 낱말(Mei)
        sf = x[len(hid):] if hid and x.startswith(hid) else (x[len(hp):] if x.startswith(hp) else x)
        sf = re.sub(r"^(Mastery|Talent|Hero)", "", sf)
        sf = re.sub(r"(Talent|Passive|Quest|Button)$", "", sf)
        out.add(sf)
        for sp in skill_parts:
            if sp and sf.startswith(sp):
                out.add(sf[len(sp):])
    common = {"Damage", "Duration", "Cooldown", "Passive", "Reduction", "Increase", "MoveSpeed", "Movement", "Armor", "Healing", "Shield", "Empowered", "Upgrade", "Range"}
    return sorted(v for v in out if len(v) >= 6 and v not in common)


NEG = re.compile(r"Not|DoesNot|Without|Lacks|Missing")


def name_gate(eid, sufs, own):
    """id 에 특성 고유 이름(영웅 이름을 뗀 특성 id)이 들어 있으면 그 특성들 — 블리자드 이름 짓기가 한결같다."""
    if not sufs or not eid:
        return set()
    return {t for t, vs in sufs.items() if any(v in eid and v not in own for v in vs)}


def walk(cat, starts, skip_inert, max_depth=9, sufs=None, own=""):
    """(깊이, 갈래, id, 요소, 누구, 특성 조건) — 버프·밀침만 돌려준다."""
    out, seen = [], set()
    stack = [(s, 0, "대상", frozenset()) for s in starts if s]
    while stack:
        eid, d, who, gate = stack.pop(0)
        key = (eid, who, gate)
        if d > max_depth or key in seen:
            continue
        seen.add(key)
        for f in sorted(cat.by_id.get(eid, [])):
            els = cat.entries.get((f, eid))
            if not els:
                continue
            el = els[-1]
            if f in ("Actor", "Model", "Sound", "Button", "Requirement", "Validator", "Footprint", "Accumulator", "Upgrade"):
                continue
            if el.tag.startswith(("CEffectRemoveBehavior", "CEffectModifyBehavior")):
                continue                                  # 버프를 지우거나 시간만 바꾸는 효과 — 거는 것이 아니다
            ch0 = next((e.find("Chance") for e in reversed(els) if e.find("Chance") is not None), None)   # 덮어쓴 정의 중 마지막으로 적힌 Chance
            if skip_inert and ch0 is not None and (ch0.get("value") or "").strip() in ("0", "0.000000"):
                continue
            g = set(gate) | name_gate(eid, sufs, own)
            for v in list(el.iter("ValidatorArray")) + list(el.iter("DisableValidatorArray")):   # 버프의 '켜짐 조건' 도
                vid = v.get("value")
                g |= talent_gate(cat, vid)
                if vid and not NEG.search(vid):
                    g |= name_gate(vid, sufs, own)
            g = frozenset(g)
            w = who
            if el.tag == "CEffectApplyBehavior":
                wu = cat.raw("Effect", eid, "WhichUnit.Value") or cat.raw("Effect", eid, "WhichUnit")
                if wu in ("Caster", "Source", "Origin"):
                    w = "자신"
            if f == "Behavior" or el.tag == "CEffectApplyForce":
                out.append((d, f, eid, el, w, g))
            for ch in el.iter():
                if ch.tag == "CaseArray":
                    cv = ch.get("Validator")
                    cg = g | frozenset(talent_gate(cat, cv)) | (frozenset(name_gate(cv, sufs, own)) if cv and not NEG.search(cv) else frozenset())
                    v = ch.get("Effect")
                    if v and v in cat.by_id:
                        stack.append((v, d + 1, w, frozenset(cg)))
                    continue
                if ch.tag not in LINK_TAGS:
                    continue
                for a in LINK_ATTRS:
                    v = ch.get(a)
                    if v and v in cat.by_id:
                        stack.append((v, d + 1, w, g))
    return out


def fnum(cat, eid, path):
    try:
        v = cat.field("Behavior", eid, path)
        return round(v, 4) if isinstance(v, (int, float)) else None
    except Exception:                                  # noqa: BLE001
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", default=None, help="판(없으면 창고의 최신)")
    ap.add_argument("--only", default=None)
    ap.add_argument("--out", default=str(WORK / "all.json"))
    a = ap.parse_args()
    a.build = a.build or builds()[-1]
    root = XML / a.build
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    say = lambda *x: print(*x, file=sys.stderr, flush=True)
    ko = strings(a.build, "kokr")
    say("글", len(ko))
    mods = {}
    for d in sorted((root / "mods" / "heromods").iterdir()):
        if d.is_dir():
            for f in d.rglob("*.xml"):
                for m in re.finditer(r'<CHero\s+id="([^"]+)"', f.read_text(encoding="utf-8", errors="replace")):
                    mods.setdefault(m.group(1), d.name.split(".")[0])
    full = C.Catalog(root).load()
    heroes = playable(full)
    del full
    groups = defaultdict(list)
    for h in heroes:
        groups[mods.get(h, "__none__")].append(h)
    if a.only:
        groups = {k: v for k, v in groups.items() if k == a.only}
    rows, t0 = [], time.time()
    for gi, (mod, hs) in enumerate(sorted(groups.items()), 1):
        cat = C.Catalog(root, hero_mod=mod).load()
        for h in hs:
            btns = hero_buttons(cat, h)
            tal_ids = {tid for _f, _k, _a, tid in btns if tid}
            skill_abils = {ab for _f, _k, ab, tid in btns if not tid and ab}
            hp = re.match(r"[A-Z][a-z]+", h).group() if re.match(r"[A-Z][a-z]+", h) else h
            skill_parts = sorted({(ab[len(h):] if ab.startswith(h) else ab[len(hp):] if ab.startswith(hp) else ab) for ab in skill_abils if ab},
                                 key=len, reverse=True)
            faces = {tid: fc for fc, _k, _a, tid in btns if tid}
            sufs = {t: talent_names(t, faces.get(t), hp, skill_parts, h) for t in tal_ids}
            sufs = {t: v for t, v in sufs.items() if v}
            TALBEH.clear()
            for t in tal_ids:
                for te in cat.entries.get(("Talent", t), []):
                    for b in te.iter("BehaviorArray"):
                        if b.get("value"):
                            TALBEH.setdefault(b.get("value"), set()).add(t)
            items = defaultdict(list)        # (단추) → 효과들
            meta = {}
            for face, kind, abil, tid in btns:
                meta[face] = (kind, abil, tid)
                starts = [abil] if (not tid or abil not in skill_abils) else []
                if tid:
                    for te in cat.entries.get(("Talent", tid), []):
                        starts += [b.get("value") for b in te.iter("BehaviorArray") if b.get("value")]
                own = (abil or "") + (face or "")
                for d, f, eid, el, who, gate in walk(cat, starts, skip_inert=not tid, sufs=None if tid else sufs, own=own):
                    k = "밀침" if el.tag == "CEffectApplyForce" else kind_of(cat, eid)
                    if not k:
                        continue
                    real = {x for x in gate if not x.startswith(("?", "~"))}
                    owner = face
                    if real and not tid:
                        # 특성 조건 가지 → 그 특성으로(이 영웅의 특성일 때만), 아니면 버린다
                        pref = name_gate(eid, sufs, own) & real      # 버프 이름이 가리키는 특성이 먼저
                        t = next((t for t in sorted(pref) + sorted(real) if t in tal_ids), None)
                        if not t:
                            continue
                        owner = next(fc for fc, kk, ab, ti in btns if ti == t)
                    rec = {"종류": k, "id": eid, "누구": who, "깊이": d,
                           "지속 시간": fnum(cat, eid, "Duration") if f == "Behavior" else None,
                           "이동 속도": fnum(cat, eid, "Modification.UnifiedMoveSpeedFactor") if f == "Behavior" else None,
                           "조건": sorted(gate),
                           # 조건이 끝나면 풀리는 버프(예: 띄워진 동안만 드러냄) — 지속 시간은 '최대'
                           "최대": bool(f == "Behavior" and any(e.find("RemoveValidatorArray") is not None for e in cat.entries.get(("Behavior", eid), [])))}
                    items[owner].append(rec)
            # 여러 단추에 같이 붙은 효과(고유 능력·영웅 전체) 표시
            seen_in = Counter()
            for face, L in items.items():
                for r in {x["id"] for x in L}:
                    seen_in[r] += 1
            for face, L in items.items():
                kind, abil, tid = meta[face]
                tip = TAG.sub("", ko.get("Button/Tooltip/" + face, ""))
                uniq = {}
                for r in L:
                    k2 = (r["종류"], r["누구"])
                    # 자기 자신이 걸려 있나 보는 검사(갱신·중첩용)는 '다른 효과 조건' 이 아니다
                    r["조건"] = [c for c in r["조건"] if c != "~" + r["id"]]
                    if k2 in uniq:
                        u = uniq[k2]
                        if r["id"] not in u["ids"]:
                            u["ids"].append(r["id"])
                        # 같은 효과에 여러 길로 닿으면 조건은 **모든 길에 공통인 것만** — 한 길이라도 조건이 없으면 조건 없음
                        u["조건"] = sorted(set(u["조건"]) & set(r["조건"]))
                        u["최대"] = u.get("최대") and r.get("최대")
                        if (r["지속 시간"] or 0) > (u["지속 시간"] or 0):
                            u["지속 시간"] = r["지속 시간"]
                    else:
                        uniq[k2] = dict(r, ids=[r["id"]])
                effs = []
                for r in uniq.values():
                    r["적힘"] = bool(re.search(SAID.get(r["종류"], "$^"), tip))
                    r["여러 단추"] = max(seen_in[i] for i in r["ids"])
                    effs.append(r)
                rows.append({"이름표": sufs.get(tid, []) if tid else [],
                             "영웅id": h, "영웅": ko.get(f"Hero/Name/{h}", h), "단추": face, "종류": kind, "기술id": abil,
                             "특성id": tid, "이름": ko.get("Button/Name/" + face, face), "툴팁": tip, "효과": effs})
        say(f"[{gi}/{len(groups)}] {mod:<16} {len(hs)}명 · {time.time() - t0:.0f}초")
        del cat
    Path(a.out).write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding="utf-8")
    n = sum(1 for r in rows for e in r["효과"] if not e["적힘"])
    say(f"단추 {len(rows)}개 · 효과 {sum(len(r['효과']) for r in rows)} · 미표기 {n} → {a.out}")


if __name__ == "__main__":
    main()
