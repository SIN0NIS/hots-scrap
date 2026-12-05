# -*- coding: utf-8 -*-
"""Step T5. 번역문을 영문 노트 구조에 넣어 한국어 노트 만들기
   site/data/patchnotes/en/<date>.json + raw/translate/out → site/data/patchnotes/translated/<date>.json

영문판과 완전히 같은 구조(섹션·영웅·변경 목록)를 유지하고 글자만 한국어로 바꾼다.
번역이 없는 문장은 영문 그대로 두고 몇 건인지 기록한다(화면에서 원문 링크로 안내).

각 문서에 번역 표기를 남긴다:
  "translated": {"by": "Claude (claude-opus-5)", "at": "<날짜>", "source": "<블리자드 원문 URL>",
                 "glossary": "HeroesToolChest 공식 게임 텍스트(enus↔kokr) 대조", "segments": 총/번역됨}

raw/translate/auto.json(pretranslate.py 의 자동 초벌)이 있으면 메모리에 없는 문장을 그것으로 채우고
문서에 "auto": <채운 문장 수> 를 적는다(화면이 '자동 초벌 번역(비공식)' 으로 표시).
내용이 안 바뀐 문서는 번역 날짜(at)도 그대로 둔다.

사용: python apply_translation.py [--at 2026-09-14]
"""
import argparse
import json
import re
import sys
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = Path(__file__).resolve().parents[2]
PN = ROOT / "site" / "data" / "patchnotes"
EN = PN / "en"
OUT = PN / "translated"
TR = ROOT / "raw" / "translate"
BLOCK = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "blockquote", "figcaption", "dt", "dd"}
BY = "Claude (claude-opus-5)"


