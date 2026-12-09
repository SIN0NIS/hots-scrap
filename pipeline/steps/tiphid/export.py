# -*- coding: utf-8 -*-
"""전수 조사(all.json) → 사이트용 '자동 감지' 목록. 잡음을 거르고, 지난 목록과 맞대어 새로 생긴 것·사라진 것을 남긴다.

    python pipeline/steps/tiphid/export.py site/data/tooltip_hidden_auto.json --build <판>   (보통은 tooltip_hidden_auto.py 가 부른다)

거르는 것(2026-12-09 전수 조사 217건을 눈으로 보고 정함)
  · 탈것·공성 모드·차량 탑승 같은 상태 버프(Mounted·SiegeMode·UsingVehicle…)
  · 정지·시간 정지 — 거의 전부 정신 집중·변신·탑승 중 자기 자신을 묶는 내부 상태
  · 다른 영웅 이름으로 시작하는 효과(공용 특성이 남의 효과까지 따라간 것)
  · 특성 줄에는 **그 특성 이름이 든 효과만**(기술에서 물려받은 효과는 기술 줄에서 다룬다)
  · 기술 줄에서 특성 이름이 든 효과(특성 조건을 못 잡은 것)
  · 영웅의 단추 3개 이상에 같이 붙은 효과(고유 능력·영웅 전체)
"""
import json, re, sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
import importlib.util                                  # noqa: E402
_sp = importlib.util.spec_from_file_location("th_scan", HERE / "scan.py")   # 해석기의 tooltip_errors/scan.py 와 이름이 겹쳐 파일로 부른다
_m = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(_m)
SAID = _m.SAID_WIDE
WIKI = _m.ROOT / "site" / "wiki" / "data" / "hero"   # 사이트 위키의 한국어 설명(최신 판 글)


def wiki_desc():
    """{(영웅, id): 설명} — 최신 빌드 폴더엔 한국어 글이 없어 조사기는 옛 판 글을 읽는다. 위키 설명이 있으면 그걸로 다시 판정."""
    out = {}
    for f in WIKI.glob("*.json"):
        d = json.loads(f.read_text(encoding="utf-8"))
        for a in d.get("기술", []) + d.get("특성", []):
            out[(f.stem, a.get("id"))] = re.sub(r"<[^>]+>", "", a.get("설명") or "")
            NAMES[(f.stem, a.get("id"))] = a.get("이름")
    return out


NAMES = {}
# 사람이 원본 XML 을 열어 보고 뺀 것(2026-12-09 교차 검증). 효과 id → 이유
REJECT = {
    "VarianTauntHeroModifications": "방어력 틀이지만 실제로는 최대 생명력·재생 증가 — 툴팁에 있음",
    "RagnarosLivingMeteorMoltenPowerDamageBoost": "수정 값이 비어 있음(효과 없음)",
    "XalatathVoidStepCasterBehavior": "방어력 틀이지만 방어력 값이 없음 — 순간이동 중 내부 상태",
    "CrusaderBlessedHammerSpeed": "망치 투사체 자신의 속도",
    "CrusaderBlessedHammerOrbitForce": "망치 투사체를 돌리는 힘",
    "SamuroAdvancingStrikesMoveSpeedBuff": "고유 능력 '파죽지세' 효과가 기술에 따라 들어옴(파죽지세 툴팁에 있음)",
    "StitchesGorgePreGorgeCasterBehavior": "역추적으로 닿지 않음",
    "TassadarResonanceBeamSlow": "고유 능력 '공명 광선' 감속(툴팁에 15% 적힘)이 집정관의 강화된 공명 광선에도 따라옴",
}
SKIP_ID = re.compile(r"^(Mounted|SummonedUnitMountBehavior|TalentBucketBlock|SiegeMode|UsingVehicle)$|Mount(ed)?Behavior|Vehicle")
SKIP_KIND = {"정지", "시간 정지"}
TOK = lambda s: (re.match(r"[A-Z][a-z0-9]*", s or "") or [None])[0] if s else None


