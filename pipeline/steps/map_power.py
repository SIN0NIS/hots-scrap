# -*- coding: utf-8 -*-
"""전장 목표 강화 — 전장 목표(골렘·용기사·저그…)가 시간과 조건에 따라 무엇이 얼마나 세지는지(site/data/map_power.json).

사용자 요청(2026-12-12): "시간이 흐르면 오브젝트가 강해진다는데 그게 체력만인지 공격력만인지, 해골 수 0~55개에 따라
뭐가 어떻게 강해지는지 없네. 오브젝트별로 싹 다 조사해서 넣어줘." 위키 전장 문서(#m.<전장>)의 '맵 고유 유닛' 절이
읽는다(site/shared/mappower.js). 강해지는 유닛이 없는 전장 넷은 '전장 목표 강화' 절이 따로 선다.

    python pipeline/steps/map_power.py            만들기(가장 새 hots_xml/<판> 을 읽는다, 몇 초)
    python pipeline/steps/map_power.py --check    고치지 않고 지금 파일과 같은지만

수치(기본값·성장표·탈것 업그레이드·2배 대상)는 **게임 XML 에서 그때그때 읽는다**. 손으로 적은 것은 아래 MAPS 의
'어느 유닛의 어느 효과를 보여 줄지'와 스크립트(.galaxy)에서 읽은 규칙(언제 값이 정해지나, 해골 배율 식 …)뿐이다.
유닛·효과 이름이 바뀌면 멈추고 무엇이 없는지 말한다(조용히 빈 값을 만들지 않는다).

성장표 읽는 법 — 여기서 자주 틀린다
  * 시계: 문이 열린 때(0:00)부터 60초마다 1씩, 60에서 멈춘다(libGame scalingTicks, dataScalingMaxScalingTicks 60).
    목표가 생길 때 그 수만큼 경험치를 한 번에 준다(libGame_gf_UpdateScalingForUnit → UnitXPAddXP).
  * 칸마다 MinVeterancyXP 만큼 **더** 있어야 받는다. 없으면 0 이라 앞 칸과 함께 바로 받는다. 그래서
    첫 칸에 MinVeterancyXP 가 없으면(대부분) m분의 값 = 칸 0..m 의 합(첫 칸은 빈 칸, 1분부터 오른다),
    첫 칸이 MinVeterancyXP="1" 이면 칸 0..m-1 의 합(하늘 사원: 화면 피해 = 450 + (급-1)×20).
  * 값은 유닛이 생기는 순간(탈것은 타는 순간)의 시각으로 정해지고 그 뒤로는 안 오른다.
  * 성장표만 있고 적용하는 코드가 없는 것(지금 판 공포의 정원의 과성장 식물)은 안 오르는 것으로 적는다.
"""
import json, os, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site" / "data" / "map_power.json"
MIN = 60                                    # 0~60분


def xml_root():
    c = [Path(os.environ["HOTS_XML"])] if os.environ.get("HOTS_XML") else []
    c += [ROOT.parent / "hots_xml", ROOT.parent.parent / "hots_xml"]      # 거울 옆 · 작업 사본(hots_scrap_wt/<이름>) 옆
    for p in c:
        v = [d for d in p.glob("2.*") if (d / "mods" / "heroesdata.stormmod").is_dir()]
        if v:
            return max(v, key=lambda d: int(d.name.split(".")[-1]))
    sys.exit("게임 원본 XML(hots_xml/<판>/mods)을 못 찾았습니다.")


def by_minute(cells):
    """[(필요한 경험치, {칸: 몫})] → {칸: [0~60분 누적]} — 1분에 경험치 1, 칸마다 앞 칸 다음에 그만큼 더 있어야 받는다."""
    out = {k: [0] * (MIN + 1) for _, c in cells for k in c}
    need = 0
    for xp, c in cells:
        need += xp
        for k, v in c.items():
            for m in range(need, MIN + 1):
                out[k][m] += v
    return out


