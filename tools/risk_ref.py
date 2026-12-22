"""Reference implementation of the forest risk twin (must match assets/js/risk-model.js).

    python tools/risk_ref.py                 checks fire behaviour against the published FBP cases, prints the default run
    python tools/risk_ref.py out.json        also writes the results for comparison with FSLRisk.run() in the browser

Needs numpy and Pillow. The test cases are six rows of the test set that ships with the Canadian Forest Service
cffdrs package (tests/testthat/data/fbp_02.csv), for the fuel types used here.
"""
import heapq, json, math, os, sys
import numpy as np
from PIL import Image

N = 128; NN = N * N; CELL = 36.0; HA = CELL * CELL / 1e4; YEARS = 20; SEED = 20261222
M32 = 0xFFFFFFFF
FUEL = {"C2": (110, .0282, 1.5, .70, 64, 3, .80), "C3": (110, .0444, 3.0, .75, 62, 8, 1.15), "C7": (45, .0305, 2.0, .85, 106, 10, .50),
        "D1": (30, .0232, 1.6, .90, 32, 0, 0), "M3": (120, .0572, 1.4, .80, 50, 6, .80), "O1A": (190, .0310, 1.4, 1, 1, 0, 0)}
CFG = dict(pdf=65, curing=80, gfl=.35, fmc=120)


def imul(a, b): return ((a & M32) * (b & M32)) & M32


def rng32(a):
    st = [a & M32]
    def nxt():
        st[0] = (st[0] + 0x6D2B79F5) & M32; q = st[0]
        t = imul(q ^ (q >> 15), 1 | q); t = ((t + imul(t ^ (t >> 7), 61 | t)) & M32) ^ t
        return ((t ^ (t >> 14)) & M32) / 4294967296.0
    return nxt


def normal(r): u = r(); v = r(); return math.sqrt(-2 * math.log(1 - u)) * math.cos(2 * math.pi * v)


# ------------------------------------------------------------------ fire behaviour
def fF(ffmc): m = 147.27723 * (101 - ffmc) / (59.5 + ffmc); return 91.9 * math.exp(-.1386 * m) * (1 + m ** 5.31 / 4.93e7)
def cf(): c = CFG["curing"]; return .005 * (math.exp(.061 * c) - 1) if c < 58.8 else .176 + .02 * (c - 58.8)
def curve(k, isi): a, b, c = FUEL[k][:3]; return a * (1 - math.exp(-b * isi)) ** c
def rsi(k, isi):
    if k == "M3": w = CFG["pdf"] / 100; return w * curve("M3", isi) + (1 - w) * curve("D1", isi)
    return curve(k, isi) * (cf() if k == "O1A" else 1)
def bui_effect(k, bui): q, b0 = FUEL[k][3:5]; return 1.0 if q == 1 else math.exp(50 * math.log(q) * (1 / bui - 1 / b0))
def surface(k, ffmc, bui):
    e = math.exp
    return {"C2": 5 * (1 - e(-.0115 * bui)), "M3": 5 * (1 - e(-.0115 * bui)), "C3": 5 * (1 - e(-.0164 * bui)) ** 2.24,
            "C7": max(0, 2 * (1 - e(-.104 * (ffmc - 70)))) + 1.5 * (1 - e(-.0201 * bui)), "D1": 1.5 * (1 - e(-.0183 * bui)), "O1A": CFG["gfl"]}[k]
def slope_isi(k, rsf, scale=1.0): a, b, c = FUEL[k][:3]; return math.log(max(.01, 1 - (rsf / (scale * a)) ** (1 / c))) / -b