def main():
    out = Path(sys.argv[1])
    build = sys.argv[sys.argv.index("--build") + 1] if "--build" in sys.argv else None
    R = json.loads((_m.WORK / "all.json").read_text(encoding="utf-8"))
    own = defaultdict(set)
    for r in R:
        own[r["영웅id"]].add(TOK(r["영웅id"]))
        if not r["특성id"] and r["기술id"]:
            own[r["영웅id"]].add(TOK(r["기술id"]))
    every = set().union(*own.values())
    sufs = defaultdict(dict)                         # 특성 → 이름 조각들(scan.py 의 talent_names)
    for r in R:
        if r["특성id"] and r.get("이름표"):
            sufs[r["영웅id"]][r["특성id"]] = r["이름표"]
    bname = {}                                       # 버프 id → 그 버프를 거는 단추 이름(조건부 까닭에 쓴다)
    for r in R:
        for e in r["효과"]:
            for i in e["ids"]:
                bname.setdefault((r["영웅id"], i), r["이름"])
    WD = wiki_desc()
    res, n = defaultdict(dict), 0
    ALL, BTN = [], {}                                # 거르기 전 전부(툴팁에 안 나오는 것) — 왜 걸렀는지와 함께
    for r in R:
        h = r["영웅id"]
        tip = WD.get((h, r["특성id"] or r["기술id"])) or WD.get((h, r["단추"])) or r["툴팁"]
        key = ("tal-" if r["특성id"] else "sk-") + (r["특성id"] or r["기술id"] or r["단추"])
        name = NAMES.get((h, r["특성id"] or r["기술id"])) or r["이름"]
        for e in r["효과"]:
            why, ids = None, list(e["ids"])
            if not tip.strip():
                why = "툴팁을 못 읽음"
            elif re.search(SAID.get(e["종류"], "$^"), tip):
                why = "최신 툴팁에 다른 말로 적힘"
            elif e["여러 단추"] >= 3:
                why = "여러 기술에 같이 붙음(고유 능력·영웅 전체)"
            elif e["종류"] in SKIP_KIND:
                why = "쓰는 동안 자기 몸을 묶는 내부 정지"
            else:
                ids = [i for i in ids if not SKIP_ID.search(i)]
                if not ids:
                    why = "탈것·공성 모드·탑승 상태"
            if not why:
                rj = [REJECT[i] for i in ids if i in REJECT]
                ids = [i for i in ids if i not in REJECT]
                if not ids:
                    why = "원본을 열어 보고 뺌 — " + rj[0]
            if not why:
                ids = [i for i in ids if not (TOK(i) in every and TOK(i) not in own[h])]
                if not ids:
                    why = "다른 영웅의 효과(공용 특성을 따라감)"
            if not why:
                if r["특성id"]:
                    vs = sufs[h].get(r["특성id"]) or []
                    ids = [i for i in ids if any(v in i for v in vs)]
                    if not ids:
                        why = "기술의 기본 효과가 특성에 따라 들어옴"
                else:
                    ids = [i for i in ids if not any(v in i for vs in sufs[h].values() for v in vs)]
                    if not ids:
                        why = "특성을 찍어야 켜지는 효과"
            cond = [c[1:] for c in e.get("조건", []) if c.startswith("~")]
            if not why and cond:
                why = "조건부 — " + (bname.get((h, cond[0])) or cond[0]) + " 이(가) 걸려 있을 때만"
            L = res[h].setdefault(key, [])
            if not why:
                same = next((x for x in L if x["갈래"] == e["종류"] and set(x["출처"]) & set(ids)), None)
                if same:                             # 자신·대상 두 갈래로 잡힌 같은 효과는 하나로
                    if e["누구"] not in same["누구"]:
                        same["누구"] = "자신·대상"
                    why = "같은 효과가 자신·대상으로 두 번 잡혀 합침"
                elif any(x["갈래"] == e["종류"] and set(x["출처"]) & set(ids) for M2 in res[h].values() for x in M2):
                    why = "같은 효과가 다른 기술에 이미 실림"   # 예: 고유 능력이 기술을 품음
            if not L:
                del res[h][key]
            if why and e["적힘"]:
                continue                             # 처음부터 툴팁에 있던 것(307 밖)
            ALL.append({"단추": h + "|" + key, "갈래": e["종류"], "누구": e["누구"], "지속 시간": e.get("지속 시간"),
                        "이동 속도": e.get("이동 속도"), "최대": e.get("최대", False), "출처": (ids or e["ids"])[:4], "이유": why or "표시"})
            BTN.setdefault(h + "|" + key, {"영웅": r["영웅"], "이름": name, "툴팁": tip[:300]})
            if why:
                continue
            res[h].setdefault(key, []).append({"영웅": r["영웅"], "이름": name, "단추": r["단추"], "갈래": e["종류"], "누구": e["누구"],
                      "지속 시간": e.get("지속 시간"), "이동 속도": e.get("이동 속도"), "최대": e.get("최대", False), "출처": ids[:6],
                      "툴팁": tip[:400]})
            n += 1
    res = defaultdict(dict, {h: M for h, M in res.items() if M})
    # 지난 목록과 맞대기 — 처음 본 판을 이어 적고, 사라진 것을 따로 남긴다
    prev = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    first = {}
    for h, M in (prev.get("영웅") or {}).items():
        for k, L in M.items():
            for x in L:
                first[(h, k, x["갈래"], x["출처"][0])] = x.get("처음", prev.get("판"))
    for x in ((prev.get("검증") or {}).get("빠짐") or []):   # 지난번 교차 검증에서 떨어진 것은 '새로' 가 아니다
        first.setdefault((x["영웅id"], x["자리"], x["갈래"], x["출처"]), prev.get("판"))
    now = set()
    for h, M in res.items():
        for k, L in M.items():
            for x in L:
                kk = (h, k, x["갈래"], x["출처"][0])
                now.add(kk)
                x["처음"] = first.get(kk, build)
    gone = [{"영웅id": h, "자리": k, "갈래": g, "출처": s, "사라진 판": build}
            for (h, k, g, s) in first if (h, k, g, s) not in now]
    gone += [x for x in (prev.get("사라짐") or []) if (x["영웅id"], x["자리"], x["갈래"], x["출처"]) not in now][:200]
    new = sum(1 for (h, k, g, s) in now if (h, k, g, s) not in first) if prev else 0
    total = sum(len(r["효과"]) for r in R)
    allf = out.with_name("tooltip_hidden_all.json")
    allf.write_text(json.dumps({"판": build or prev.get("판"), "효과 전체": total, "미표기": len(ALL),
        "안내": "툴팁에 안 나오는 효과 전부(거르기 전). '이유' 가 '표시' 가 아닌 것은 자동 감지 목록에서 뺀 까닭.",
        "단추": BTN, "목록": ALL}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"거르기 전 {len(ALL)} / {total} → {allf} ({allf.stat().st_size}B)")
    out.write_text(json.dumps({"판": build or prev.get("판"), "전체": n, "새로": new, "효과 전체": total, "미표기": len(ALL),
        "안내": "게임 자료(XML)의 효과 사슬을 끝까지 따라가 모든 기술·특성에서 자동으로 찾은 '툴팁에 없는 효과'. 사람이 보지 않은 것이라 잘못 잡힌 것이 섞여 있을 수 있다.",
        "영웅": res, "사라짐": gone[:200]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"자동 감지 {n}건 · 영웅 {len(res)}명 · 새로 {new} · 사라짐 {len(gone)} → {out} ({out.stat().st_size}B)")


if __name__ == "__main__":
    main()