# ───────────── 원본 읽기 ─────────────
class Data:
    def __init__(self, root):
        self.ver, self.const, self.el, self.src = root.name, {}, {}, {}
        for d in ("core.stormmod", "heroesdata.stormmod", "heroesmapmods"):
            for f in sorted((root / "mods" / d).rglob("*.xml")):
                s = f.as_posix().lower()
                if "/gamedata" not in s or "classic" in s:
                    continue
                try:
                    t = ET.parse(f).getroot()
                except ET.ParseError:
                    continue
                for e in t:
                    i = e.get("id")
                    if e.tag == "const":
                        self.const[i] = e.get("value")
                    elif i:
                        self.el.setdefault((e.tag, i), []).append(e)
                        self.src[id(e)] = s

    def num(self, v):
        v = v.strip()
        if v.startswith("$"):
            return self.num(self.const[v])
        m = re.fullmatch(r"\*\((\S+) (\S+)\)", v)
        return self.num(m[1]) * self.num(m[2]) if m else float(v)

    def get(self, tag, i):
        e = self.el.get((tag, i))
        if not e:
            sys.exit(f"원본에 {tag} {i} 가 없습니다 — 이름이 바뀌었는지 보고 MAPS 를 고치세요.")
        return e

    def field(self, tag, i, name, index=None, attr="value"):
        """그 항목의 칸 값 — 없으면 부모로 올라간다. 같은 이름이 여러 파일에 있으면 뒤엣것이 이긴다."""
        seen = set()
        while i and i not in seen:
            seen.add(i)
            es = self.el.get((tag, i)) or []
            for e in reversed(es):
                for c in reversed(list(e)):
                    if c.tag == name and (index is None or c.get("index") == index):
                        return c.get(attr)
            i = next((e.get("parent") for e in reversed(es) if e.get("parent")), None)
        return None

    def unit(self, i, f="LifeMax"):
        self.get("CUnit", i)
        v = self.field("CUnit", i, f)
        if v is None:
            sys.exit(f"유닛 {i} 에 {f} 가 없습니다.")
        return self.num(v)

    def period(self, weapon):
        self.get("CWeaponLegacy", weapon)
        return self.num(self.field("CWeaponLegacy", weapon, "Period"))

    def effect(self, i):
        """→ (기본 피해, 'Basic'|'Ability', {대상: 배율})"""
        self.get("CEffectDamage", i)
        amt = self.num(self.field("CEffectDamage", i, "Amount") or "0")
        kind = self.field("CEffectDamage", i, "Kind") or "Basic"
        mult = {}
        for a in ("Structure", "Minion", "Merc", "Heroic"):
            v = self.field("CEffectDamage", i, "AttributeFactor", a)
            if v and self.num(v):
                mult[a] = round(1 + self.num(v), 4)
        return amt, kind, mult

    def cells(self, e):
        """성장표 한 정의 → [(필요한 경험치, {칸: 몫})]"""
        out = []
        for c in e:
            if c.tag != "VeterancyLevelArray":
                continue
            add = {}
            for m in c.iter("Modification"):
                for x in m:
                    if x.get("value") is None:
                        continue
                    k = x.tag + ("/" + x.get("index") if x.get("index") else "")
                    try:
                        add[k] = add.get(k, 0) + self.num(x.get("value"))
                    except ValueError:
                        pass
            out.append((int(c.get("MinVeterancyXP") or 0), add))
        return out

    def growth(self, i):
        """성장표 → {칸: [0~60분 누적]}. 칸은 'DamageDealtScaled/Basic' 처럼."""
        return by_minute(self.cells(self.get("CBehaviorVeterancy", i)[-1]))

    def upgrade(self, i, effect, field="Amount"):
        for e in self.get("CUpgrade", i):
            top = next((int(c.get("value")) for c in e if c.tag == "MaxLevel"), MIN)
            for c in e:
                r = (c.get("Reference") or "").split(",")
                if c.tag == "EffectArray" and len(r) == 3 and r[1] == effect and r[2] == field:
                    v = self.num(c.get("Value"))
                    return [v * min(m, top) for m in range(MIN + 1)]
        sys.exit(f"업그레이드 {i} 에 {effect}.{field} 이 없습니다.")


WHO = {"Structure": "구조물", "Minion": "돌격병", "Merc": "용병", "Heroic": "영웅"}


def times(x):
    return "절반" if x == 0.5 else f"{x:g}배"


def who(mult):
    by = {}
    for a, x in mult.items():
        by.setdefault(x, []).append(WHO[a])
    return " · ".join(f"{'·'.join(n)}에는 {times(x)}" for x, n in sorted(by.items(), reverse=True))


def rnd(v):
    v = round(v, 2)
    return int(v) if v == int(v) else v