def behave(k, ffmc, bui, ws, waz, gs, saz):
    ff = fF(ffmc); X, Y = ws * math.sin(waz), ws * math.cos(waz)
    if gs > 0:
        sf = 10 if gs >= 70 else math.exp(3.533 * (gs / 100) ** 1.2); z = .208 * ff
        if k == "M3":
            w = CFG["pdf"] / 100; isf = w * slope_isi("M3", curve("M3", z) * sf) + (1 - w) * slope_isi("D1", curve("D1", z) * sf)
        else: isf = slope_isi(k, rsi(k, z) * sf, cf() if k == "O1A" else 1)
        wse = math.log(isf / (.208 * ff)) / .05039
        if wse > 40: wse = 28 - math.log(1 - isf / (2.496 * ff)) / .0818 if isf < .999 * 2.496 * ff else 112.45
        X += wse * math.sin(saz); Y += wse * math.cos(saz)
    v = math.sqrt(X * X + Y * Y)
    isi = .208 * ff * (12 * (1 - math.exp(-.0818 * (v - 28))) if v >= 40 else math.exp(.05039 * v))
    be = bui_effect(k, bui); R = max(1e-6, rsi(k, isi) * be); B = max(1e-6, rsi(k, .208 * ff * math.exp(-.05039 * v)) * be)
    lb = (1.1 * v ** .464 if v >= 1 else 1.0) if k == "O1A" else 1 + 8.729 * (1 - math.exp(-.030 * v)) ** 2.155
    s = surface(k, ffmc, bui); h = FUEL[k][5]
    rso = .001 * h ** 1.5 * (460 + 25.9 * CFG["fmc"]) ** 1.5 / (300 * s) if h else math.inf
    return R, B, (R + B) / lb / 2, math.atan2(X, Y), s, rso


def crown(R, rso): return 1 - math.exp(-.23 * (R - rso)) if R > rso else 0.0
def cfl(k): return FUEL[k][6] * (CFG["pdf"] / 100 if k == "M3" else 1)
def ros_theta(R, B, F, th):
    """Spread at angle th from the head: the fire is an ellipse, half-length a, half-width F, started c0 behind its centre."""
    a, c0 = (R + B) / 2, (R - B) / 2; c, s = math.cos(th), math.sin(th); q = c * c / (a * a) + s * s / (F * F)
    return (c0 * c / (a * a) + math.sqrt(max(0, q - (c0 * s / (a * F)) ** 2))) / q


def check_fbp():
    # fuel, FFMC, BUI, wind, wind from, slope, aspect, fuel options; published CFB, HFI, RAZ, ROS, SFC, TFC
    # foliar moisture is worked out from latitude, longitude, elevation and date, as the package does
    rows = [("C2", 97, 119, 20.4, 0, 75, 315, dict(at=(50, 90, 121)), (1, 164485.58, 141.49, 121.1, 3.728, 4.528)),
            ("C3", 95, 30, 50, 0, 0, 180, dict(at=(55, 110, 182)), (1, 42310.48, 180, 80.51, .6018, 1.752)),
            ("C7", 88.8, 15, 22.1, 270, 15, None, dict(at=(50, 125, 152)), (0, 1488.46, 99.82, 2.354, 2.107, 2.107)),
            ("D1", 98, 100, 50, 270, 35, None, {}, (0, 11791.69, 107.49, 31.21, 1.259, 1.259)),
            ("M3", 87, 25, 10.7, 180, 8, 273, dict(at=(56, 90, 130, 10), pdf=70), (.316, 4002.86, 13.31, 9.355, 1.249, 1.426)),
            ("O1A", 95, 20, 35, 180, 50, 270, dict(curing=90, gfl=1), (0, 40401.54, 40.71, 134.67, 1, 1))]
    worst = 0; keep = dict(CFG)
    for k, ffmc, bui, ws, wd, gs, asp, opt, want in rows:
        CFG.update(keep); CFG.update({a: b for a, b in opt.items() if a != "at"})
        if "at" in opt:
            lat, lon, dj = opt["at"][:3]; ev = opt["at"][3] if len(opt["at"]) > 3 else 0
            d0 = round(142.1 * lat / (43 + 33.7 * math.exp(-.0351 * (150 - lon))) + .0172 * ev) if ev else round(151 * lat / (46 + 23.4 * math.exp(-.0360 * (150 - lon)))); nd = abs(dj - d0)
            CFG["fmc"] = 85 + .0189 * nd ** 2 if nd < 30 else (32.9 + 3.17 * nd - .0288 * nd ** 2 if nd < 50 else 120)
        saz = math.radians((asp + 180) % 360) if asp is not None else math.radians(180)
        R, B, F, raz, s, rso = behave(k, ffmc, bui, ws, math.radians((wd + 180) % 360), gs, saz)
        c = crown(R, rso); t = s + c * cfl(k); got = (c, 300 * t * R, math.degrees(raz) % 360, R, s, t)
        err = max(abs(g - w) / max(abs(w), 1e-9) if w else abs(g) for g, w in zip(got, want)); worst = max(worst, err)
        print("  %-4s ROS %8.3f (published %8.3f)  HFI %10.1f (%10.1f)  RAZ %6.2f (%6.2f)  worst difference %.3f%%" % (k, R, want[3], got[1], want[1], got[2], want[2], 100 * err))
    CFG.update(keep); return worst


