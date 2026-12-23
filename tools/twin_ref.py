"""Reference implementation of the forest twin simulation (must match assets/js/twin.js exactly).

Run it with any Python 3 to print the landscape summary and the default
scenario (fire cycle 150, a beetle outbreak every 40 years, rotation 80, Plan B salvages). Pass a
file path to also write the yearly series as JSON for comparison with
window.FSLTwin.run() in the browser.
"""
import math, json, sys

W, H = 48, 30
N = W * H
CELL_HA = 20
SEED = 20261014
YEARS = 100
A = [260.0, 380.0, 480.0]          # asymptotic volume, m3/ha (poor, medium, good)
K, C = 0.028, 3.2                    # Chapman-Richards rate and shape
HM = [20.0, 27.0, 33.0]
NAT_DELAY, PLANT_DELAY = 6, 1
B_START, B_LEN, B_P, B_AGE = 10, 10, 0.12, 60   # dist["beetle"]: years between outbreak starts (0 = none, 1000 = only one)
SALV_WIN, SALV_REC = 5, 0.7
FIRE_MEAN, FIRE_SPREAD, FIRE_MAXN = 10, 0.8, 200
C_PER_M3 = 0.4 * 1.3 * 0.5          # t C per m3 (illustrative)
M32 = 0xFFFFFFFF


def imul(a, b):
    return ((a & M32) * (b & M32)) & M32


def mulberry32(a):
    st = [a & M32]
    def nxt():
        st[0] = (st[0] + 0x6D2B79F5) & M32
        a_ = st[0]
        t = imul(a_ ^ (a_ >> 15), 1 | a_)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & M32) ^ t
        return ((t ^ (t >> 14)) & M32) / 4294967296.0
    return nxt


def vol(a, s):
    return 0.0 if a <= 0 else A[s] * (1 - math.exp(-K * a)) ** C


