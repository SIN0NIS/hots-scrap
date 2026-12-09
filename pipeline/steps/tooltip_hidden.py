# -*- coding: utf-8 -*-
"""툴팁 미표기 — 게임 자료(위키 영웅 JSON 의 '거는 효과'·'밀침')에는 있는데 게임 툴팁에는 안 적힌 효과 모음.

사용자 요청(2026-12-09): "툴팁 오류 칸처럼 툴팁 미표기 칸 하나 만들고, 실제로 추가 효과가 있지만 툴팁에 없는 것들 정리".
위키 #tiphid 화면과 기술·특성 카드의 'ⓘ 툴팁에 없는 효과' 칸이 읽는다(site/shared/tiphid.js).

만드는 법 — 자동으로 다 싣지 않는다. 자동 후보는 잡음이 많다(특성으로만 켜지는 효과, 영웅 전체 효과가 여러 기술에 붙은 것,
시전자 자신의 내부 '정지' 상태 등). 그래서:
  1) `python pipeline/steps/tooltip_hidden.py --scan` 으로 후보를 본다(설명에 그 낱말이 없는 거는 효과).
  2) 사람이 보고 맞는 것만 아래 PICKS 에 (영웅, 기술 id, 출처, 갈래, 설명, 확신) 으로 적는다.
  3) 그냥 돌리면 PICKS 를 위키 자료에 다시 맞대어 값(지속 시간·수치)을 새로 채운다 — 패치로 출처가 사라지거나
     툴팁에 그 낱말이 생기면 빠지고, 빠진 것은 알려 준다.
꼴: {"판", "안내", "영웅": {영웅 id: {"sk-<id>" | "tal-<id>": [항목…]}}, "전체": n}
"""
import json, re, sys, glob
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERO = ROOT / "site" / "wiki" / "data" / "hero"
OUT = ROOT / "site" / "data" / "tooltip_hidden.json"

# 설명에 이 말이 있으면 '적혀 있다'로 본다
KW = {"감속": r"느려|감속|이동 속도", "이동 속도 증가": r"이동 속도", "기절": r"기절", "방어력": r"방어력|받는 피해[^.]*감소",
      "저지 불가": r"저지 불가|저지불가|저지할 수 없", "정지": r"정지|멈|움직일 수 없|행동할 수 없|행동도 할 수 없",
      "무적": r"무적|대상으로 지정되지 않|피해를 받지 않", "드러냄": r"드러", "속박": r"속박|이동 불가", "은신": r"은신|은폐",
      "침묵": r"침묵", "실명": r"실명", "수면": r"수면|잠", "공포": r"공포", "변이": r"변이", "보호": r"보호|흡수",
      "치유": r"치유|회복|생명력", "재생": r"회복|재생", "보호막": r"보호막", "밀침": r"밀|날려|끌어|잡아당|넘어|튕|던"}

# (영웅, 기술·특성 id, 출처, 어디서 읽나, 갈래, 설명, 확신)
#   확신: "자료" = 게임 자료에 그대로 있고 뜻이 분명 · "추정" = 자료에는 있으나 누구에게 언제 걸리는지는 이름으로 짐작
PICKS = [
    ("Abathur", "AbathurDeepTunnel", "AbathurDeepTunnelTravelBehavior", "거는 효과", "저지 불가", "굴로 들어가 이동하는 동안 잠깐 저지 불가", "자료"),
    ("Barbarian", "BarbarianLeap", "BarbarianLeap", "거는 효과", "저지 불가", "도약해 날아가는 동안 저지 불가", "자료"),
    ("Barbarian", "BarbarianLeap", "BarbarianLeapNoDistanceUnstoppable", "거는 효과", "저지 불가", "제자리(거리 0)로 써도 잠깐 저지 불가", "자료"),
    ("Chen", "ChenBreathOfFire", "BreathofFireArmorReduction", "거는 효과", "방어력", "맞은 적의 방어력 감소", "추정"),
    ("Dehaka", "DehakaBrushstalker", "DehakaBrushstalkerTravelBehavior", "거는 효과", "무적", "수풀로 파고드는 순간 잠깐 무적", "자료"),
    ("Greymane", "GreymaneGoForTheThroat", "GreymaneGoForTheThroatUnstoppable", "거는 효과", "저지 불가", "적에게 도약하는 동안 저지 불가", "자료"),
    ("Hogger", "HoggerHoardapult", "HoggerHoardapultUnstoppableBuff", "거는 효과", "저지 불가", "날아가는 동안 저지 불가", "자료"),
    ("Illidan", "IllidanDive", "IllidanDiveSlow", "거는 효과", "감속", "맞은 대상을 아주 잠깐 크게 느려지게 함", "추정"),
    ("Illidan", "IllidanTheHunt", "IllidanTheHuntMissile", "거는 효과", "저지 불가", "돌진하는 동안 저지 불가", "자료"),
    ("Kaelthas", "KaelthasPyroblast", "KaelthasPyroblastCastingReveal / KaelthasPyroblastMissileReveal", "거는 효과", "드러냄", "시전하는 동안과 화염구가 날아가는 동안 대상이 드러남", "추정"),
    ("KelThuzad", "KelThuzadFrozenTomb", "KelThuzadFrozenTombPrepReveal / KelThuzadFrozenTombCastReveal", "거는 효과", "드러냄", "준비·시전하는 동안 대상이 드러남", "추정"),
    ("Necromancer", "NecromancerBonePrison", "NecromancerBonePrisonReveal", "거는 효과", "드러냄", "대상이 드러남", "자료"),
    ("Nova", "NovaTripleTap", "TripleTapReveal", "거는 효과", "드러냄", "조준·사격하는 동안 대상이 드러남", "추정"),
    ("Stitches", "StitchesHook", "StitchesHookInitialStun", "거는 효과", "기절", "맞은 적을 아주 잠깐 기절시킴(끌려오기 시작할 때)", "자료"),
    ("Tassadar", "TassadarArchon", "TassadarResonanceBeamSlow", "거는 효과", "감속", "공명 광선에 맞은 적이 잠깐 느려짐", "추정"),
    ("Tracer", "TracerRecall", "TracerRecallPrepInvuln", "거는 효과", "무적", "쓰는 순간 아주 잠깐 무적·저지 불가", "자료"),
    ("Tyrael", "TyraelJudgement", "JudgementCharging", "거는 효과", "저지 불가", "대상에게 돌진하는 동안 저지 불가", "자료"),
    ("Varian", "VarianTaunt", "VarianTauntInterruptionStun", "거는 효과", "기절", "아주 짧은 기절로 대상의 정신 집중·시전을 끊음", "추정"),
    ("Zagara", "ZagaraDevouringMaw", "DevouringMawTargetBehavior", "거는 효과", "무적", "먹힌 적은 무적(그 적의 아군도 피해를 주지 못함)", "자료"),
    ("Ragnaros", "RagnarosBigRagMoltenSwing", "RagSwingKnockback", "밀침", "밀침", "맞은 적을 밀쳐 냄", "추정"),
]

