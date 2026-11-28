# 영어판 데이터 변경점(2026-11-28) — vendor/heroes-data2 에 자료가 있는 빌드만, diff_heroes_data 와 같은 비교기를 enus 게임 글로 돌린다
#   python pipeline/steps/diff_heroes_data_en.py  → site/data/patchnotes/diff_en/ (build_patch_index 가 diffEn 으로 잇는다)
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline" / "steps"))
import diff_heroes_data as D
import build_talent_data as B
HD = ROOT / "vendor/heroes-data2/heroesdata"
OUT = ROOT / "site/data/patchnotes/diff_en"; OUT.mkdir(exist_ok=True)
builds = json.loads((ROOT / "site/data/patchnotes/builds.json").read_text(encoding="utf-8"))
by = {(b["build"], b["isPtr"]): b for b in builds}
cache = {}
def norm(b):
    ver = b["version"] + ("_ptr" if b["isPtr"] else "")
    if ver not in cache:
        hero, en = B.resolve(ver, "enus")
        cache[ver] = D.normalize(hero, en)
    return cache[ver]
done = 0
for f in sorted((ROOT / "site/data/patchnotes/diff").glob("*.json")):
    a, bb = f.stem.split("-")
    ptr = bb.endswith("_ptr"); fa = by.get((int(a), False)); fb = by.get((int(bb.replace("_ptr", "")), ptr))
    if not fa or not fb: continue
    va = fa["version"]; vb = fb["version"] + ("_ptr" if ptr else "")
    if not (HD / va).exists() or not (HD / vb).exists(): continue
    ko = json.loads(f.read_text(encoding="utf-8"))
    heroes = D.diff_builds(norm(fa), norm(fb), D.gen_of(fa) == D.gen_of(fb), D.Fills())
    doc = dict(ko); doc["heroes"] = heroes; doc["summary"] = D.summarize(heroes); doc["lang"] = "en"
    (OUT / f.name).write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    done += 1; print(f.name, len(heroes), flush=True)
print("끝", done)
