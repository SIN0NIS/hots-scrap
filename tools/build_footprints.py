"""Building footprints for the 2D replay's outline (site/replay/js/data_footprints.js).

The replay's walk grid (data_pathing.js) is the terrain only: towers, forts, walls and gates stand on it as units,
each blocking the cells of its footprint (CFootprint, "Place" layer). This reads the game XML (../hots_xml/<build>/mods)
and writes, for every structure unit type, the blocked cells around the unit's position, so the replay can draw the
outline of what stands now (a destroyed building stops blocking).

    py tools/build_footprints.py [build]        (default: the newest folder in ../hots_xml)

Output: FOOTPRINTS = {unit: [x0, y1, ["row", ...]]} — rows from the top (y1 - 1) down, "x" = blocked, "." = free;
cell (x0 + i, y1 - 1 - j) relative to the unit's position.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
XML = next((p / "hots_xml" for p in HERE.parents if (p / "hots_xml").is_dir()), HERE.parents[1] / "hots_xml")   # beside the repo (or a worktree folder)
OUT = HERE.parent / "site" / "replay" / "js" / "data_footprints.js"
STRUCT = re.compile(r"^(Town|KingsCore|VanndarStormpike|DrekThar)")


def main():
    builds = sorted((p for p in XML.iterdir() if p.is_dir() and (p / "mods").is_dir()), key=lambda p: p.name)
    root = (XML / sys.argv[1]) if len(sys.argv) > 1 else builds[-1]
    units, fps = {}, {}
    for f in (root / "mods").rglob("*.xml"):
        low = str(f).lower()
        if "localized" in low or "brawl" in low or "singleplayer" in low:    # brawls / tutorials redefine the units
            continue
        t = f.read_text("utf-8", errors="replace")
        if "<CUnit" in t:
            for m in re.finditer(r'<CUnit id="([^"]+)"([^>]*?)(?:/>|>(.*?)</CUnit>)', t, re.S):
                u, a, b = m.group(1), m.group(2), m.group(3) or ""
                d = units.setdefault(u, {})
                fp, par = re.search(r'<Footprint value="([^"]*)"', b), re.search(r'parent="([^"]+)"', a)
                if fp and fp.group(1):          # an empty value elsewhere must not wipe the real one
                    d["fp"] = fp.group(1)
                if par:
                    d["par"] = par.group(1)
        if "<CFootprint" in t:
            for m in re.finditer(r'<CFootprint id="([^"]+)"[^>]*?(?:/>|>(.*?)</CFootprint>)', t, re.S):
                place = re.search(r'<Layers index="Place"([^>]*)>(.*?)</Layers>', m.group(2) or "", re.S)
                if place:
                    fps[m.group(1)] = (place.group(1), re.findall(r'<Rows value="([^"]*)"', place.group(2)))

    def fp_of(u, d=0):
        x = units.get(u, {})
        return x.get("fp") or (fp_of(x["par"], d + 1) if x.get("par") and d < 10 else None)

    out = {}
    for u in sorted(units):
        if not STRUCT.match(u):
            continue
        f = fp_of(u)
        if not f or f not in fps:
            continue
        attr, rows = fps[f]
        if not rows or not any(c not in ". " for r in rows for c in r):
            continue
        w, h = max(len(r) for r in rows), len(rows)
        area = re.search(r'Area="([^"]+)"', attr)
        if area:
            x0, y0, x1, y1 = (int(float(v)) for v in area.group(1).split(","))
        else:
            x0, y1 = -(w // 2), h - h // 2
        out[u] = [x0, y1, ["".join("." if c in ". " else "x" for c in r.ljust(w)) for r in rows]]
    OUT.write_text("// 자동 생성 — tools/build_footprints.py (게임 XML " + root.name + "). 구조물 유닛이 막는 칸(발판).\n"
                   "// {유닛: [x0, y1, [위에서부터 줄, \"x\"=막힘]]} — 칸 (x0+i, y1-1-j) 는 유닛 자리 기준.\n"
                   "const FOOTPRINTS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8", newline="\n")
    print(len(out), "units ->", OUT, f"({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