VAL_KEYS = ["지속 시간", "주기", "이동 속도", "방어력", "공격 속도", "상태", "거리", "속도"]


def strip(t):
    return re.sub(r"<[^>]+>", "", t or "")


def load():
    out = {}
    for f in sorted(HERO.glob("*.json")):
        out[f.stem] = json.loads(f.read_text(encoding="utf-8"))
    return out


def scan(H):
    """후보 — 설명에 그 낱말이 없는 거는 효과(여러 기술에 같이 붙은 것·특성 이름이 든 것은 뺀다)."""
    camel = lambda s: {w.lower() for w in re.findall(r"[A-Z][a-z]+", s or "") if len(w) > 3}
    picked = {(p[0], p[1], p[2]) for p in PICKS}
    n = 0
    for h, d in H.items():
        sks, tal = d.get("기술", []), d.get("특성", [])
        use = {}
        for a in sks:
            for x in a.get("거는 효과") or []:
                if isinstance(x, dict): use[x.get("출처")] = use.get(x.get("출처"), 0) + 1
        talw = {t["id"]: camel(t["id"]) - camel(h) for t in tal}
        for kind, L in (("sk", sks), ("tal", tal)):
            for a in L:
                desc = strip(a.get("설명"))
                for x in a.get("거는 효과") or []:
                    if not isinstance(x, dict): continue
                    k, src = x.get("종류"), x.get("출처") or ""
                    if k == "이동 속도":
                        v = str(x.get("이동 속도", ""))
                        k = "이동 속도 증가" if v.startswith("+") else "감속" if v.startswith("-") else None
                    if not k or k not in KW or re.search(KW[k], desc): continue
                    if kind == "sk" and use.get(src, 0) > 1: continue
                    sw = camel(src) - camel(h)
                    if kind == "sk" and any(t != a["id"] and w and len(w & sw) >= min(2, len(w)) for t, w in talw.items()): continue
                    mark = "  (실림)" if (h, a["id"], src) in picked else ""
                    print(f"{h:14} {kind} {a['id']:34} {k:8} {src}{mark}\n{'':18}{json.dumps(x, ensure_ascii=False)[:150]}\n{'':18}{desc[:90]}")
                    n += 1
    print("후보", n)


def main():
    H = load()
    if "--scan" in sys.argv:
        scan(H); return 0
    res, miss, total = {}, [], 0
    for h, aid, src, field, kind, note, sure in PICKS:
        d = H.get(h)
        a = next((x for x in (d.get("기술", []) + d.get("특성", [])) if x.get("id") == aid), None) if d else None
        x = next((x for x in (a.get(field) or []) if isinstance(x, dict) and x.get("출처") == src), None) if a else None
        if not x:
            miss.append(f"{h}/{aid}/{src} — 자료에서 사라짐"); continue
        if re.search(KW.get(kind, "$^"), strip(a.get("설명"))):
            miss.append(f"{h}/{aid} — 이제 툴팁에 '{kind}' 이(가) 적혀 있음"); continue
        is_tal = a in d.get("특성", [])
        key = ("tal-" if is_tal else "sk-") + aid
        vals = {k: x[k] for k in VAL_KEYS if k in x}
        res.setdefault(h, {}).setdefault(key, []).append({
            "영웅": d.get("이름") or h, "이름": a.get("이름") or aid, "갈래": kind, "설명": note, "확신": sure,
            "자료": vals, "출처": src, "툴팁": strip(a.get("설명"))[:400]})
        total += 1
    try:
        ver = json.loads((HERO.parent / "heroes.json").read_text(encoding="utf-8")).get("판")
    except Exception:
        ver = None
    OUT.write_text(json.dumps({"판": ver, "전체": total,
        "안내": "게임 자료(XML)에는 있는데 게임 툴팁에는 적히지 않은 효과. 자동 후보를 사람이 골라 실었다(pipeline/steps/tooltip_hidden.py). 게임 화면을 직접 본 것은 아니다.",
        "영웅": res}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"tooltip_hidden.json: {total}건 · 영웅 {len(res)}명 · {OUT.stat().st_size}B")
    for m in miss: print("  빠짐:", m)
    return 0


if __name__ == "__main__":
    sys.exit(main())
