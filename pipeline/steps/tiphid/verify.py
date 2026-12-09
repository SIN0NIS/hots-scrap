# -*- coding: utf-8 -*-
"""자동 감지 목록 교차 검증 — scan.py 와 **다른 길**로 한 번 더 확인한다.

    python pipeline/steps/tiphid/verify.py site/data/tooltip_hidden_auto.json --build <판>

① 역추적: 효과 id 를 '누가 이것을 부르나' 색인으로 거꾸로 올라가 그 단추의 기술(또는 특성)에 닿는지.
   scan.py 는 앞에서 내려가는 BFS, 여기는 원본 XML 전체의 참조 색인으로 뒤에서 올라간다.
   마지막 한 칸은 '거는' 참조만 센다(ApplyBehavior·BehaviorArray) — RemoveBehavior·검사기는 안 셈.
② 영문 툴팁(enus)에도 그 말이 없는지.
③ 최신 빌드에 그 id 가 있고 부모 틀로 가른 종류가 같은지.
결과: 각 줄에 "검증" {역추적, 영문, 종류, 통과} 를 붙여 같은 파일에 다시 쓴다. 통과 못 한 것은 빼고 '빠짐' 에 이유와 함께 남긴다.
"""
import importlib.util, json, re, sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
_sp = importlib.util.spec_from_file_location("th_scan", HERE / "scan.py")
S = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(S)
C, load_strings = S.C, S.load_strings

EN = {
    "기절": r"\bstun", "침묵": r"silenc", "저지 불가": r"unstoppable", "무적": r"invulnerab|untargetable",
    "보호": r"protect|immune|absorb|damage taken", "회피": r"block|evade|dodge", "드러냄": r"reveal",
    "감속": r"slow|movement speed", "이동 속도 증가": r"movement speed|faster|dash|charge|leap|lunge|rush|chase|slide|skate|sprint",
    "방어력": r"armor|damage taken", "피해 감소": r"armor|damage (dealt )?(is )?reduc|reduc\w* (the )?(target'?s? )?(spell power|damage|attack)",
    "피해 증가": r"bonus damage|increas\w* damage|damage .{0,20}increas|spell power", "보호막": r"shield|absorb|barrier",
    "밀침": r"knock|push|pull|toss|throw|swap", "공격 속도 감소": r"attack speed",
}
BAD_SRC = {"Actor", "Model", "Sound", "Button", "Requirement", "Validator", "Footprint", "Accumulator", "Upgrade"}


def ref_index(cat):
    """{대상 id: {(부르는 쪽 id, 거는 참조인가)}}"""
    R = defaultdict(set)
    for (fam, eid), els in cat.entries.items():
        if fam in BAD_SRC:
            continue
        for el in els:
            for ch in el.iter():
                apply = el.tag == "CEffectApplyBehavior" or "Behavior" in ch.tag and el.tag != "CEffectRemoveBehavior"
                if el.tag.startswith("CEffectRemove") or el.tag.startswith("CEffectModify"):
                    apply = False
                for v in list(ch.attrib.values()) + [ch.text or ""]:
                    v = v.strip()
                    if v and v != eid and v in cat.by_id:
                        R[v].add((eid, apply))
    return R


def reach(R, target, goals, force=False, depth=14):
    """target 에서 위로 올라가 goals 에 닿으면 경로를 돌려준다."""
    first = sorted({s for s, ap in R.get(target, ()) if ap or force})   # 정렬 — 돌릴 때마다 같은 경로가 나오게
    seen, front, back = set(first), list(first), {s: target for s in first}
    for _ in range(depth):
        nxt = []
        for x in front:
            if x in goals:
                path = [x]
                while path[-1] != target:
                    path.append(back[path[-1]])
                return path
            for s, _ap in sorted(R.get(x, ())):
                if s not in seen:
                    seen.add(s); back[s] = x; nxt.append(s)
        front = nxt
    return None