class Unit:
    """한 목표 — 줄마다 0~60분 값을 만든다."""

    def __init__(self, D, name, scale=None, when="", upgrade=None):
        self.D, self.g = D, (D.growth(scale) if scale else {})
        self.up = upgrade
        self.o = {"이름": name, "언제": when, "줄": []}

    def add(self, name, note, vals, unit="", total=False):
        vals = [rnd(v) for v in vals]
        while len(vals) > 1 and vals[-1] == vals[-2]:      # 멈춘 뒤의 꼬리는 줄인다(화면은 마지막 값을 이어 쓴다)
            vals.pop()
        r = {"이름": name, "값": vals}
        if note:
            r["말"] = note
        if unit:
            r["단위"] = unit
        if total:
            r["합"] = True                                  # 다른 줄을 더한 값 — '무엇이 오르나' 표식에는 안 쓴다
        self.o["줄"].append(r)
        return self

    def grow(self, base, flat, frac):
        a, b = self.g.get(flat) or [0] * (MIN + 1), self.g.get(frac) or [0] * (MIN + 1)
        return [(base + a[m]) * (1 + b[m]) for m in range(MIN + 1)]

    def life(self, unit, name="생명력", note=""):
        return self.add(name, note, self.grow(self.D.unit(unit), "VitalMaxArray/Life", "VitalMaxFractionArray/Life"))

    def hit(self, name, effect, every="", note="", area=1.0, up=None):
        amt, kind, mult = self.D.effect(effect)
        v = self.grow(amt, f"DamageDealtScaled/{kind}", f"DamageDealtFraction/{kind}")
        if up:
            u = self.D.upgrade(up, effect)
            v = [a + b for a, b in zip(v, u)]
        if area != 1.0:
            v, mult = [x * area for x in v], {}
        return self.add(name, " · ".join(x for x in (every, who(mult), note) if x), v)

    def same(self, *xs):
        self.o["그대로"] = list(xs)
        return self

    def body(self, unit, weapon="", period=True):
        """강해지지 않는 몸 수치(이동 속도·사거리·공격 주기) — '늘 그대로인 것' 맨 앞 한 줄"""
        t = [f"이동 속도 {rnd(self.D.unit(unit, 'Speed')):g}"]
        if weapon:
            self.D.get("CWeaponLegacy", weapon)
            t.append(f"일반 공격 사거리 {self.D.num(self.D.field('CWeaponLegacy', weapon, 'Range') or '5'):g}")   # 안 적혀 있으면 5(게임 기본값)
            if period:
                t.append(f"공격 주기 {rnd(self.D.period(weapon)):g}초")
        self.o["몸"] = " · ".join(t)
        return self

    def done(self):
        for r in self.o["줄"]:
            r["오름"] = r["값"][-1] != r["값"][0]
        if self.o.get("몸"):
            self.o["그대로"] = [self.o.pop("몸")] + self.o.get("그대로", [])
        return self.o


# ───────────── 전장마다 무엇을 보여 줄지 ─────────────
def sec(x):
    return f"{x:g}초마다"


def table(title, head, rows, note=""):
    t = {"제목": title, "머리": head, "줄": rows}
    if note:
        t["말"] = note
    return t


