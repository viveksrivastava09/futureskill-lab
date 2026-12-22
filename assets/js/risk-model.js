/* ==========================================================================
   FutureSkill Lab: forest risk twin, the model (page: /digital-twin/)
   Bark beetle spread, fire behaviour and costs on a 4,608 m LiDAR square,
   36 m cells, 20 years, four strategies from no action to doing both programmes.

   Fire: Canadian Forest Fire Behavior Prediction (FBP) System, Forestry Canada
   Fire Danger Group 1992 with the 2009 updates by Wotton and others. Fuel types
   follow the B.C. rules in Perrakis, Eade and Hicks 2018 (their Table 1 for
   beetle-killed pine). Fire growth: minimum travel time (Finney 2002).
   Beetle: yearly spread and host depletion; see "How the model works" on the page.

   Runs in the page and, for the test fires, in a web worker (same file).
   tools/risk_ref.py is the reference this file must match.
   ========================================================================== */
(function (scope) {
  "use strict";
  var N = 128, NN = N * N, CELL = 36, HA = CELL * CELL / 10000, YEARS = 20, SEED = 20261222;
  var RAD = Math.PI / 180;

  function rng32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ------------------------------------------------------------- fire behaviour */
  //            a     b       c     q    BUI0  CBH  CFL
  var FUEL = {
    C2: [110, 0.0282, 1.5, 0.70, 64, 3, 0.80],
    C3: [110, 0.0444, 3.0, 0.75, 62, 8, 1.15],
    C7: [45, 0.0305, 2.0, 0.85, 106, 10, 0.50],
    D1: [30, 0.0232, 1.6, 0.90, 32, 0, 0],
    M3: [120, 0.0572, 1.4, 0.80, 50, 6, 0.80],
    O1A: [190, 0.0310, 1.4, 1, 1, 0, 0]
  };
  var PDF = 65, CURING = 80, GFL = 0.35, FMC = 120;   // M-3 with 65% dead fir; grass 80% cured; late-summer foliage
  var CF = 0.176 + 0.02 * (CURING - 58.8);

  function ffm(ffmc) { var m = 147.27723 * (101 - ffmc) / (59.5 + ffmc); return 91.9 * Math.exp(-0.1386 * m) * (1 + Math.pow(m, 5.31) / 4.93e7); }
  function curve(k, isi) { var f = FUEL[k]; return f[0] * Math.pow(1 - Math.exp(-f[1] * isi), f[2]); }
  function rsi(k, isi) {
    if (k === "M3") return PDF / 100 * curve("M3", isi) + (1 - PDF / 100) * curve("D1", isi);
    return k === "O1A" ? curve(k, isi) * CF : curve(k, isi);
  }
  function buiEffect(k, bui) { var f = FUEL[k]; return f[3] === 1 ? 1 : Math.exp(50 * Math.log(f[3]) * (1 / bui - 1 / f[4])); }
  function sfc(k, ffmc, bui) {
    if (k === "C2" || k === "M3") return 5 * (1 - Math.exp(-0.0115 * bui));
    if (k === "C3") return 5 * Math.pow(1 - Math.exp(-0.0164 * bui), 2.24);
    if (k === "C7") return Math.max(0, 2 * (1 - Math.exp(-0.104 * (ffmc - 70)))) + 1.5 * (1 - Math.exp(-0.0201 * bui));
    if (k === "D1") return 1.5 * (1 - Math.exp(-0.0183 * bui));
    return GFL;
  }
  // ISI that would give this spread rate, for the slope-equivalent wind (FCFDG eq. 41, 43)
  function invert(k, rsf, scale) { var f = FUEL[k], r = 1 - Math.pow(rsf / (scale * f[0]), 1 / f[2]); return Math.log(r >= 0.01 ? r : 0.01) / -f[1]; }

  /* One cell: wind towards azimuth waz (radians), slope gs (%), uphill azimuth saz (radians).
     Returns head, back and flank spread (m/min), direction, surface fuel eaten and the crown fire threshold. */
  function behave(k, ffmc, bui, ws, waz, gs, saz) {
    var fF = ffm(ffmc), sf = gs >= 70 ? 10 : Math.exp(3.533 * Math.pow(gs / 100, 1.2)), wsx = ws * Math.sin(waz), wsy = ws * Math.cos(waz);
    if (gs > 0) {
      var isz = 0.208 * fF, isf;
      if (k === "M3") isf = PDF / 100 * invert("M3", curve("M3", isz) * sf, 1) + (1 - PDF / 100) * invert("D1", curve("D1", isz) * sf, 1);
      else isf = invert(k, rsi(k, isz) * sf, k === "O1A" ? CF : 1);
      var wse = Math.log(isf / (0.208 * fF)) / 0.05039;
      if (wse > 40) wse = isf < 0.999 * 2.496 * fF ? 28 - Math.log(1 - isf / (2.496 * fF)) / 0.0818 : 112.45;
      wsx += wse * Math.sin(saz); wsy += wse * Math.cos(saz);
    }
    var wsv = Math.sqrt(wsx * wsx + wsy * wsy);
    var isi = 0.208 * fF * (wsv >= 40 ? 12 * (1 - Math.exp(-0.0818 * (wsv - 28))) : Math.exp(0.05039 * wsv));
    var be = buiEffect(k, bui), head = Math.max(1e-6, rsi(k, isi) * be), back = Math.max(1e-6, rsi(k, 0.208 * fF * Math.exp(-0.05039 * wsv)) * be);
    var lb = k === "O1A" ? (wsv >= 1 ? 1.1 * Math.pow(wsv, 0.464) : 1) : 1 + 8.729 * Math.pow(1 - Math.exp(-0.030 * wsv), 2.155);
    var s = sfc(k, ffmc, bui), cbh = FUEL[k][5];
    var rso = cbh > 0 ? 0.001 * Math.pow(cbh, 1.5) * Math.pow(460 + 25.9 * FMC, 1.5) / (300 * s) : Infinity;
    return { ros: head, bros: back, fros: (head + back) / lb / 2, raz: Math.atan2(wsx, wsy), sfc: s, rso: rso, wsv: wsv, isi: isi };
  }
  // Spread at angle th from the head: the fire is an ellipse, half-length a, half-width F, started c0 behind its centre
  function rosTheta(R, B, F, th) {
    var a = (R + B) / 2, c0 = (R - B) / 2, c = Math.cos(th), s = Math.sin(th), q = c * c / (a * a) + s * s / (F * F), e = c0 * s / (a * F);
    return (c0 * c / (a * a) + Math.sqrt(Math.max(0, q - e * e))) / q;
  }
  function crown(ros, rso) { return ros > rso ? 1 - Math.exp(-0.23 * (ros - rso)) : 0; }
  function cfl(k) { return k === "M3" ? FUEL.M3[6] * PDF / 100 : FUEL[k][6]; }

  /* ------------------------------------------------------------- the land */
  function land(cover, height, elev) {   // three arrays, 128 x 128, row 0 = north
    var L = { cover: cover, height: height, elev: elev, slope: new Float64Array(NN), up: new Float64Array(NN), pine: new Float64Array(NN), vol: new Float64Array(NN), brood: new Float64Array(NN) };
    var r = rng32(SEED), G = 18, lat = [], i, x, y;
    for (i = 0; i < G * G; i++) lat.push(r());
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      i = y * N + x;
      var xa = Math.max(0, x - 1), xb = Math.min(N - 1, x + 1), ya = Math.max(0, y - 1), yb = Math.min(N - 1, y + 1);
      var gx = (elev[y * N + xb] - elev[y * N + xa]) / ((xb - xa) * CELL), gn = (elev[ya * N + x] - elev[yb * N + x]) / ((yb - ya) * CELL);
      L.slope[i] = 100 * Math.sqrt(gx * gx + gn * gn); L.up[i] = Math.atan2(gx, gn);
      var u = x / 8, v = y / 8, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
      var nz = (lat[iv * G + iu] * (1 - fu) + lat[iv * G + iu + 1] * fu) * (1 - fv) + (lat[(iv + 1) * G + iu] * (1 - fu) + lat[(iv + 1) * G + iu + 1] * fu) * fv;
      var h = height[i], south = Math.cos(L.up[i]) * Math.min(1, L.slope[i] / 30);    // uphill to the north = south-facing
      if (h < 4 || cover[i] < 0.1) { L.pine[i] = 0; continue; }
      var e = (elev[i] - 1550) / 300, sc = 1.5 - 0.9 * e * e + 0.8 * south + 5 * (nz - 0.5);
      L.pine[i] = h < 12 ? 0.85 : 1 / (1 + Math.exp(-1.5 * sc));
      L.vol[i] = 1.7 * cover[i] * Math.pow(h, 1.7) * HA;       // m3 in the cell
      L.brood[i] = h < 12 ? 0 : clamp((h - 8) / 14, 0, 1);     // bigger trees raise more beetles
    }
    var sb = 0, sv = 0;                      // scaled so the average over the susceptible pine is 1
    for (i = 0; i < NN; i++) if (L.brood[i] > 0) { sb += L.brood[i] * L.vol[i] * L.pine[i]; sv += L.vol[i] * L.pine[i]; }
    for (i = 0; i < NN; i++) L.brood[i] /= sb / sv;
    return L;
  }

  /* ------------------------------------------------------------- the beetle */
  function gauss(sd) { var r = Math.ceil(3 * sd), k = [], s = 0; for (var i = -r; i <= r; i++) { var v = Math.exp(-i * i / (2 * sd * sd)); k.push(v); s += v; } return k.map(function (v) { return v / s; }); }
  var KN = gauss(90 / CELL), KF = gauss(500 / CELL);
  function blur(a, k) {
    var r = (k.length - 1) / 2, t = new Float64Array(NN), o = new Float64Array(NN), x, y, j, v;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { v = a[y * N + x]; if (v) for (j = Math.max(-r, -x); j <= Math.min(r, N - 1 - x); j++) t[y * N + x + j] += v * k[j + r]; }
    for (y = 0; y < N; y++) for (j = Math.max(-r, -y); j <= Math.min(r, N - 1 - y); j++) { var w = k[j + r], p = y * N, q = (y + j) * N; for (x = 0; x < N; x++) o[q + x] += t[p + x] * w; }
    return o;
  }
  // m3 of pine attacked each year by beetles from outside, in ordinary years and in the one year in five with a mass flight; size of each starting patch
  var ARRIVE = 60, FLIGHT = 600, START = 40, FLIGHT_DETECT = 0.67;   // crews find about a third fewer attacked trees after a mass flight
  var HOSTS = 0.8;                       // share of the tall pine volume beetles can take; smaller and better defended trees survive
  function yearFactors() { var r = rng32(SEED + 7), f = [1], fly = [false]; for (var t = 1; t <= YEARS; t++) { var z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); f.push(Math.exp(0.25 * z)); } for (t = 1; t <= YEARS; t++) fly.push(r() < 0.2); return { grow: f, fly: fly }; }

  /* o: {lambda, detect, capacity}; detect 0 = no action.
     Returns live pine, and per year the volume killed and still standing (dead[t]) and the volume felled. */
  function beetle(L, o) {
    var live = new Float64Array(NN), S0 = new Float64Array(NN), i, t, tot = 0, yf = yearFactors(), r = rng32(SEED + 3), best = [];
    for (i = 0; i < NN; i++) { S0[i] = L.brood[i] > 0 ? HOSTS * L.vol[i] * L.pine[i] : 0; live[i] = S0[i]; tot += S0[i]; }
    var att = new Float64Array(NN);
    while (best.length < 4) {             // four starting patches in good pine, at least 900 m apart
      i = Math.floor(r() * NN);
      if (L.height[i] < 17 || S0[i] < 20) continue;
      var ok = best.every(function (b) { var dx = b % N - i % N, dy = Math.floor(b / N) - Math.floor(i / N); return dx * dx + dy * dy > 625; });
      if (ok) best.push(i);
    }
    best.forEach(function (b) { var v = Math.min(START, live[b] * 0.8); att[b] += v; live[b] -= v; });
    var out = { live: [Float32Array.from(live)], dead: [new Float32Array(NN)], killed: [0], felled: [0], total: tot, seeds: best, S0: S0 };
    for (i = 0; i < NN; i++) out.killed[0] += att[i];
    for (t = 1; t <= YEARS; t++) {
      var sum = 0; for (i = 0; i < NN; i++) sum += att[i];
      var d = o.detect ? Math.min(o.detect * (yf.fly[t - 1] ? FLIGHT_DETECT : 1), o.capacity / Math.max(sum, 1e-9)) : 0;
      var src = new Float64Array(NN), stand = new Float32Array(NN), sl = 0;
      for (i = 0; i < NN; i++) { stand[i] = att[i] * (1 - d); src[i] = stand[i] * L.brood[i] * o.lambda * yf.grow[t]; sl += live[i]; }
      out.dead[t - 1] = stand; out.felled.push(sum * d);
      var a = blur(src, KN), b = blur(src, KF), k = 0;
      for (i = 0; i < NN; i++) {
        att[i] = 0; if (live[i] <= 1e-6) continue;
        var pr = 0.8 * a[i] + 0.2 * b[i] + (yf.fly[t] ? FLIGHT : ARRIVE) * live[i] / sl;
        att[i] = live[i] * (1 - Math.exp(-pr / live[i])); live[i] -= att[i]; k += att[i];
      }
      out.killed.push(k); out.live.push(Float32Array.from(live)); out.dead.push(Float32Array.from(att));
    }
    return out;
  }

  /* ------------------------------------------------------------- fuels */
  // B.C. fuel typing for beetle-killed pine (Table 1), for the share of the stand that is dead
  function beetleFuel(dead, young, dense, base) {
    if (dead < 0.25) return base;
    if (young) return dead > 0.5 ? "M3" : "C2";
    return dead > 0.5 ? "C2" : (dense ? "C2" : "C3");
  }
  function baseFuel(L, i) {
    var h = L.height[i], c = L.cover[i];
    if (c < 0.1) return "O1A";
    if (h < 4) return "D1";
    if (c < 0.26) return "C7";
    if (h >= 12 && L.pine[i] < 0.35 && L.elev[i] < 1700 && c > 0.6) return "C2";      // dense mid-elevation spruce
    return "C3";
  }
  function fuels(L, B, year, treated) {
    var f = new Array(NN), i, t;
    for (i = 0; i < NN; i++) {
      var base = baseFuel(L, i);
      if (treated && treated[i] && treated[i] <= year) { f[i] = base === "O1A" || base === "D1" ? base : "C7"; continue; }
      if (B.S0[i] <= 0) { f[i] = base; continue; }
      var rec = 0, old = 0;
      for (t = 0; t <= year; t++) if (B.dead[t][i]) { if (year - t <= 5) rec += B.dead[t][i]; else old += B.dead[t][i]; }
      var all = L.vol[i], dead = (rec + old) / all;
      f[i] = beetleFuel(dead, rec >= old, L.cover[i] > 0.6, base);
    }
    return f;
  }

  /* ------------------------------------------------------------- fire growth */
  var NB = [];
  (function () { for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var a = Math.abs(dx), b = Math.abs(dy); if ((a + b) && (Math.max(a, b) === 1 || a + b === 3)) NB.push([dx, dy, Math.sqrt(dx * dx + dy * dy) * CELL, Math.atan2(dx, -dy)]); } })();

  /* w: {ffmc, bui, ws, wd (degrees the wind blows from)}; returns arrival minutes, spread rate and intensity on arrival */
  var HOLD = 4000;                       // kW/m: above this, crews, machines and aircraft can't hold a line
  function burn(L, f, ign, w, minutes, line) {   // line: cells of finished fuel breaks, or null
    var arr = new Float32Array(NN).fill(Infinity), hfi = new Float32Array(NN), tfc = new Float32Array(NN), cfb = new Float32Array(NN), done = new Uint8Array(NN);
    var waz = (w.wd + 180) * RAD, cache = new Array(NN), T = new Float64Array(NN).fill(Infinity), dir = new Float64Array(NN).fill(NaN);
    function cell(i) { return cache[i] || (cache[i] = behave(f[i], w.ffmc, w.bui, w.ws, waz, L.slope[i], L.up[i])); }
    var hk = [], hv = [];                 // binary heap: time, cell
    function push(t, i) { var c = hk.length; hk.push(t); hv.push(i); while (c > 0) { var p = (c - 1) >> 1; if (hk[p] < t || (hk[p] === t && hv[p] <= i)) break; hk[c] = hk[p]; hv[c] = hv[p]; c = p; } hk[c] = t; hv[c] = i; }
    function pop() {
      var i = hv[0], t = hk.pop(), v = hv.pop(), n = hk.length, c = 0;
      if (n) { for (;;) { var a = 2 * c + 1; if (a >= n) break; if (a + 1 < n && (hk[a + 1] < hk[a] || (hk[a + 1] === hk[a] && hv[a + 1] < hv[a]))) a++; if (t < hk[a] || (t === hk[a] && v <= hv[a])) break; hk[c] = hk[a]; hv[c] = hv[a]; c = a; } hk[c] = t; hv[c] = v; }
      return i;
    }
    T[ign] = 0; push(0, ign); var cells = 0;
    while (hk.length) {
      var i = pop(); if (done[i]) continue; done[i] = 1; if (T[i] > minutes) break;
      var b = cell(i), x = i % N, y = (i - x) / N;
      var r = isNaN(dir[i]) ? b.ros : rosTheta(b.ros, b.bros, b.fros, dir[i] - b.raz);
      cfb[i] = crown(r, b.rso); tfc[i] = b.sfc + cfb[i] * cfl(f[i]); hfi[i] = 300 * tfc[i] * r;
      if (line && line[i] && i !== ign && hfi[i] < HOLD) { hfi[i] = 0; tfc[i] = 0; cfb[i] = 0; continue; }   // stopped at the break
      arr[i] = T[i]; cells++;
      for (var n = 0; n < 16; n++) {
        var q = NB[n], nx = x + q[0], ny = y + q[1]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        var j = ny * N + nx; if (done[j]) continue;
        var c = cell(j), t2 = T[i] + q[2] / 2 / rosTheta(b.ros, b.bros, b.fros, q[3] - b.raz) + q[2] / 2 / rosTheta(c.ros, c.bros, c.fros, q[3] - c.raz);
        if (t2 < T[j]) { T[j] = t2; dir[j] = q[3]; push(t2, j); }
      }
    }
    return { arr: arr, hfi: hfi, tfc: tfc, cfb: cfb, cells: cells };
  }
  function killShare(hfi) { return 1 - Math.exp(-hfi / 1500); }   // share of live volume a fire of this intensity kills

  // What one fire takes: hectares, live timber (m3), hectares needing replanting, tonnes of CO2
  function toll(L, B, year, F) {
    var o = { ha: F.cells * HA, m3: 0, plant: 0, co2: 0 };
    for (var i = 0; i < NN; i++) if (F.arr[i] < Infinity) {
      var other = L.vol[i] - B.S0[i], m = killShare(F.hfi[i]);
      o.m3 += (other + B.live[year][i]) * m; if (m > 0.5 && L.vol[i] > 0) o.plant += HA;
      o.co2 += F.tfc[i] * 10 * 0.5 * 44 / 12 * HA;
    }
    return o;
  }

  /* ------------------------------------------------------------- fuel breaks */
  /* Thinned strips about 130 m wide, evenly spaced, set square to the prevailing south-west wind. Built in years 1 to 3.
     Returns the year each cell is treated (0 = never). Grass and shrub inside a strip are part of the line but cost nothing to thin. */
  function fuelBreaks(L, count) {
    var out = new Uint8Array(NN);
    for (var k = 0; k < count; k++) {
      var s = Math.round(-N + 2 * N * (k + 1) / (count + 1)), yr = 1 + Math.floor(3 * k / count);
      for (var y = 0; y < N; y++) for (var x = Math.max(0, s + y - 2); x <= Math.min(N - 1, s + y + 2); x++) out[y * N + x] = yr;
    }
    return out;
  }

  /* ------------------------------------------------------------- the test fires */
  var WX = { high: [89, 70, 14], veryhigh: [91.5, 90, 19], extreme: [94, 120, 26] };   // FFMC, BUI, wind (km/h)
  function samples(L, wx, per) {
    var r = rng32(SEED + 11), out = [], b = WX[wx];
    for (var y = 1; y <= YEARS; y++) for (var k = 0; k < per; k++) {
      var g = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), g2 = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
      out.push({ year: y, ign: Math.floor(r() * NN), ffmc: clamp(b[0] + 1.2 * g, 84, 97), bui: b[1], ws: b[2] * Math.exp(0.25 * g2), wd: (225 + 70 * (r() - 0.5) * 2 + 360) % 360, min: 60 * (3 + 5 * r()) });
    }
    return out;
  }
  function lineAt(treated, year) { return treated ? treated.map(function (v) { return v && v <= year ? 1 : 0; }) : null; }
  function testFires(L, B, treated, sam, tick) {
    var cache = {}, res = [];
    sam.forEach(function (s, n) {
      var f = cache[s.year] || (cache[s.year] = fuels(L, B, s.year, treated)), F = burn(L, f, s.ign, s, s.min, lineAt(treated, s.year));
      var t = toll(L, B, s.year, F); t.year = s.year; res.push(t); if (tick) tick(n);
    });
    return res;
  }

  /* The four strategies, on the same land, beetle years and test fires.
     o: {lambda, detect, capacity, breaks, wx, per} */
  var PLANS = ["none", "beetle", "fuel", "both"];
  function run(L, o, tick) {
    var A = beetle(L, { lambda: o.lambda, detect: 0 }), P = beetle(L, { lambda: o.lambda, detect: o.detect, capacity: o.capacity });
    var sam = samples(L, o.wx, o.per), F = {}, tr = fuelBreaks(L, o.breaks);
    F.none = testFires(L, A, null, sam, tick);
    F.beetle = testFires(L, P, null, sam, tick);
    F.fuel = testFires(L, A, tr, sam, tick);
    F.both = testFires(L, P, tr, sam, tick);
    return { A: A, P: P, treated: tr, fires: F };
  }

  /* Costs in today's dollars. c: {price, survey, fell, thin, keep, fight, plant, other, disc, chance}.
     other = homes, drinking water, roads and power lines, per hectare burned. perFire is the cost if one fire started every year; times the yearly chance it is the expected fire cost. */
  function costs(L, R, c) {
    var dc = function (t) { return Math.pow(1 + c.disc, -t); }, i, t, th = [0, 0, 0, 0], ha = 0, out = {};
    for (i = 0; i < NN; i++) { if (R.A.S0[i] > 0) ha += HA; if (R.treated[i] && L.height[i] >= 4 && L.cover[i] >= 0.1) th[R.treated[i]] += HA; }
    PLANS.forEach(function (p) {
      var B = p === "none" || p === "fuel" ? R.A : R.P, o = { crews: 0, thinning: 0, beetle: 0, timber: 0, fight: 0, plant: 0, other: 0, haDisc: 0, beetleM3: 0, fireM3: 0, fireHa: 0, co2: 0 };
      for (t = 0; t <= YEARS; t++) { o.beetle += B.killed[t] * c.price * dc(t); o.beetleM3 += B.killed[t]; }
      if (B === R.P) for (t = 1; t <= YEARS; t++) o.crews += (c.survey * ha + B.felled[t] * c.fell) * dc(t);
      if (p === "fuel" || p === "both") for (t = 1; t <= 3; t++) o.thinning += th[t] * (c.thin * dc(t) + c.keep * dc(t + 10));
      var f = R.fires[p], n = f.length / YEARS;
      f.forEach(function (q) { var w = c.chance / n, d = dc(q.year) * w; o.timber += q.m3 * c.price * d; o.fight += q.ha * c.fight * d; o.plant += q.plant * c.plant * d; o.other += q.ha * c.other * d; o.haDisc += q.ha * d; o.fireM3 += q.m3 * w; o.fireHa += q.ha * w; o.co2 += q.co2 * w; });
      o.fire = o.timber + o.fight + o.plant + o.other; o.perFire = o.fire / c.chance; o.fixed = o.crews + o.thinning + o.beetle; o.total = o.fixed + o.fire;
      out[p] = o;
    });
    out.thinHa = th[1] + th[2] + th[3]; out.pineHa = ha;
    // yearly fire chance at which plan q costs the same as plan p
    out.breakEven = function (p, q) { var save = out[p].perFire - out[q].perFire, gap = out[q].fixed - out[p].fixed; return save > 0 ? Math.max(0, gap / save) : Infinity; };
    // value per hectare burned, beyond timber and firefighting, at which plan q costs the same as plan p
    out.breakValue = function (p, q) { var a = out[p], b = out[q], ha = a.haDisc - b.haDisc, gap = (b.total - b.other) - (a.total - a.other); return ha > 0 ? Math.max(0, gap / ha) : Infinity; };
    return out;
  }

  /* Possible 20-year futures: each year a fire starts with the yearly chance, drawn from that year's test fires.
     Every plan meets the same draws. Returns sorted total costs. */
  function futures(R, C, c, n) {
    var r = rng32(SEED + 21), per = R.fires.none.length / YEARS, out = {}, k, t;
    PLANS.forEach(function (p) { out[p] = []; });
    for (k = 0; k < n; k++) {
      var x = PLANS.map(function (p) { return C[p].fixed; });
      for (t = 1; t <= YEARS; t++) if (r() < c.chance) {
        var q = (t - 1) * per + Math.floor(r() * per), d = Math.pow(1 + c.disc, -t);
        PLANS.forEach(function (p, z) { var f = R.fires[p][q]; x[z] += (f.m3 * c.price + f.ha * (c.fight + c.other) + f.plant * c.plant) * d; });
      }
      PLANS.forEach(function (p, z) { out[p].push(x[z]); });
    }
    PLANS.forEach(function (p) { out[p].sort(function (a, b) { return a - b; }); });
    return out;
  }

  scope.FSLRisk = { PLANS: PLANS, N: N, CELL: CELL, HA: HA, YEARS: YEARS, WX: WX, land: land, beetle: beetle, fuels: fuels, fuelBreaks: fuelBreaks, lineAt: lineAt, burn: burn, toll: toll, run: run, costs: costs, futures: futures, samples: samples, behave: behave, rosTheta: rosTheta, crown: crown, cfl: cfl, sfc: sfc, killShare: killShare };

  if (typeof document === "undefined") {          // in the worker
    var land0 = null;
    scope.onmessage = function (e) {
      var m = e.data; if (m.land) land0 = land(m.land[0], m.land[1], m.land[2]);
      var t0 = 0; scope.postMessage({ id: m.id, res: run(land0, m.opts, function () { if (++t0 % 12 === 0) scope.postMessage({ id: m.id, tick: t0 }); }) });
    };
  }
})(typeof window === "undefined" ? self : window);