# ------------------------------------------------------------------ land, beetle, fuels
def load(folder):
    im = lambda n: np.asarray(Image.open(os.path.join(folder, n)).convert("RGB")).astype(float)
    t, c = im("terrain.png"), im("cells.png"); z = 1100 + (t[..., 0] * 256 + t[..., 1]) / 20
    return dict(cover=(c[..., 0] / 255).ravel(), height=(c[..., 1] / 5).ravel(), elev=z.reshape(N, 2, N, 2).mean((1, 3)).ravel())


def land(L):
    r = rng32(SEED); G = 18; lat = [r() for _ in range(G * G)]; e = L["elev"]
    slope, up, pine, vol, brood = (np.zeros(NN) for _ in range(5))
    for y in range(N):
        for x in range(N):
            i = y * N + x; xa, xb, ya, yb = max(0, x - 1), min(N - 1, x + 1), max(0, y - 1), min(N - 1, y + 1)
            gx = (e[y * N + xb] - e[y * N + xa]) / ((xb - xa) * CELL); gn = (e[ya * N + x] - e[yb * N + x]) / ((yb - ya) * CELL)
            slope[i] = 100 * math.sqrt(gx * gx + gn * gn); up[i] = math.atan2(gx, gn)
            u, v = x / 8, y / 8; iu, iv = int(u), int(v); fu, fv = u - iu, v - iv; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv)
            nz = (lat[iv * G + iu] * (1 - fu) + lat[iv * G + iu + 1] * fu) * (1 - fv) + (lat[(iv + 1) * G + iu] * (1 - fu) + lat[(iv + 1) * G + iu + 1] * fu) * fv
            h, c = L["height"][i], L["cover"][i]
            if h < 4 or c < .1: continue
            south = math.cos(up[i]) * min(1, slope[i] / 30); q = (e[i] - 1550) / 300
            pine[i] = .85 if h < 12 else 1 / (1 + math.exp(-1.5 * (1.5 - .9 * q * q + .8 * south + 5 * (nz - .5))))
            vol[i] = 1.7 * c * h ** 1.7 * HA; brood[i] = 0 if h < 12 else min(1, max(0, (h - 8) / 14))
    s0 = np.where(brood > 0, vol * pine, 0); brood /= (brood * s0).sum() / s0.sum()
    L.update(slope=slope, up=up, pine=pine, vol=vol, brood=brood); return L


def blur(a, sd):
    r = math.ceil(3 * sd); k = np.array([math.exp(-i * i / (2 * sd * sd)) for i in range(-r, r + 1)]); k /= k.sum()
    p = np.pad(a.reshape(N, N), r); p = np.apply_along_axis(lambda m: np.convolve(m, k, "valid"), 1, p); p = np.apply_along_axis(lambda m: np.convolve(m, k, "valid"), 0, p)
    return p.ravel()


