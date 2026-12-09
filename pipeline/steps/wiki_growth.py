# -*- coding: utf-8 -*-
"""모든 레벨 성장률 표 — 위키 통계의 '성장률' 탭이 읽는다(site/data/growth.json).

위키 영웅 자료(site/wiki/data/hero/<id>.json, 노트북이 만든다)의 `레벨 성장` 줄(항목 id · 칸 · 레벨마다)에
**누구 것인지**(영웅 본체 · 일반 공격 · 기술 · 특성 · 소환물)와 **무슨 값인지**(피해 · 최대 생명력 · 보호막 …)를 붙인다.

누구 것인지 찾는 순서
  1. 기술·특성 자료 안에 그 id 가 그대로 나오면(피해 출처 · 거는 효과 출처 · 특성 강화 id) 그 기술·특성
  2. Hero<영웅> 유닛이면 영웅 본체, 영웅 이름을 뗀 나머지가 Weapon·Damage 뿐이면 일반 공격
  3. 아니면 id 를 낱말로 쪼개(CamelCase) 기술·특성 id 와 낱말이 가장 많이 겹치는 것(복수형 s 는 떼고 견준다)
  못 찾으면 이름 없이 id 를 낱말로 풀어 둔다. 추정으로 붙인 것은 `g`(guess) 1.

출력은 줄 배열 [영웅 id, 주인 이름, 주인 갈래, 값 이름, 레벨마다, 항목 id, 추정] — 2026-12-09 사용자 요청('모든 성장률을 알고 싶다').
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "site" / "wiki" / "data" / "hero"
OUT = ROOT / "site" / "data" / "growth.json"

FIELD = [   # (칸 정규식, 이름) — 위에서부터
    (r"^LifeMax$", "최대 생명력"), (r"^LifeStart$", None), (r"^LifeRegenRate$", "생명력 재생"),
    (r"^ShieldsMax$", "최대 보호막"), (r"^ShieldsStart$", None), (r"^ShieldRegenRate$", "보호막 재생"),
    (r"^EnergyMax$", "최대 자원"), (r"^EnergyStart$", None), (r"^EnergyRegenRate$", "자원 재생"),
    (r"^RechargeVitalRate$", "회복량"), (r"ModifyLimit", "보호막"), (r"DamageResponse\.Maximum", "피해 상한"),
    (r"VitalRegenArray\[(Life|0)\]", "생명력 재생(효과)"), (r"VitalMaxArray\[(Life|0)\]", "최대 생명력(효과)"),
    (r"VitalMaxArray\[(Shields|1)\]", "최대 보호막(효과)"), (r"VitalRegenArray\[(Energy|2)\]", "자원 재생(효과)"),
    (r"VitalArray\[(Life|0)\]\.Change", "생명력 변화"), (r"FlatShieldBonus", "보호막 추가"),
    (r"MultiplierPerStep", "단계마다 배율"), (r"AmountArray\[Quest\]", "퀘스트 보상"),
    (r"^Scale$", "누적 배율"), (r"^MaxAccumulation$", "누적 상한"), (r"^MinAccumulation$", "누적 하한"),
    (r"^Value$", "조건 수치"), (r"^Offset$", "더하는 값"), (r"FlatModifierArray", "고정 보정"),
    (r"CooldownTimeUse", "재사용 대기시간"), (r"^Duration$", "지속 시간"), (r"^Period$", "주기"),
    (r"^Amount$", None),   # 피해·회복은 항목 id 로 가른다
]
GENERIC = {"Damage", "Dmg", "Weapon", "Talent", "Hero", "Mastery", "Effect", "Set", "Search", "Apply", "Behavior",
           "Dummy", "Base", "Modify", "Unit", "Launch", "Missile", "Impact", "Persistent", "Dot", "Initial", "Creation"}


def words(s):
    return re.findall(r"[A-Z][a-z]+|[A-Z]+(?![a-z])|\d+", s or "")


def stem(w):
    return w[:-1] if len(w) > 3 and w.endswith("s") else w


def field_name(cat, field, item):
    for pat, nm in FIELD:
        if re.search(pat, field):
            if pat == r"^Amount$":
                return "회복량" if re.search(r"Heal|Healing|Regen|Life(?!Steal)", item) and not re.search(r"Damage", item) else "피해"
            return nm
    return field


def owners(d):
    """(이름, 갈래, id, 그 안의 문자열) — 기술은 '기술', 특성은 '특성'"""
    out = []
    for a in d.get("기술") or []:
        out.append((a.get("이름") or a["id"], "기술", a["id"], json.dumps(a, ensure_ascii=False)))
    for t in d.get("특성") or []:
        out.append((t.get("이름") or t["id"], "특성", t["id"], json.dumps(t, ensure_ascii=False)))
    return out


def main():
    if not SRC.exists():
        print("위키 영웅 자료가 없다:", SRC); return 0
    rows, stat = [], {"exact": 0, "guess": 0, "none": 0}
    docs = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in sorted(SRC.glob("*.json"))}
    names = {k: v.get("이름") or k for k, v in docs.items()}
    # 다른 영웅 것(초↔갈처럼 한 몸을 나눈 영웅)은 그 영웅의 기술·특성에서 찾는다 — 기술·특성 id 첫 낱말로 주인을 안다
    first_owner = {}
    for k, v in docs.items():
        for o in owners(v):
            w = words(o[2])
            if w: first_owner.setdefault(w[0], {}).setdefault(k, 0); first_owner[w[0]][k] += 1
    for f in sorted(SRC.glob("*.json")):
        d = docs[f.stem]
        hid = d.get("id") or f.stem
        own0 = owners(d)
        # 영웅 이름 낱말(기술 id 첫 낱말 가운데 가장 흔한 것) — 견줄 때 뺀다
        first = {}
        for _, _, i, _ in own0:
            w = words(i)
            if w: first[w[0]] = first.get(w[0], 0) + 1
        hw0 = {max(first, key=first.get)} if first else set()
        hw0 |= set(words(hid))
        for g in d.get("레벨 성장") or []:
            item, field, cat, rate = g.get("항목", ""), g.get("칸", ""), g.get("카탈로그", ""), g.get("레벨마다")
            lab = field_name(cat, field, item)
            if lab is None or rate is None:
                continue
            own, hw, who = own0, hw0, ""
            w0 = (words(item) or [""])[0]
            if w0 not in hw0 and w0 not in GENERIC and w0 in first_owner:   # 첫 낱말이 다른 영웅 것
                other = max(first_owner[w0], key=first_owner[w0].get)
                if other != f.stem and other in docs:
                    own, hw, who = owners(docs[other]), {w0} | set(words(other)), names[other] + " · "
            ws = [w for w in words(item) if w not in hw]
            core = {stem(w) for w in ws} - {stem(x) for x in GENERIC}
            name, kind, guess = None, None, 0
            if item in ("Hero" + hid,) or (cat == "Unit" and item.startswith("Hero")):
                name, kind = "영웅 본체", "본체"
            elif not core and ("Weapon" in ws or "Attack" in ws):
                name, kind = "일반 공격", "일반 공격"
            if name is None:
                hit = [o for o in own if f'"{item}"' in o[3]]
                if hit:
                    hit.sort(key=lambda o: (o[1] != "특성" if "Talent" in item else o[1] != "기술"))
                    name, kind = hit[0][0], hit[0][1]
            if name is None and core:
                best, bs = None, 0
                for o in own:
                    ow = {stem(w) for w in words(o[2]) if w not in hw} - {stem(x) for x in GENERIC}
                    s = len(core & ow)
                    if s and (s > bs or (s == bs and best and len(ow) < len(best[4]))):
                        best, bs = (*o, ow), s
                if best:
                    name, kind, guess = best[0], best[1], 1
            if name is None and ("Weapon" in ws or "Attack" in ws):
                name, kind, guess = "일반 공격", "일반 공격", 1
            if name is None:
                name, kind, guess = " ".join(ws) or item, "?", 1
            name = who + name
            if cat == "Unit" and kind != "본체":
                kind = "소환물"
            stat["none" if kind == "?" else "guess" if guess else "exact"] += 1
            rows.append([hid, name, kind, lab, rate, item, guess])
    OUT.write_text(json.dumps({"_doc": "레벨 성장률 전부 — pipeline/steps/wiki_growth.py. 줄: [영웅 id, 주인, 갈래, 값, 레벨마다, 항목 id, 추정]",
                               "rows": rows}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"growth.json: {len(rows)}줄 · 그대로 {stat['exact']} · 추정 {stat['guess']} · 못 찾음 {stat['none']} · {OUT.stat().st_size // 1024}KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