def main():
    f = Path(sys.argv[1])
    build = sys.argv[sys.argv.index("--build") + 1] if "--build" in sys.argv else S.builds()[-1]
    root = S.XML / build
    D = json.loads(f.read_text(encoding="utf-8"))
    rows = {(r["영웅id"], ("tal-" + r["특성id"]) if r["특성id"] else ("sk-" + (r["기술id"] or r["단추"]))): r
            for r in json.loads((S.WORK / "all.json").read_text(encoding="utf-8"))}
    en = S.strings(build, "enus")
    mods = {}
    for d in sorted((root / "mods" / "heromods").iterdir()):
        if d.is_dir():
            for x in d.rglob("*.xml"):
                for m in re.finditer(r'<CHero\s+id="([^"]+)"', x.read_text(encoding="utf-8", errors="replace")):
                    mods.setdefault(m.group(1), d.name.split(".")[0])
    by_mod = defaultdict(list)
    for h in D["영웅"]:
        by_mod[mods.get(h)].append(h)
    dropped, keep_n = [], 0
    for mod, hs in sorted(by_mod.items(), key=lambda x: str(x[0])):
        cat = C.Catalog(root, hero_mod=mod).load()
        R = ref_index(cat)
        for h in hs:
            for key, L in list(D["영웅"][h].items()):
                r = rows.get((h, key))
                goals = set()
                if r:
                    if r["특성id"]:
                        goals.add(r["특성id"])
                        for te in cat.entries.get(("Talent", r["특성id"]), []):
                            goals |= {b.get("value") for b in te.iter() if b.get("value") in cat.by_id}
                            goals |= {b.text.strip() for b in te.iter() if (b.text or "").strip() in cat.by_id}
                    elif r["기술id"]:
                        goals.add(r["기술id"])
                tip_en = S.TAG.sub("", en.get("Button/Tooltip/" + (r["단추"] if r else ""), ""))
                good = []
                for x in L:
                    why = []
                    eid = x["출처"][0]
                    fam = "Effect" if x["갈래"] == "밀침" and ("Effect", eid) in cat.entries else "Behavior"
                    if (fam, eid) not in cat.entries:
                        why.append("최신 빌드에 없음")
                    elif fam == "Behavior" and S.kind_of(cat, eid) != x["갈래"]:
                        why.append(f"종류 다름({S.kind_of(cat, eid)})")
                    path = None
                    for e2 in x["출처"]:
                        path = reach(R, e2, goals, force=(fam == "Effect"))
                        if path:
                            break
                    if not path:
                        why.append("역추적 실패")
                    if tip_en and re.search(EN.get(x["갈래"], "$^"), tip_en, re.I):
                        why.append("영문 툴팁엔 있음")
                    if not tip_en:
                        why.append("영문 툴팁 없음")
                    x["검증"] = {"경로": list(reversed(path))[:8] if path else None, "영문": tip_en[:300]}
                    if why:
                        dropped.append({"영웅id": h, "자리": key, "이름": x["이름"], "갈래": x["갈래"], "출처": eid, "이유": why})
                    else:
                        good.append(x)
                if good:
                    D["영웅"][h][key] = good
                else:
                    del D["영웅"][h][key]
                keep_n += len(good)
            if not D["영웅"][h]:
                del D["영웅"][h]
        print(f"{mod}: {len(hs)}명", file=sys.stderr, flush=True)
        del cat, R
    D["전체"] = keep_n
    D["검증"] = {"방법": "앞으로 내려가는 사슬 조사 + 뒤로 올라가는 참조 역추적 + 한·영 툴팁 두 언어 확인", "빠짐": dropped}
    f.write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    allf = f.with_name("tooltip_hidden_all.json")        # 거르기 전 목록에도 탈락 이유를 적는다
    if allf.exists():
        A = json.loads(allf.read_text(encoding="utf-8"))
        bad = {(d["영웅id"] + "|" + d["자리"], d["갈래"], d["출처"]): d["이유"] for d in dropped}
        for x in A["목록"]:
            w = bad.get((x["단추"], x["갈래"], x["출처"][0])) if x["이유"] == "표시" else None
            if w:
                x["이유"] = "교차 검증 탈락 — " + ", ".join(w)
        allf.write_text(json.dumps(A, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"통과 {keep_n} · 빠짐 {len(dropped)}")
    for d in dropped:
        print(" -", d["영웅id"], d["이름"], d["갈래"], d["출처"], d["이유"])


if __name__ == "__main__":
    main()