def norm(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


GLOSS = json.loads((PN / "glossary.json").read_text(encoding="utf-8")) if (PN / "glossary.json").exists() else {}
BY_HERO = GLOSS.get("byHero") or {}
NAMES = dict(GLOSS.get("heroes") or {})          # 영문 영웅명 → 공식 한글명
NAMES.update(GLOSS.get("battlegrounds") or {})   # 전장 이름도 같은 자리에 온다


def official_name(frag, hero):
    """조각이 '이름 하나'면 그 영웅의 공식 한글명으로 바꾼다. (Cheap Shot 이 영웅마다 다른 문제)"""
    if not frag:
        return None
    table = BY_HERO.get(hero) or {}
    soup = BeautifulSoup(frag, "html.parser")
    txt = norm(soup.get_text(" ", strip=True))
    if not txt or len(txt) > 60:
        return None
    key = re.sub(r"\s*[\[(][^\[\]()]{1,20}[\])]\s*$", "", txt).strip()
    ko = table.get(key) or table.get(txt)
    if not ko:  # 영웅·전장 이름 자체가 소제목인 경우 ("Chen", "Abathur:")
        bare = key.rstrip(":： ").strip()
        ko = NAMES.get(bare)
        if ko:
            key = bare
    if not ko:
        return None
    tail = txt[len(key):]
    out = frag
    for t in soup.find_all(string=True):
        if norm(t) and norm(t) in txt:
            out = frag.replace(str(t), ko + tail, 1)
            break
    return out if out != frag else ko + tail


class Table:
    """번역 메모리(원문 → 번역). 원문 문장으로 찾으므로 문장 목록이 바뀌어도 어긋나지 않는다."""
    def __init__(self):
        mem = json.loads((TR / "memory.json").read_text(encoding="utf-8")) if (TR / "memory.json").exists() else {}
        self.map = {norm(en): ko for en, ko in mem.items() if (ko or "").strip()}
        # 자동 초벌(pretranslate.py) — 메모리에 없는 문장만 채운다. 메모리에 섞지 않으므로
        # Claude 번역 차례가 오면 그 문장들은 여전히 '번역할 것'으로 잡힌다.
        auto = json.loads((TR / "auto.json").read_text(encoding="utf-8")) if (TR / "auto.json").exists() else {}
        self.auto = {norm(it["en"]): it["ko"] for it in auto.get("items", []) if (it.get("ko") or "").strip()}
        self.hit = self.miss = self.auto_hit = 0

    def get(self, en):
        k = norm(en)
        if not k:
            return None
        v = self.map.get(k)
        if v is None and k in self.auto:
            self.auto_hit += 1
            return self.auto[k]
        if v is None:
            # 눈에 보이는 영문 글자가 있을 때만 '번역 없음'으로 센다 (이미지·링크 조각 제외)
            vis = BeautifulSoup(k, "html.parser").get_text(" ", strip=True)
            if re.search(r"[A-Za-z]{3,}", vis):
                self.miss += 1
            return None
        self.hit += 1
        return v


def replace_frag(parent, nodes, html):
    """nodes(부모의 앞부분 자식들)를 번역 html 로 갈아끼운다."""
    new = BeautifulSoup(html, "html.parser")
    anchor = nodes[0]
    for c in list(new.contents):
        anchor.insert_before(c.extract() if hasattr(c, "extract") else c)
    for n in nodes:
        n.extract()


def translate_html(html, T, hero=None):
    """블록 요소(p·li·h*)와 블록 밖 최상위 조각을 번역문으로 갈아끼운다.
       hero 가 주어지면 그 영웅의 공식 기술·특성명을 우선 적용한다."""
    if not html:
        return html
    soup = BeautifulSoup(html, "html.parser")
    # 블록 밖 최상위 조각(영웅·전장 소제목 등)
    for c in list(soup.children):
        if isinstance(c, Tag) and (c.name in BLOCK or c.name in ("ul", "ol", "table", "tbody", "tr")):
            continue
        raw = c.decode_contents() if isinstance(c, Tag) and c.name in ("div", "span") else str(c)
        ko = official_name(raw, hero) or T.get(raw)
        if ko and norm(ko) != norm(raw):
            new = BeautifulSoup(ko, "html.parser")
            if isinstance(c, Tag) and c.name in ("div", "span"):
                c.clear()
                for x in list(new.contents):
                    c.append(x.extract() if hasattr(x, "extract") else x)
            else:
                for x in list(new.contents):
                    c.insert_before(x.extract() if hasattr(x, "extract") else x)
                c.extract()
    for el in soup.find_all(list(BLOCK)):
        if el.name == "li":
            parts = []
            for c in el.children:
                if isinstance(c, Tag) and c.name in ("ul", "ol"):
                    break
                parts.append(c)
            if not parts:
                continue
            ko = T.get("".join(str(x) for x in parts))
            if ko:
                replace_frag(el, parts, ko)
        else:
            if el.find(list(BLOCK)):
                continue
            ko = T.get(el.decode_contents())
            if ko:
                el.clear()
                new = BeautifulSoup(ko, "html.parser")
                for c in list(new.contents):
                    el.append(c.extract() if hasattr(c, "extract") else c)
    return str(soup)


def plain(html):
    s = BeautifulSoup(html or "", "html.parser")
    for x in s.find_all("s"):
        x.replace_with(NavigableString("~~" + x.get_text(" ", strip=True) + "~~"))
    return re.sub(r"\s+", " ", s.get_text(" ", strip=True))


def tr_lines(lines, T, hero=None):
    for l in lines:
        raw = l.get("html")
        ko = T.get(raw)                     # 줄 하나가 통째로 한 세그먼트인 경우(대부분)
        l["html"] = ko if ko else translate_html(raw, T, hero)   # 블록이 들어있으면 블록별로
        l["text"] = plain(l["html"])
    return lines


def tr_changes(changes, T, hero=None):
    for c in changes:
        if c.get("name"):
            c["nameEn"] = c["name"]
            table = BY_HERO.get(hero) if hero else None
            key = re.sub(r"\s*[\[(][^\[\]()]{1,20}[\])]\s*$", "", c["name"]).strip()
            c["name"] = (table or {}).get(key) or (table or {}).get(c["name"]) or T.get(c["name"]) or c["name"]
        tr_lines(c.get("lines") or [], T, hero)
    return changes


def _leaf_lis(html):
    soup = BeautifulSoup(html or "", "html.parser")
    return soup, [li for li in soup.find_all("li") if not li.find(["ul", "ol"])]


def ptr_partner(doc, docs):
    """라이브 노트의 짝 테스트 서버 노트 — 이 노트보다 앞선 가장 가까운 테스트 서버 노트(사이에 다른 라이브 노트가 없을 때)."""
    if doc.get("kind") != "live":
        return None
    intro = " ".join(s.get("html") or "" for s in doc.get("sections", []) if s.get("key") == "intro")
    if "orange" not in intro.lower():      # 블리자드가 주황색 표시를 쓴다고 밝힌 노트만
        return None
    best = None
    for d in docs:
        if d is doc or d.get("date", "") >= doc.get("date", ""):
            continue
        if best is None or d["date"] > best["date"]:
            best = d
    return best if best and best.get("kind") == "ptr" else None


def mark_ptr_changes(doc, ptr):
    """테스트 서버 노트에 없던 잎 문장(li)에 class="pn-new" 를 붙인다 — 공식 한글판의 주황색과 같은 표시.
       번역은 li 의 속을 갈아끼우므로 표시는 그대로 남는다. 테스트 서버 노트에 있는 갈래(밸런스·버그 수정 등)만 견준다."""
    seen = set()
    keys = set()
    for s in ptr.get("sections", []):
        keys.add(s.get("key"))
        for li in _leaf_lis(s.get("html"))[1]:
            seen.add(norm(li.get_text(" ", strip=True)))
    n = 0

    def mark(html):
        nonlocal n
        soup, lis = _leaf_lis(html)
        hit = False
        for li in lis:
            t = norm(li.get_text(" ", strip=True))
            if t and t not in seen:
                cls = li.get("class") or []
                if "pn-new" not in cls:
                    li["class"] = cls + ["pn-new"]
                    hit = True
        if hit:
            n += 1
        return str(soup) if hit else html

    for sec in doc.get("sections", []):
        if sec.get("key") == "intro" or sec.get("key") not in keys:
            continue
        sec["html"] = mark(sec.get("html"))
        for h in sec.get("heroes", []) + sec.get("items", []):
            h["html"] = mark(h.get("html"))
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--at", default="2026-09-14", help="번역 표기에 남길 날짜")
    a = ap.parse_args()
    T = Table()
    OUT.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from extract_strings import todo_files   # 번역할 노트만(공식 한글판이 있는 회차의 영어 원문은 뺀다) — 지우기 전에 센다
    todo = todo_files()
    old = {}
    for f in OUT.glob("*.json"):
        try:
            old[f.name] = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            pass
        f.unlink()
    done = 0
    ens = {f: json.loads(f.read_text(encoding="utf-8")) for f in sorted(EN.glob("*.json"))}
    for f in todo:
        doc = json.loads(f.read_text(encoding="utf-8"))
        ptr = ptr_partner(ens[f], list(ens.values()))
        if ptr:
            mark_ptr_changes(doc, ptr)
        before, before_auto = T.miss, T.auto_hit
        doc["titleEn"] = doc["title"]
        doc["title"] = T.get(doc["title"]) or doc["title"]
        for sec in doc.get("sections", []):
            sec["nameEn"] = sec["name"]
            sec["name"] = sec.get("nameKo") or T.get(sec["name"]) or sec["name"]
            sec.pop("nameKo", None)
            sec["html"] = translate_html(sec.get("html"), T)
            for h in sec.get("heroes", []):
                hid = h.get("heroId")
                h["nameEn"] = h["name"]
                h["name"] = T.get(h["name"]) or h["name"]
                h["html"] = translate_html(h.get("html"), T, hid)
                tr_changes(h.get("changes") or [], T, hid)
            for it in sec.get("items", []):
                hid = it.get("heroId")
                it["nameEn"] = it["name"]
                it["name"] = T.get(it["name"]) or it["name"]
                it["html"] = translate_html(it.get("html"), T, hid)
                tr_changes(it.get("changes") or [], T, hid)
        doc["lang"] = "ko"
        doc["translated"] = {"by": BY, "at": a.at, "source": doc.get("source"),
                             "glossary": "HeroesToolChest 공식 게임 텍스트(enus↔kokr) 대조",
                             "untranslated": T.miss - before}
        if T.auto_hit - before_auto:
            # 공식 한글판도 Claude 번역도 아직 없는 문장을 용어집·번역 메모리 규칙으로 채웠다(비공식 초벌)
            doc["translated"]["auto"] = T.auto_hit - before_auto
        prev = old.get(f.name)
        if prev and isinstance(prev.get("translated"), dict):
            # 내용이 그대로면 번역 날짜도 그대로 둔다 — 안 그러면 돌릴 때마다 37개 파일이 날짜만 바뀐다
            same = dict(doc, translated=dict(doc["translated"], at=prev["translated"].get("at")))
            if same == prev:
                doc = same
        (OUT / f.name).write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        done += 1
    print(f"번역본 {done}건 → {OUT}  (문장 치환 {T.hit}, 그중 자동 초벌 {T.auto_hit}, 번역 없음 {T.miss})")


if __name__ == "__main__":
    main()