def haunted_mines(D):
    """libMHtM: ApplySummonedBossScaling · MineScalingSnapshot · TotalSkulls_C 55"""
    for e in D.get("CBehaviorBuff", "UnderworldBossSkullStacks"):
        m = {(c.tag, c.get("index")): float(c.get("value")) for x in e.iter("Modification") for c in x}
    step = m[("DamageDealtFraction", "Basic")]
    assert step == m[("DamageDealtFraction", "Ability")] == m[("VitalMaxAdditiveMultiplierArray", "Life")], "해골 배율이 칸마다 달라졌습니다"
    # 겹 = ⌊1.2913·s − 0.0054·s²⌋ — 게임의 고정소수점(1/4096)대로
    mult = [round(1 + step * ((5289 * s - 22 * s * s) // 4096), 4) for s in range(56)]
    P = D.period
    g = Unit(D, "무덤 골렘(두 팀 하나씩)", "UnderworldSummonedBossScaling",
             "골렘이 깨어나는 순간의 시각으로 정해지고, 나온 뒤에는 더 오르지 않습니다.")
    g.life("UnderworldSummonedBoss")
    g.hit("일반 공격", "UnderworldSummonedBossWeaponDamage", sec(P("UnderworldSummonedBoss")), "구조물만 때림")
    g.hit("지면 박살(2초 기절)", "UnderworldSummonedBossStunDamage", sec(10))
    g.hit("구속의 뿌리 — 첫 피해", "UnderworldSummonedBossRootsImpactDamage", sec(15))
    g.hit("구속의 뿌리 — 1초마다", "UnderworldSummonedBossRootsPeriodicDamage", "3초 동안")
    g.body("UnderworldSummonedBoss", "UnderworldSummonedBoss").same("기절 시간 2초", "뿌리로 묶는 시간 3초", "기술 재사용 대기시간")
    a = g.done()
    a["조건"] = {"이름": "우리 팀이 모은 해골", "짧게": "해골", "머리": "해골 수", "단위": "개", "처음": 55, "점": list(range(56)), "배": mult, "줄": [0, 1, 2, 3, 4], "간격": 5,
               "제목": "해골 수에 따른 골렘 (0~55개)", "배이름": "배율", "함께": "해골 수와 경기 시각을 함께 보기"}
    b = Unit(D, "지하 광산의 무덤 골렘", "UnderworldBossScaling", "광산이 열려 나올 때의 시각으로 정해집니다.")
    b.life("UnderworldBoss").hit("일반 공격", "UnderworldBossWeaponDamage", sec(P("UnderworldBoss")))
    b.hit("지면 박살(2초 기절)", "UnderworldBossStunDamage").hit("구속의 뿌리 — 첫 피해", "UnderworldBossRootsImpactDamage").hit("구속의 뿌리 — 1초마다", "UnderworldBossRootsPeriodicDamage")
    b.body("UnderworldBoss", "UnderworldBoss").same("떨어뜨리는 해골 수 — 생명력 75%·50%·25%에서 8개씩, 잡으면 14개(모두 38개)")
    n, q = D.effect("UnderworldMinionWeaponDamage"), D.effect("UnderworldRangedMinionWeaponDamage")
    assert n[:2] == q[:2] and D.unit("UnderworldMinion") == D.unit("UnderworldRangedMinion"), "근접·원거리 광부가 달라졌습니다 — 카드를 나누세요"
    far = q[2]["Structure"]
    c = Unit(D, "되살아난 광부", "UnderworldMinionScaling", "광산이 열려 나올 때의 시각으로 정해집니다.")
    c.life("UnderworldMinion").hit("일반 공격", "UnderworldMinionWeaponDamage", sec(P("UnderworldMinion")))
    c.body("UnderworldMinion", "UnderworldMinion").same(f"원거리 광부도 같은 값 · 사거리 5 · 구조물에는 {far:g}배", "떨어뜨리는 해골 수 — 하나에 2개")
    return {
        "요약": ["골렘은 두 가지로 강해집니다.",
               "① 시간 — 생명력·일반 공격·기술 피해가 모두 오르고 25분에서 멈춥니다.",
               f"② 우리 팀이 모은 해골 수 — 시간으로 오른 값에 배율을 곱합니다. 생명력과 모든 피해가 똑같이 커지고, 55개면 ×{mult[55]:g} 입니다."],
        "목표": [a, b.done(), c.done()],
        "덧": ["한 팀이 해골 55개를 모으면 30초 뒤 두 팀 골렘이 함께 깨어납니다. 해골은 팀마다 55개까지만 셉니다.",
              f"해골이 늘수록 하나의 값어치는 조금씩 줄어듭니다(0→10개 +{(mult[10] - 1) * 100:.0f}%p, 45→55개 +{(mult[55] - mult[45]) * 100:.0f}%p).",
              "광산이 4분 넘게 열려 있고 두 팀 해골이 합쳐 60개를 넘으면, 골렘이 깨어나기 전이라도 그때의 시각으로 먼저 굳습니다."],
        }


def dragon_shire(D):
    u = Unit(D, "용기사", "DragonKnightScaling", "용기사에 타는 순간의 시각으로 정해집니다.")
    up = "VehicleDragonUpgrade"
    u.life("VehicleDragon").hit("일반 공격", "VehicleDragonKnightAttackDamage", sec(D.period("GardensDragonKnightWeapon")))
    u.hit("맹렬한 돌진(용기사)", "VehicleDragonKnightBullRushDamage", sec(10), up=up)
    u.hit("화염 숨결 — 첫 피해", "DragonFireBreathDamage", sec(6), up=up)
    u.hit("화염 숨결 — 불길", "VehicleDragonDragonFireBreathNapalmDamage", "0.25초마다 16번", up=up)
    u.add("지속 시간", "30초마다 +1초 · 멈추지 않음", [55 + 2 * m for m in range(MIN + 1)], "초")
    u.body("VehicleDragon", "GardensDragonKnightWeapon").same("기술 재사용 대기시간", "받는 군중 제어 50% 감소")
    return {"요약": ["생명력·일반 공격·기술 피해·지속 시간이 모두 시간에 따라 오릅니다. 60분까지 멈추지 않습니다.",
                   "신단을 얼마나 오래 쥐고 있었는지는 용기사의 세기와 상관없습니다."], "목표": [u.done()]}


def garden_of_terror(D):
    u = Unit(D, "정원 공포(공격로마다 하나)", "GardenTerrorScaling", "솟아나는 순간의 시각으로 정해집니다.")
    u.life("GardenTerror", note="구조물에게 받는 피해 절반")
    u.hit("일반 공격", "GardenTerrorWeaponAttackDamage", sec(D.period("GardenTerrorWeapon")), "구조물을 먼저 노림 · 돌격병은 한 대에 죽음")
    u.hit("일반 공격 — 둘레 피해", "GardenTerrorWeaponSplashDamage", "둘레 1.75", area=0.5)
    u.body("GardenTerror", "GardenTerrorWeapon").same("공격할 때마다 스스로 잃는 생명력 180", "거대 기절 2초", f"과성장 식물의 생명력 {D.unit('OvergrowthPlant'):,.0f} · 피해(구조물 110 · 돌격병 80)")
    top = [r["값"][-1] / r["값"][0] for r in u.o["줄"]]
    return {"요약": [f"생명력과 일반 공격이 처음 값의 몇 %씩 오르고 35분에서 멈춥니다(생명력 최대 ×{top[0]:.2f}, 일반 공격 최대 ×{top[1]:.2f}).",
                   "씨앗은 3개만 채우면 되고, 더 모은다고 강해지지 않습니다."], "목표": [u.done()]}


def tomb(D):
    u = Unit(D, "거미 시종(공격로마다 하나)", "SpectralMinionScaling", "소환되는 순간의 시각으로 정해집니다.")
    u.life("SoulEater", note="1초마다 스스로 100씩 잃음 · 포탑에게 받는 피해 절반")
    u.hit("일반 공격", "SoulEaterRangedWeaponDamage", sec(D.period("SoulEaterRangedWeapon")))
    u.hit("죽음의 물결", "SoulEaterDeathWaveDamage", sec(7)).body("SoulEater", "SoulEaterRangedWeapon").same("스스로 잃는 생명력(1초마다 100)", "기술 재사용 대기시간")
    m = Unit(D, "거미", "SoulEaterMinionScaling", "거미 시종이 20초마다 부르는 거미입니다. 나오는 순간의 시각으로 정해집니다.")
    m.life("SoulEaterMinion").hit("일반 공격", "SoulEaterMinionWeaponDamage", sec(D.period("SoulEaterMinionWeapon"))).body("SoulEaterMinion", "SoulEaterMinionWeapon")
    need = [min(80, 50 + 5 * i) for i in range(8)]
    return {"요약": ["생명력·일반 공격·기술 피해가 모두 오르고 59분까지 이어집니다.",
                   "보석을 요구량보다 많이 바쳐도 강해지지 않습니다 — 남는 보석은 다음 차례로 넘어갑니다."],
            "목표": [u.done(), m.done()],
            "표": [table("바칠 보석 — 팀마다 따로 셈", ["그 팀의 차례", "필요한 보석", "앞 차례보다"],
                       [[f"{i + 1}번째" + ("부터" if i == 6 else ""), f"{n}개", "—" if i == 0 else f"+{n - need[i - 1]}"] for i, n in enumerate(need[:7])],
                       "차례마다 5개씩 늘고 80개에서 멈춥니다.")]}


def infernal(D):
    u = Unit(D, "응징자(이긴 팀에 하나)", "MercLanerPunisherScaling", "신단을 먼저 채워 응징자가 나오는 순간의 시각으로 정해집니다.")
    u.life("MercPunisherLaner").hit("일반 공격", "MercPunisherLanerWeaponDamage", sec(1), "둘레 돌격병은 바로 죽음")
    u.hit("시선 고정으로 영웅을 쫓을 때의 공격", "MercPunisherLanerFixateWeaponDamage", sec(0.5))
    f, a, m = (D.effect(x)[0] for x in ("DiabloFrozenDamage", "DiabloArcaneDamage", "DiabloMortarDamage"))
    u.body("MercPunisherLaner", "MercPunisherLanerWeapon").same(f"냉기 응징자의 구슬 {f:g}", f"비전 응징자의 광선 {a:g}(구조물에는 절반)", f"포격 응징자의 포탄 {m:g}", "도약해 내려앉을 때의 기절")
    g = Unit(D, "신단의 수호자", "CursedShrineMinionScaling", "나오는 순간의 시각으로 정해집니다.")
    g.life("CursedShrineMinion").hit("일반 공격", "CursedShrineMinionWeaponDamage", sec(1)).body("CursedShrineMinion", "CursedShrineMinionWeapon")
    return {"요약": ["생명력과 일반 공격만 오르고 30분에서 멈춥니다. 냉기·비전·포격 기술 피해는 처음부터 끝까지 그대로입니다.",
                   "수호자를 얼마나 크게 앞섰는지는 응징자의 세기와 상관없습니다."], "목표": [u.done(), g.done()]}


def eternity(D):
    u = Unit(D, "진격하는 불멸자", "DuelBossLanerScaling", "공격로로 나오는 순간의 시각으로 정해집니다.")
    u.add("보호막(최대)", "공격할 때마다 최대치의 2%씩 스스로 잃음 · 생명력은 50뿐", u.grow(D.unit("BossDuelLaner"), "VitalMaxArray/Life", "-"))
    u.hit("일반 공격", "LanerAngelWeaponMainTargetDamage", sec(D.period("BossDuelLanerMeleeWeaponHeaven")))
    u.hit("가르기(밀쳐냄)", "AngelicCleaveLanerDamage", sec(16)).hit("폭발(기절)", "AngelicExplosionsLanerDamage", sec(16)).body("BossDuelLaner")
    a = u.done()
    pts = list(range(10, 101, 5))
    a["조건"] = {"이름": "이긴 불멸자의 남은 생명력", "짧게": "남은 생명력", "머리": "남은 생명력", "단위": "%", "처음": 100, "점": pts, "배": [round(p / 100, 4) for p in pts], "줄": [0], "간격": 2,
               "제목": "남은 생명력에 따른 보호막", "배이름": "보호막 비율", "함께": "남은 생명력과 경기 시각을 함께 보기"}
    j = Unit(D, "결투 중인 불멸자", "DuelBossJungleScaling", "전장 가운데로 내려오는 순간의 시각으로 정해집니다.")
    j.life("BossDuelBoss").hit("가르기(밀쳐냄)", "AngelicCleaveJungleDamage").hit("폭발(기절)", "AngelicExplosionsJungleDamage")
    return {"요약": ["진격하는 불멸자는 보호막·일반 공격·기술 피해가 모두 시간에 따라 오르고 60분까지 이어집니다.",
                   "보호막은 결투에서 이긴 우리 불멸자의 남은 생명력 %만큼만 채워집니다. 공격력은 남은 생명력과 상관없습니다.",
                   "공격할 때마다 보호막을 2%씩 잃으므로, 보호막이 많을수록 더 오래 때립니다(100%면 50번 · 60%면 30번)."], "목표": [a, j.done()]}


def alterac(D):
    u = Unit(D, "기병대(공격로마다 하나)", "SuperCavalryScaling", "소환되는 순간의 시각으로 정해집니다.")
    u.life("AllianceCavalry", note="구조물·돌격병에게 받는 피해 40% 감소").hit("일반 공격", "AlteracSuperCavalryWeaponDamage", sec(1))
    u.body("AllianceCavalry", "AllianceSuperCavalryWeapon").same("둘레 우리 영웅의 피해 +10% · 이동 속도 +30%")
    g = Unit(D, "수용소 경비병", "AVCapturePointDefenderScaling", "나오는 순간의 시각으로 정해집니다.")
    g.life("AVCapturePointDefender").hit("일반 공격", "AVCapturePointDefenderWeaponDamage", sec(D.period("AVCapturePointDefenderWeapon"))).body("AVCapturePointDefender", "AVCapturePointDefenderWeapon")
    rows = [[f"{i + 1}번째" + ("부터" if i == 3 else ""), f"{i + 1}명", f"{25 + 10 * i}초"] for i in range(4)]
    return {"요약": ["기병대는 생명력과 일반 공격이 오르고 60분까지 이어집니다.",
                   "둘레 영웅에게 주는 강화(피해·이동 속도)는 시간과 상관없이 그대로입니다."], "목표": [u.done(), g.done()],
            "표": [table("수용소가 열릴 때마다", ["차례", "경비병", "쥐고 있어야 하는 시간"], rows, "경비병은 4명, 시간은 55초에서 멈춥니다.")]}


def volskaya(D):
    u = Unit(D, "트리글라브 수호자", "VolskayaVehicleScaling", "조종석에 타는 순간의 시각으로 정해집니다.")
    p, g = "VolskayaVehicleUpgrade", "VolskayaVehicleGunnerUpgrade"
    u.life("VolskayaVehicle").hit("일반 공격(조종수)", "VolskayaVehicleWeaponDamage", sec(D.period("VolskayaVehiclePilot")))
    u.hit("돌진(조종수)", "VolskayaVehicleChargeDamage", sec(8), up=p).hit("로켓 주먹(조종수)", "VolskayaVehicleRocketFistDamage", sec(14), up=p)
    sh = D.num(next(c.get("ModifyLimit") for e in D.get("CBehaviorBuff", "VolskayaVehicleTShield")
                    for c in e.iter("DamageResponse") if c.get("ModifyLimit")))
    u.add("보호막 방출기(조종수)", "3초 동안", [sh + x for x in D.upgrade(p, "VolskayaVehicleTShield", "DamageResponse.ModifyLimit")])
    u.hit("입자포(사수)", "VolskayaVehicleParticleCannonDamage", sec(4), up=g)
    u.hit("파열 레이저(사수) — 첫 피해", "VolskayaVehicleSkyLaserInitialDamage", sec(10), up=g).hit("파열 레이저(사수) — 폭발", "VolskayaVehicleSkyLaserSecondaryDamage", up=g)
    u.hit("개틀링 포(사수)", "VolskayaVehicleTacticalStrikesDamage", sec(0.5), up=g)
    u.add("지속 시간", "1분마다 +3초 · 멈추지 않음", [50 + 3 * m for m in range(MIN + 1)], "초").body("VolskayaVehicle", "VolskayaVehiclePilot")
    return {"요약": ["생명력·일반 공격·조종수와 사수의 모든 기술·보호막·지속 시간이 시간에 따라 오릅니다. 60분까지 멈추지 않습니다.",
                   "점령 점수를 얼마나 앞섰는지는 수호자의 세기와 상관없습니다."], "목표": [u.done()]}


def braxis(D):
    when = "수용실이 열리는 순간의 시각으로 정해집니다."
    L = []
    for n, unit, eff, sc, ev in (("저글링", "ZergZergling", "ZergZerglingWeaponDamage", "ZergZerglingScaling", ""), ("맹독충", "ZergBaneling", "ZergBanelingDamage", "ZergBanelingScaling", "터질 때"),
                                 ("히드라리스크", "ZergHydralisk", "ZergHydraliskRangedDamage", "ZergHydraliskScaling", ""), ("수호군주", "ZergGuardian", "ZergGuardianWeaponDamage", "ZergGuardianScaling", ""),
                                 ("울트라리스크", "ZergUltralisk", "ZergUltraliskWeaponDamage", "ZergUltraliskScaling", "")):
        ws = [c.get("Link") for e in D.get("CUnit", unit) for c in e if c.tag == "WeaponArray" and c.get("Link")]
        w = next((x for x in ws if x.endswith("Ranged")), ws[0])       # 히드라리스크는 근접 무기가 앞에 있다
        hold = not ev
        L.append(Unit(D, n, sc, when).life(unit).hit("폭발 피해" if n == "맹독충" else "일반 공격", eff, ev or sec(round(D.period(w), 2))).body(unit, w if hold else "").done())
    step = {"맹독충": 10, "히드라리스크": 24, "수호군주": 30, "울트라리스크": 45}
    pts = sorted({0, 100} | {k * s for s in step.values() for k in range(1, 100 // s + 1)})
    rows = [[f"{p}%", "6"] + [str(p // s + (1 if n == "울트라리스크" else 0)) for n, s in step.items()] for p in pts]
    return {"요약": ["저그 하나하나의 생명력과 공격은 시간에 따라 오르고 30분에서 멈춥니다.",
                   "수용실을 채운 %는 저그의 세기가 아니라 나오는 저그의 수를 정합니다. 진 팀도 자기가 채운 %만큼 나옵니다."],
            "목표": L, "표": [table("채운 %에 따라 나오는 저그의 수", ["채운 정도", "저글링"] + list(step), rows,
                              "저글링 6마리와 울트라리스크 1마리는 0%여도 나옵니다. 맹독충은 10%, 히드라리스크는 24%, 수호군주는 30%, 울트라리스크는 45%마다 하나씩 늡니다.")]}


def sky_temple(D):
    u = Unit(D, "사원 포격", "LuxoriaTempleScaling", "사원이 켜지는 순간의 시각으로 정해집니다.")
    u.hit("한 발", "LuxoriaTempleStage1WeaponDamage", "1초마다 1발")
    one = u.o["줄"][0]["값"]
    u.add("사원 하나가 쏘는 45발 모두", "40발 + 마지막 5발", [v * 45 for v in one] + [one[-1] * 45] * (MIN + 1 - len(one)), total=True)
    u.same("쏘는 발 수(사원 하나 45발)", "쏘는 빠르기")
    b = Unit(D, "큰 방어병", "TempleGuardianScaling", "사원이 켜지며 깨어나는 순간의 시각으로 정해집니다.")
    b.life("TempleGuardianBoss").hit("일반 공격", "TempleGuardianBossWeaponDamage", sec(D.period("TempleGuardianBossWeapon"))).hit("강력한 휘두르기", "TempleGuardianMightySwingDamage").body("TempleGuardianBoss", "TempleGuardianBossWeapon")
    r = Unit(D, "작은 방어병", "TempleDefenderRangedScaling", "사원이 켜지며 깨어나는 순간의 시각으로 정해집니다.")
    r.life("TempleDefenderRanged").hit("일반 공격", "TempleDefenderRangedWeaponDamage", sec(D.period("TempleDefenderRangedWeaponRanged"))).body("TempleDefenderRanged", "TempleDefenderRangedWeaponRanged")
    return {"요약": ["사원 포격은 한 발의 피해만 1분마다 +20씩 오르고 60분까지 이어집니다. 발 수와 빠르기는 그대로입니다.",
                   "사원을 지키는 방어병은 생명력·일반 공격·기술 피해가 오르고 31분에서 멈춥니다."], "목표": [u.done(), b.done(), r.done()]}


def warhead(D):
    u = Unit(D, "핵탄두", None, "핵탄두를 줍는 순간의 시각으로 정해집니다(쏠 때가 아님).")
    a, b = D.effect("NukeOuterImpactDamageStructure")[0], D.effect("NukeStructureBurnPeriodicDamage")[0]
    x = 1 + D.num(D.field("CEffectDamage", "NukeOuterImpactDamageStructure", "MultiplicativeModifierArray", "FortKeepOrCore", "Modifier"))
    n = f"요새·성채·핵에는 {x:g}배"
    u.add("첫 폭발", n, [a + 70 * m for m in range(MIN + 1)]).add("불길", f"1초마다 10번 · {n}", [b + 4.8 * m for m in range(MIN + 1)])
    u.add("요새·성채·핵에 들어가는 피해 모두", "첫 폭발 + 불길 10번", [x * (a + 70 * m + 10 * (b + 4.8 * m)) for m in range(MIN + 1)], total=True)
    h = D.num(D.field("CEffectDamage", "NukeOuterImpactHeroDamage", "VitalFractionMax", "Life"))
    u.same(f"영웅이 맞으면 잃는 최대 생명력 {h * 100:g}%", "폭발 범위")
    return {"요약": ["구조물·돌격병에 주는 폭발 피해는 1분마다 +70씩, 구조물을 태우는 불길은 1분마다 +4.8씩 오릅니다. 멈추지 않습니다.",
                   "영웅에게는 늘 최대 생명력의 30%입니다."], "목표": [u.done()]}


def blackheart(D):
    a, s = D.effect("BattleshipBombardDamage")[0], D.effect("BattleshipBombardSplashDamage")[0]
    need = [8 + 2 * i for i in range(7)]
    return {"요약": ["유령선 포격은 시간이 지나도 강해지지 않습니다. 5분이든 30분이든 같은 피해입니다.",
                   "대신 쏠 때마다 다음에 낼 금화가 2개씩 늘어납니다(팀마다 따로). 금화를 더 낸다고 세지지 않습니다."],
            "목표": [], "그대로": [f"포탄 한 발 {a:,.0f} — 핵·성채와 성채 쪽 포탑에는 {a * .8:,.0f}", f"둘레 피해 {s:,.0f}", f"포탄 수 12발 — 한 구조물에 모두 맞으면 {a * 12:,.0f}"],
            "표": [table("낼 금화 — 팀마다 따로 셈", ["그 팀의 포격", "필요한 금화", "그때까지 낸 금화"],
                       [[f"{i + 1}번째", f"{n}개", f"{sum(need[:i + 1])}개"] for i, n in enumerate(need)], "쏠 때마다 2개씩 늘고, 정해진 끝이 없습니다.")]}


def hanamura(D):
    a = D.effect("Payload_AttackDamage")[0]
    return {"요약": ["화물 포격은 시간이 지나도 강해지지 않습니다. 화물을 언제, 얼마나 빨리 옮겼는지도 상관없습니다."],
            "목표": [], "그대로": [f"포탄 한 발 {a:,.0f} — 핵에는 {a * .8:,.0f}", f"포탄 수 12발 — 한 구조물에 모두 맞으면 {a * 12:,.0f}"]}


def cursed(D):
    return {"요약": ["까마귀 군주의 저주는 시간이 지나도 강해지지 않습니다. 길이도 효과도 늘 같습니다."],
            "목표": [], "그대로": ["저주 시간 70초", "적 포탑·요새·성채가 공격을 못 함(핵은 그대로 공격)", "적 돌격병의 생명력이 1이 됨"]}


def towers(D):
    rows = [[f"{n}곳", f"{n + 1}발", f"제단 {-(-40 // (n + 1))}번"] for n in range(7)]
    return {"요약": ["제단 포격은 시간이 지나도 강해지지 않습니다. 우리가 가진 종탑 수만큼 쏘는 발 수가 늘어납니다."],
            "목표": [], "그대로": ["포탄 한 발이 깎는 핵의 생명력 1", "핵의 생명력 40", "저주받은 기사를 잡으면 4발"],
            "표": [table("가진 종탑 수에 따른 제단 포격", ["우리 종탑", "제단 하나에", "제단만으로 핵(40)을 깨려면"], rows,
                       "종탑 여섯 곳을 모두 가지면 제단이 없어도 우리 핵이 적 핵을 계속 쏩니다(처음 6발은 6초마다, 그 뒤 3초마다).")]}


MAPS = {"haunted_mines": haunted_mines, "dragon_shire": dragon_shire, "garden_of_terror": garden_of_terror, "tomb_of_the_spider_queen": tomb,
        "infernal_shrines": infernal, "battlefield_of_eternity": eternity, "alterac_pass": alterac, "volskaya_foundry": volskaya,
        "braxis_holdout": braxis, "sky_temple": sky_temple, "warhead_junction": warhead, "blackheart_s_bay": blackheart,
        "hanamura_temple": hanamura, "cursed_hollow": cursed, "towers_of_doom": towers}


def main():
    root = xml_root()
    D = Data(root)
    out = {"판": D.ver, "전장": {}}
    for k, f in MAPS.items():
        m = f(D)
        for e in ("표", "그대로"):
            if not m.get(e):
                m.pop(e, None)
        out["전장"][k] = m
    s = json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == s
        print("같음" if same else "다름 — map_power.py 를 다시 돌리세요")
        sys.exit(0 if same else 1)
    OUT.write_text(s, encoding="utf-8", newline="\n")
    print(f"map_power.json: {D.ver} · 전장 {len(out['전장'])}곳 · 목표 {sum(len(m['목표']) for m in out['전장'].values())}종 · {len(s.encode()) // 1024}KB")


if __name__ == "__main__":
    main()