def landscape():
    rng = mulberry32(SEED)
    water = [0] * N
    for y in range(H):
        for x in range(W):
            if ((x - 35) / 6.0) ** 2 + ((y - 9) / 3.4) ** 2 <= 1:
                water[y * W + x] = 1
    for x in range(30):
        y = 18 + math.floor(3 * math.sin(x / 4.5) + 0.5)
        water[y * W + x] = 1
    ph = [rng() * 2 * math.pi for _ in range(3)]
    s = [0.0] * N
    for y in range(H):
        for x in range(W):
            s[y * W + x] = (math.cos(0.21 * x + 0.13 * y + ph[0]) + math.cos(-0.11 * x + 0.27 * y + ph[1])
                            + 0.6 * math.cos(0.37 * x - 0.05 * y + ph[2]))
    forest = [i for i in range(N) if not water[i]]
    sv = sorted(s[i] for i in forest)
    t1, t2 = sv[int(0.25 * len(forest))], sv[int(0.75 * len(forest))]
    site = [0 if s[i] < t1 else (2 if s[i] >= t2 else 1) for i in range(N)]
    seeds = []
    for _ in range(72):
        px = rng() * W; py = rng() * H
        young = rng() < 0.18
        r = rng()
        a = math.floor(r * 20) if young else 30 + math.floor(r * 130)
        pine = rng() < 0.62
        seeds.append((px, py, a, pine))
    age = [0] * N; pine = [0] * N
    for y in range(H):
        for x in range(W):
            i = y * W + x
            j = rng()
            best, bd = 0, 1e18
            for k, (px, py, a, pn) in enumerate(seeds):
                d = (x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2
                if d < bd:
                    bd, best = d, k
            age[i] = seeds[best][2] + math.floor(j * 5)
            pine[i] = 1 if seeds[best][3] else 0
    return dict(water=water, site=site, age=age, pine=pine, forest=forest)


def fire_year(L, y, cycle):
    forest, water = L["forest"], L["water"]
    nf = len(forest)
    rf = mulberry32((SEED + y * 1013904223) & M32)
    lam = nf / cycle
    Lx = math.exp(-lam); k = 0; p = 1.0
    while True:
        k += 1; p *= rf()
        if p <= Lx: break
    target = k - 1
    burned = bytearray(N); out = []
    fires = 0
    while len(out) < target and fires < FIRE_MAXN:
        fires += 1
        size = 1 + math.floor(-math.log(1 - rf()) * (FIRE_MEAN - 1))
        size = min(size, 150, target - len(out))
        ign = forest[math.floor(rf() * nf)]
        if burned[ign]:
            continue
        inq = bytearray(N); q = [ign]; inq[ign] = 1; head = 0; cnt = 0
        while head < len(q) and cnt < size:
            i = q[head]; head += 1
            if burned[i]:
                continue
            burned[i] = 1; out.append(i); cnt += 1
            x, yy = i % W, i // W
            for nx, ny in ((x, yy - 1), (x + 1, yy), (x, yy + 1), (x - 1, yy)):
                if 0 <= nx < W and 0 <= ny < H:
                    j = ny * W + nx
                    if not water[j] and not burned[j] and not inq[j] and rf() < FIRE_SPREAD:
                        q.append(j); inq[j] = 1
    return out


def simulate(L, plan, dist, fires):
    rot, regen, salvage = plan["rot"], plan["regen"], plan["salvage"]
    delay = PLANT_DELAY if regen == "plant" else NAT_DELAY
    forest, site, pine = L["forest"], L["site"], L["pine"]
    age = list(L["age"]); dead = [0.0] * N; deadY = [0] * N; ev = [0] * N; evY = [0] * N
    nf = len(forest)
    Q = math.floor(nf / rot + 0.5)
    rec = {"stock": [], "harvest": [0.0], "harvestHa": [0], "burnedHa": [0], "beetleHa": [0], "salvage": [0.0]}
    rec["stock"].append(sum(vol(age[i], site[i]) for i in forest) * CELL_HA)
    for y in range(1, YEARS + 1):
        for i in forest:
            age[i] += 1
        bh = 0
        for i in (fires[y] if fires else []):
            age[i] = -NAT_DELAY; dead[i] = 0.0; ev[i] = 2; evY[i] = y; bh += CELL_HA
        kh = 0
        if dist["beetle"] and y >= B_START and (y - B_START) % dist["beetle"] < B_LEN:
            for i in forest:
                if pine[i] and age[i] >= B_AGE and mulberry32((SEED * 31 + i * 7919 + y * 104729) & M32)() < B_P:
                    dead[i] = vol(age[i], site[i]); deadY[i] = y; age[i] = -NAT_DELAY; ev[i] = 3; evY[i] = y; kh += CELL_HA
        cnt = 0; hv = 0.0; sv = 0.0
        if salvage:
            cand = sorted((i for i in forest if dead[i] > 0 and y - deadY[i] <= SALV_WIN), key=lambda i: (deadY[i], i))
            for i in cand:
                if cnt >= Q: break
                v = dead[i] * SALV_REC * CELL_HA
                hv += v; sv += v; dead[i] = 0.0; age[i] = -delay; ev[i] = 4; evY[i] = y; cnt += 1
        cand = sorted((i for i in forest if age[i] >= rot), key=lambda i: (-age[i], i))
        for i in cand:
            if cnt >= Q: break
            hv += vol(age[i], site[i]) * CELL_HA; age[i] = -delay; ev[i] = 1; evY[i] = y; cnt += 1
        for i in forest:
            if dead[i] > 0 and y - deadY[i] >= SALV_WIN:
                dead[i] = 0.0
        rec["stock"].append(sum(vol(age[i], site[i]) for i in forest) * CELL_HA)
        rec["harvest"].append(hv); rec["harvestHa"].append(cnt * CELL_HA)
        rec["burnedHa"].append(bh); rec["beetleHa"].append(kh); rec["salvage"].append(sv)
    rec["Q"] = Q
    rec["finalAge"] = age
    return rec


def run(planA, planB, dist):
    L = landscape()
    fires = None
    if dist["fire"]:
        fires = [None] + [fire_year(L, y, dist["fire"]) for y in range(1, YEARS + 1)]
    return L, simulate(L, planA, dist, fires), simulate(L, planB, dist, fires)


if __name__ == "__main__":
    L = landscape()
    nf = len(L["forest"])
    print("forest cells", nf, "ha", nf * CELL_HA, "water", N - nf)
    print("site counts", [sum(1 for i in L["forest"] if L["site"][i] == s) for s in range(3)])
    print("pine share", round(sum(L["pine"][i] for i in L["forest"]) / nf, 3))
    ages = sorted(L["age"][i] for i in L["forest"])
    print("age min/median/max", ages[0], ages[nf // 2], ages[-1])
    best = max(range(1, 201), key=lambda t: vol(t, 1) / t)
    print("MAI culmination age", best, "MAI medium", round(vol(best, 1) / best, 2), "m3/ha/yr")
    for s in range(3):
        print("site", s, "V60/80/100/120", [round(vol(a, s)) for a in (60, 80, 100, 120)])
    d = {"fire": 150, "beetle": 40}
    A_ = {"rot": 80, "regen": "plant", "salvage": False}
    B_ = {"rot": 80, "regen": "plant", "salvage": True}
    _, ra, rb = run(A_, B_, d)
    for nm, r in (("A", ra), ("B", rb)):
        print(nm, "Q", r["Q"], "total harvest Mm3", round(sum(r["harvest"]) / 1e6, 3), "stock0", round(r["stock"][0] / 1e6, 3),
              "stock100", round(r["stock"][100] / 1e6, 3), "burned", sum(r["burnedHa"]), "beetle", sum(r["beetleHa"]), "salv Mm3", round(sum(r["salvage"]) / 1e6, 3))
        print("   decade harvest km3/yr", [round(sum(r["harvest"][1 + 10 * k: 11 + 10 * k]) / 10 / 1000, 1) for k in range(10)])
    if len(sys.argv) > 1:
        with open(sys.argv[1], "w") as f:
            json.dump({"A": {k: ra[k] for k in ("stock", "harvest", "burnedHa", "beetleHa")},
                       "B": {k: rb[k] for k in ("stock", "harvest", "burnedHa", "beetleHa")}}, f)