def beetle(L, lam, detect=0, capacity=0, ARRIVE=60, FLIGHT=600, START=40):
    S0 = np.where(L["brood"] > 0, .8 * L["vol"] * L["pine"], 0.0); live = S0.copy(); r = rng32(SEED + 3); seeds = []
    rf = rng32(SEED + 7); yf = [1.0] + [math.exp(.25 * normal(rf)) for _ in range(YEARS)]; fly = [False] + [rf() < .2 for _ in range(YEARS)]
    while len(seeds) < 4:
        i = int(r() * NN)
        if L["height"][i] < 17 or S0[i] < 20: continue
        if all((b % N - i % N) ** 2 + (b // N - i // N) ** 2 > 625 for b in seeds): seeds.append(i)
    att = np.zeros(NN)
    for b in seeds: v = min(START, live[b] * .8); att[b] += v; live[b] -= v
    out = dict(live=[live.copy()], dead=[], killed=[att.sum()], felled=[0.0], S0=S0)
    for t in range(1, YEARS + 1):
        s = att.sum(); d = min(detect * (.67 if fly[t - 1] else 1), capacity / max(s, 1e-9)) if detect else 0.0
        stand = att * (1 - d); src = stand * L["brood"] * lam * yf[t]; out["dead"].append(stand); out["felled"].append(s * d)
        pr = .8 * blur(src, 90 / CELL) + .2 * blur(src, 500 / CELL) + (FLIGHT if fly[t] else ARRIVE) * live / live.sum()
        ok = live > 1e-6; att = np.zeros(NN); att[ok] = live[ok] * (1 - np.exp(-pr[ok] / live[ok])); live = live - att
        out["killed"].append(att.sum()); out["live"].append(live.copy())
    out["dead"].append(att); return out


def fuels(L, B, year, treated=None):
    f = []; D = B["dead"]; rec = sum(D[t] for t in range(max(0, year - 5), year + 1)); old = sum((D[t] for t in range(0, max(0, year - 5))), np.zeros(NN))
    for i in range(NN):
        h, c = L["height"][i], L["cover"][i]
        base = "O1A" if c < .1 else "D1" if h < 4 else "C7" if c < .26 else "C2" if h >= 12 and L["pine"][i] < .35 and L["elev"][i] < 1700 and c > .6 else "C3"
        if treated is not None and 0 < treated[i] <= year: f.append(base if base in ("O1A", "D1") else "C7"); continue
        if B["S0"][i] <= 0: f.append(base); continue
        dead = (rec[i] + old[i]) / L["vol"][i]
        f.append(base if dead < .25 else ("M3" if dead > .5 else "C2") if rec[i] >= old[i] else "C2" if dead > .5 or c > .6 else "C3")
    return f


# ------------------------------------------------------------------ fire growth, fuel breaks, test fires
NB = [(dx, dy, math.hypot(dx, dy) * CELL, math.atan2(dx, -dy)) for dy in range(-2, 3) for dx in range(-2, 3)
      if (dx or dy) and (max(abs(dx), abs(dy)) == 1 or abs(dx) + abs(dy) == 3)]


HOLD = 4000


def burn(L, f, ign, w, minutes, line=None):
    waz = math.radians(w["wd"] + 180); cache = {}; T = {ign: 0.0}; frm = {}; done = {}; held = set(); q = [(0.0, ign)]
    def cell(i):
        if i not in cache: cache[i] = behave(f[i], w["ffmc"], w["bui"], w["ws"], waz, L["slope"][i], L["up"][i])
        return cache[i]
    while q:
        t, i = heapq.heappop(q)
        if i in done or i in held: continue
        if t > minutes: break
        R, B, F, raz, s, rso = cell(i); r = ros_theta(R, B, F, frm[i] - raz) if i in frm else R; c = crown(r, rso); tf = s + c * cfl(f[i])
        if line is not None and line[i] and i != ign and 300 * tf * r < HOLD: held.add(i); continue
        done[i] = (t, 300 * tf * r, tf)
        x, y = i % N, i // N
        for dx, dy, dist, az in NB:
            a, b = x + dx, y + dy
            if not (0 <= a < N and 0 <= b < N): continue
            j = b * N + a
            if j in done or j in held: continue
            c = cell(j); t2 = t + dist / 2 / ros_theta(R, B, F, az - raz) + dist / 2 / ros_theta(c[0], c[1], c[2], az - c[3])
            if t2 < T.get(j, math.inf): T[j] = t2; frm[j] = az; heapq.heappush(q, (t2, j))
    return done


kill = lambda h: 1 - math.exp(-h / 1500)
WX = dict(high=(89, 70, 14), veryhigh=(91.5, 90, 19), extreme=(94, 120, 26))


def samples(wx, per):
    r = rng32(SEED + 11); b = WX[wx]; out = []
    for y in range(1, YEARS + 1):
        for _ in range(per):
            g, g2 = normal(r), normal(r); ign = int(r() * NN)
            out.append(dict(year=y, ign=ign, ffmc=min(97, max(84, b[0] + 1.2 * g)), bui=b[1], ws=b[2] * math.exp(.25 * g2), wd=(225 + 70 * (r() - .5) * 2 + 360) % 360, min=60 * (3 + 5 * r())))
    return out


def test_fires(L, B, treated, sam):
    memo = {}; out = []
    for s in sam:
        y = s["year"]
        if y not in memo: memo[y] = fuels(L, B, y, treated)
        F = burn(L, memo[y], s["ign"], s, s["min"], None if treated is None else (treated > 0) & (treated <= y)); m3 = co2 = plant = 0.0
        for i, (t, h, tf) in F.items():
            v = (L["vol"][i] - B["S0"][i] + B["live"][y][i]) * kill(h); m3 += v; co2 += tf * 10 * .5 * 44 / 12 * HA
            if kill(h) > .5 and L["vol"][i] > 0: plant += HA
        out.append(dict(year=y, ha=len(F) * HA, m3=m3, plant=plant, co2=co2))
    return out


def fuel_breaks(count):
    out = np.zeros(NN, int)
    for k in range(count):
        s = math.floor(-N + 2 * N * (k + 1) / (count + 1) + .5)
        for y in range(N):
            for x in range(max(0, s + y - 2), min(N - 1, s + y + 2) + 1): out[y * N + x] = 1 + 3 * k // count
    return out


def run(L, lam, detect, capacity, breaks, wx, per):
    A, P = beetle(L, lam), beetle(L, lam, detect, capacity); sam = samples(wx, per); tr = fuel_breaks(breaks)
    fires = dict(none=test_fires(L, A, None, sam))
    fires.update(beetle=test_fires(L, P, None, sam), fuel=test_fires(L, A, tr, sam), both=test_fires(L, P, tr, sam))
    return A, P, tr, fires


if __name__ == "__main__":
    print("Published FBP cases:"); w = check_fbp(); print("worst difference %.3f%%" % (100 * w))
    L = land(load(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "media", "twin")))
    S = np.where(L["brood"] > 0, .8 * L["vol"] * L["pine"], 0); print("volume m3 %d, per forested ha %.0f, susceptible pine m3 %d, pine share of volume %.2f" % (L["vol"].sum(), L["vol"].sum() / ((L["vol"] > 0).sum() * HA), S.sum(), S.sum() / L["vol"].sum()))
    for lam in (1.6, 2.2, 3.0, 3.6):
        a, p = beetle(L, lam), beetle(L, lam, .6, 3000); print("lambda", lam, "killed % no action", round(100 * sum(a["killed"]) / S.sum()), "acting", round(100 * sum(p["killed"]) / S.sum()), "felled m3", round(sum(p["felled"])))
    if len(sys.argv) > 1:
        A, P, tr, fires = run(L, 2.2, .6, 3000, 3, "veryhigh", 1); f = fuels(L, A, 12)
        json.dump(dict(pine=L["pine"].tolist(), vol=L["vol"].tolist(), A=[float(v) for v in A["killed"]], P=[float(v) for v in P["killed"]], felled=[float(v) for v in P["felled"]], tr=tr.tolist(), fires=fires, fuel=f), open(sys.argv[1], "w"))
        for n, q in fires.items(): print(n, "mean fire ha %.0f, timber m3 %.0f, CO2 t %.0f" % tuple(np.mean([x[k] for x in q]) for k in ("ha", "m3", "co2")))
        print("breaks ha %.0f" % ((tr > 0).sum() * HA), "fuels year 12", {k: f.count(k) for k in sorted(set(f))})
