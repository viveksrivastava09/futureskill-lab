/* ==========================================================================
   FutureSkill Lab: the harvest twin (page: /digital-twin/, section #harvest)
   A synthetic 26,940 ha management unit run forward 100 years under two
   plans with the same fires and the same beetle outbreaks, so differences
   come from the plans. Growth: Chapman-Richards. Harvest: area control,
   oldest first. Fire: stand-replacing, scaled to the chosen fire cycle.
   Every number is illustrative; see "How the model works" on the page.
   tools/twin_ref.py is the reference implementation this file must match.
   ========================================================================== */
(function () {
  "use strict";
  var root = document.getElementById("harvest");
  if (!root) return;

  /* ---------------- model ---------------- */
  var W = 48, H = 30, N = W * H, CELL_HA = 20, SEED = 20261014, YEARS = 100;
  var A = [260, 380, 480], K = 0.028, C = 3.2, HM = [20, 27, 33];
  var NAT_DELAY = 6, PLANT_DELAY = 1;
  var B_START = 10, B_LEN = 10, B_P = 0.12, B_AGE = 60;   // outbreaks of 10 years; dist.beetle is the years between starts (0 = none, 1000 = only one)
  var SALV_WIN = 5, SALV_REC = 0.7;
  var FIRE_MEAN = 10, FIRE_SPREAD = 0.8, FIRE_MAXN = 200;
  var C_PER_M3 = 0.4 * 1.3 * 0.5;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function vol(a, s) { return a <= 0 ? 0 : A[s] * Math.pow(1 - Math.exp(-K * a), C); }
  function height(a, s) { return a <= 0 ? 0 : HM[s] * Math.pow(1 - Math.exp(-0.035 * a), 1.25); }

  function landscape() {
    var rng = mulberry32(SEED), x, y, i, k;
    var water = new Uint8Array(N), site = new Uint8Array(N), age = new Int16Array(N), pine = new Uint8Array(N);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (Math.pow((x - 35) / 6.0, 2) + Math.pow((y - 9) / 3.4, 2) <= 1) water[y * W + x] = 1;
    }
    for (x = 0; x < 30; x++) { y = 18 + Math.floor(3 * Math.sin(x / 4.5) + 0.5); water[y * W + x] = 1; }
    var ph = [rng() * 2 * Math.PI, rng() * 2 * Math.PI, rng() * 2 * Math.PI];
    var s = new Float64Array(N);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      s[y * W + x] = Math.cos(0.21 * x + 0.13 * y + ph[0]) + Math.cos(-0.11 * x + 0.27 * y + ph[1]) + 0.6 * Math.cos(0.37 * x - 0.05 * y + ph[2]);
    }
    var forest = [];
    for (i = 0; i < N; i++) if (!water[i]) forest.push(i);
    var sv = forest.map(function (j) { return s[j]; }).sort(function (a, b) { return a - b; });
    var t1 = sv[Math.floor(0.25 * forest.length)], t2 = sv[Math.floor(0.75 * forest.length)];
    for (i = 0; i < N; i++) site[i] = s[i] < t1 ? 0 : (s[i] >= t2 ? 2 : 1);
    var seeds = [];
    for (k = 0; k < 72; k++) {
      var px = rng() * W, py = rng() * H, young = rng() < 0.18, r = rng();
      var a = young ? Math.floor(r * 20) : 30 + Math.floor(r * 130), pn = rng() < 0.62;
      seeds.push([px, py, a, pn]);
    }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x;
      var j = rng(), best = 0, bd = 1e18;
      for (k = 0; k < seeds.length; k++) {
        var d = Math.pow(x + 0.5 - seeds[k][0], 2) + Math.pow(y + 0.5 - seeds[k][1], 2);
        if (d < bd) { bd = d; best = k; }
      }
      age[i] = seeds[best][2] + Math.floor(j * 5);
      pine[i] = seeds[best][3] ? 1 : 0;
    }
    return { water: water, site: site, age: age, pine: pine, forest: forest };
  }

  function fireYear(L, y, cycle) {
    var forest = L.forest, water = L.water, nf = forest.length;
    var rf = mulberry32((SEED + y * 1013904223) >>> 0);
    var lam = nf / cycle, Lx = Math.exp(-lam), k = 0, p = 1;
    do { k++; p *= rf(); } while (p > Lx);
    var target = k - 1, burned = new Uint8Array(N), out = [], fires = 0;
    while (out.length < target && fires < FIRE_MAXN) {
      fires++;
      var size = 1 + Math.floor(-Math.log(1 - rf()) * (FIRE_MEAN - 1));
      size = Math.min(size, 150, target - out.length);
      var ign = forest[Math.floor(rf() * nf)];
      if (burned[ign]) continue;
      var inq = new Uint8Array(N), q = [ign], head = 0, cnt = 0;
      inq[ign] = 1;
      while (head < q.length && cnt < size) {
        var i = q[head++];
        if (burned[i]) continue;
        burned[i] = 1; out.push(i); cnt++;
        var x = i % W, yy = Math.floor(i / W);
        var nb = [[x, yy - 1], [x + 1, yy], [x, yy + 1], [x - 1, yy]];
        for (var n = 0; n < 4; n++) {
          var nx = nb[n][0], ny = nb[n][1];
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
            var j = ny * W + nx;
            if (!water[j] && !burned[j] && !inq[j] && rf() < FIRE_SPREAD) { q.push(j); inq[j] = 1; }
          }
        }
      }
    }
    return out;
  }

  function simulate(L, plan, dist, fires) {
    var delay = plan.regen === "plant" ? PLANT_DELAY : NAT_DELAY;
    var forest = L.forest, site = L.site, pine = L.pine, nf = forest.length;
    var age = Int16Array.from(L.age), dead = new Float64Array(N), deadY = new Int16Array(N);
    var ev = new Uint8Array(N), evY = new Int16Array(N);
    var Q = Math.floor(nf / plan.rot + 0.5);
    var rec = { stock: [], harvest: [0], harvestHa: [0], burnedHa: [0], beetleHa: [0], salvage: [0],
                age: [Int16Array.from(age)], ev: [Uint8Array.from(ev)], evY: [Int16Array.from(evY)], Q: Q };
    function stock() { var t = 0; for (var n = 0; n < nf; n++) t += vol(age[forest[n]], site[forest[n]]); return t * CELL_HA; }
    rec.stock.push(stock());
    for (var y = 1; y <= YEARS; y++) {
      var n, i;
      for (n = 0; n < nf; n++) age[forest[n]] += 1;
      var bh = 0, fl = fires ? fires[y] : [];
      for (n = 0; n < fl.length; n++) {
        i = fl[n]; age[i] = -NAT_DELAY; dead[i] = 0; ev[i] = 2; evY[i] = y; bh += CELL_HA;
      }
      var kh = 0;
      if (dist.beetle && y >= B_START && (y - B_START) % dist.beetle < B_LEN) {
        for (n = 0; n < nf; n++) {
          i = forest[n];
          if (pine[i] && age[i] >= B_AGE && mulberry32((SEED * 31 + i * 7919 + y * 104729) >>> 0)() < B_P) {
            dead[i] = vol(age[i], site[i]); deadY[i] = y; age[i] = -NAT_DELAY; ev[i] = 3; evY[i] = y; kh += CELL_HA;
          }
        }
      }
      var cnt = 0, hv = 0, sv = 0, cand;
      if (plan.salvage) {
        cand = forest.filter(function (j) { return dead[j] > 0 && y - deadY[j] <= SALV_WIN; })
          .sort(function (a, b) { return (deadY[a] - deadY[b]) || (a - b); });
        for (n = 0; n < cand.length && cnt < Q; n++) {
          i = cand[n];
          var v = dead[i] * SALV_REC * CELL_HA;
          hv += v; sv += v; dead[i] = 0; age[i] = -delay; ev[i] = 4; evY[i] = y; cnt++;
        }
      }
      cand = forest.filter(function (j) { return age[j] >= plan.rot; })
        .sort(function (a, b) { return (age[b] - age[a]) || (a - b); });
      for (n = 0; n < cand.length && cnt < Q; n++) {
        i = cand[n];
        hv += vol(age[i], site[i]) * CELL_HA; age[i] = -delay; ev[i] = 1; evY[i] = y; cnt++;
      }
      for (n = 0; n < nf; n++) { i = forest[n]; if (dead[i] > 0 && y - deadY[i] >= SALV_WIN) dead[i] = 0; }
      rec.stock.push(stock());
      rec.harvest.push(hv); rec.harvestHa.push(cnt * CELL_HA); rec.burnedHa.push(bh); rec.beetleHa.push(kh); rec.salvage.push(sv);
      rec.age.push(Int16Array.from(age)); rec.ev.push(Uint8Array.from(ev)); rec.evY.push(Int16Array.from(evY));
    }
    return rec;
  }

  var LAND = landscape(), fireCache = {};
  function firesFor(cycle) {
    if (!cycle) return null;
    if (!fireCache[cycle]) {
      var f = [null];
      for (var y = 1; y <= YEARS; y++) f.push(fireYear(LAND, y, cycle));
      fireCache[cycle] = f;
    }
    return fireCache[cycle];
  }
  function runModel(planA, planB, dist) {
    var f = firesFor(dist.fire);
    return { A: simulate(LAND, planA, dist, f), B: simulate(LAND, planB, dist, f) };
  }
  window.FSLTwin = { run: runModel, landscape: function () { return LAND; } };

  /* ---------------- page ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $("twCanvas"), wrap = $("twWrap");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var state = { show: "A", view: "3d", year: 15, hover: -1, sel: -1 };
  var res = null, timer = null;

  var RAMP = ["#f0f1e6", "#a9c98c", "#5a9159", "#1b4630"];
  var RAMP_LBL = ["0-20 years", "21-60 years", "61-100 years", "Over 100 years"];
  var WATER = "#7fa9c9";
  var EVC = { 1: "#3f7390", 2: "#1f2523", 3: "#a83a48", 4: "#3f7390" };
  var EVTXT = { 1: "Harvested", 2: "Burned", 3: "Killed by mountain pine beetle", 4: "Salvage harvested" };
  var fmt = function (v, d) { return v.toLocaleString("en-CA", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };

  function plan(p) {
    return { rot: +$("tw" + p + "Rot").value, regen: $("tw" + p + "Regen").value, salvage: $("tw" + p + "Salv").checked };
  }
  function dist() { return { fire: +$("twFire").value, beetle: +$("twBeetle").value }; }

  function ageClass(a) { return a <= 20 ? 0 : a <= 60 ? 1 : a <= 100 ? 2 : 3; }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  var patterns = {};
  function pattern(hex) {
    if (patterns[hex]) return patterns[hex];
    var c = document.createElement("canvas"); c.width = c.height = 6;
    var g = c.getContext("2d");
    g.fillStyle = hex; g.fillRect(0, 0, 6, 6);
    g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-1, 7); g.lineTo(7, -1); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(5, 7); g.lineTo(7, 5); g.stroke();
    patterns[hex] = ctx.createPattern(c, "repeat");
    return patterns[hex];
  }

  function cellInfo(i) {
    var R = res[state.show], y = state.year;
    var a = R.age[y][i], e = R.ev[y][i], ey = R.evY[y][i];
    var recent = e && y - ey < 5;
    return { water: !!LAND.water[i], age: a, ev: recent ? e : 0, anyEv: e, evY: ey, site: LAND.site[i], pine: LAND.pine[i] };
  }

  /* --- canvas drawing --- */
  var geo = null;
  function size() {
    var w = wrap.clientWidth, h = Math.round(Math.min(Math.max(w / 1.6, 200), 520));
    var dpr = window.devicePixelRatio || 1;
    canvas.style.height = h + "px";
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    patterns = {};
    geo = { w: w, h: h };
  }
  function iso() {
    var th = Math.min((geo.w - 16) / (W + H), (geo.h - 16) / ((W + H) / 2 + 33 * 0.11));
    var hs = th * 0.11, maxExt = 33 * hs;
    var ox = (geo.w - (W + H) * th) / 2 + H * th;
    var oy = (geo.h - ((W + H) * th / 2 + maxExt)) / 2 + maxExt;
    return { th: th, hs: hs, ox: ox, oy: oy };
  }
  function P(g, x, y, z) { return [g.ox + (x - y) * g.th, g.oy + (x + y) * g.th / 2 - z]; }
  function poly(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]); ctx.closePath(); }
  function topColor(c) {
    if (c.water) return WATER;
    if (c.ev) return null;
    return RAMP[ageClass(c.age)];
  }
  function zOf(c, g) { return (c.water || c.ev) ? 0 : height(c.age, c.site) * g.hs; }

  function draw() {
    if (!res) return;
    ctx.clearRect(0, 0, geo.w, geo.h);
    if (state.view === "map") {
      var cs = Math.min(geo.w / W, geo.h / H), ox = (geo.w - cs * W) / 2, oy = (geo.h - cs * H) / 2;
      for (var i = 0; i < N; i++) {
        var c = cellInfo(i), x = i % W, y = Math.floor(i / W);
        ctx.fillStyle = c.ev ? pattern(EVC[c.ev]) : topColor(c);
        ctx.fillRect(ox + x * cs, oy + y * cs, Math.ceil(cs) + 0.5, Math.ceil(cs) + 0.5);
      }
      [state.sel, state.hover].forEach(function (k, n) {
        if (k < 0) return;
        ctx.lineWidth = 2; ctx.strokeStyle = n ? "#1d2622" : "#ffffff";
        ctx.strokeRect(ox + (k % W) * cs + 1, oy + Math.floor(k / W) * cs + 1, cs - 2, cs - 2);
      });
      geo.map = { cs: cs, ox: ox, oy: oy };
      return;
    }
    var g = iso(); geo.iso = g;
    for (var s = 0; s <= W + H - 2; s++) {
      for (var xx = Math.max(0, s - (H - 1)); xx <= Math.min(W - 1, s); xx++) {
        var yy = s - xx, k = yy * W + xx, ci = cellInfo(k), z = zOf(ci, g);
        var T00 = P(g, xx, yy, z), T10 = P(g, xx + 1, yy, z), T11 = P(g, xx + 1, yy + 1, z), T01 = P(g, xx, yy + 1, z);
        var col = topColor(ci);
        if (z > 0.3) {
          var B10 = P(g, xx + 1, yy, 0), B11 = P(g, xx + 1, yy + 1, 0), B01 = P(g, xx, yy + 1, 0);
          ctx.fillStyle = shade(col, 0.66); poly([T10, T11, B11, B10]); ctx.fill();
          ctx.fillStyle = shade(col, 0.8); poly([T01, T11, B11, B01]); ctx.fill();
        }
        ctx.fillStyle = col || pattern(EVC[ci.ev]);
        poly([T00, T10, T11, T01]); ctx.fill();
        if (g.th >= 6) { ctx.strokeStyle = "rgba(29,38,34,.07)"; ctx.lineWidth = 0.6; ctx.stroke(); }
      }
    }
    [state.sel, state.hover].forEach(function (k, n) {
      if (k < 0) return;
      var x = k % W, y = Math.floor(k / W), z = zOf(cellInfo(k), g);
      poly([P(g, x, y, z), P(g, x + 1, y, z), P(g, x + 1, y + 1, z), P(g, x, y + 1, z)]);
      ctx.lineWidth = 2; ctx.strokeStyle = n ? "#1d2622" : "#ffffff"; ctx.stroke();
    });
  }

  function inPoly(px, py, pts) {
    var inside = false;
    for (var a = 0, b = pts.length - 1; a < pts.length; b = a++) {
      if ((pts[a][1] > py) !== (pts[b][1] > py) && px < (pts[b][0] - pts[a][0]) * (py - pts[a][1]) / (pts[b][1] - pts[a][1]) + pts[a][0]) inside = !inside;
    }
    return inside;
  }
  function pick(px, py) {
    if (state.view === "map") {
      var m = geo.map, x = Math.floor((px - m.ox) / m.cs), y = Math.floor((py - m.oy) / m.cs);
      return (x >= 0 && x < W && y >= 0 && y < H) ? y * W + x : -1;
    }
    var g = geo.iso;
    for (var s = W + H - 2; s >= 0; s--) {
      for (var xx = Math.min(W - 1, s); xx >= Math.max(0, s - (H - 1)); xx--) {
        var yy = s - xx, k = yy * W + xx, z = zOf(cellInfo(k), g);
        var pts = [P(g, xx, yy, z), P(g, xx + 1, yy, z), P(g, xx + 1, yy, 0), P(g, xx + 1, yy + 1, 0), P(g, xx, yy + 1, 0), P(g, xx, yy + 1, z)];
        if (inPoly(px, py, pts)) return k;
      }
    }
    return -1;
  }

  var readout = $("twRead");
  function describe(k) {
    if (k < 0) { readout.textContent = "Hover over or tap a stand to see it. With the keyboard, focus the view and use the arrow keys."; return; }
    var c = cellInfo(k), y = state.year;
    var parts = ["Stand " + (k + 1)];
    if (c.water) { readout.textContent = parts[0] + ": lake or creek, not forest."; return; }
    parts.push(c.pine ? "lodgepole pine" : "spruce and subalpine fir");
    parts.push(["poor", "medium", "good"][c.site] + " site");
    if (c.age <= 0) parts.push("regenerating");
    else parts.push("age " + c.age + ", " + fmt(vol(c.age, c.site)) + " m³/ha, " + fmt(height(c.age, c.site)) + " m tall");
    var t = parts.join(" · ");
    if (c.anyEv) t += ". " + EVTXT[c.anyEv] + " in year " + c.evY + ".";
    else t += ".";
    readout.textContent = "Year " + y + ", Plan " + state.show + ": " + t;
  }

  canvas.addEventListener("pointermove", function (e) {
    var r = canvas.getBoundingClientRect(), k = pick(e.clientX - r.left, e.clientY - r.top);
    if (k !== state.hover) { state.hover = k; draw(); describe(k >= 0 ? k : state.sel); }
  });
  canvas.addEventListener("pointerleave", function () { state.hover = -1; draw(); describe(state.sel); });
  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect(), k = pick(e.clientX - r.left, e.clientY - r.top);
    state.sel = k; draw(); describe(k);
  });
  canvas.addEventListener("keydown", function (e) {
    var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -W, ArrowDown: W }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    var k = state.sel < 0 ? Math.floor(H / 2) * W + Math.floor(W / 2) : state.sel;
    var nk = k + d;
    if ((d === -1 && k % W === 0) || (d === 1 && k % W === W - 1) || nk < 0 || nk >= N) nk = k;
    state.sel = nk; draw(); describe(nk);
  });

  /* --- charts --- */
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var a in attrs) e.setAttribute(a, attrs[a]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function nice(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  var tip = document.createElement("div");
  tip.className = "tip"; tip.setAttribute("role", "status"); document.body.appendChild(tip);
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.classList.add("on");
    var r = tip.getBoundingClientRect(), left = x + 14, top = y - r.height - 10;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top < 8) top = y + 16;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  function hideTip() { tip.classList.remove("on"); }

  function stockChart() {
    var box = $("twStock"); box.innerHTML = "";
    var w = box.clientWidth, h = box.clientHeight, m = { l: 34, r: 58, t: 10, b: 24 };
    if (w < 160 || h < 80) return;
    var a = res.A.stock.map(function (v) { return v / 1e6; }), b = res.B.stock.map(function (v) { return v / 1e6; });
    var ymax = nice(Math.max.apply(null, a.concat(b)) * 1.05);
    var X = function (t) { return m.l + t / YEARS * (w - m.l - m.r); }, Y = function (v) { return m.t + (1 - v / ymax) * (h - m.t - m.b); };
    var svg = el("svg", { viewBox: "0 0 " + w + " " + h, role: "img", "aria-label": "Growing stock by year for Plan A and Plan B" }, box);
    for (var k = 0; k <= 4; k++) {
      var v = ymax * k / 4;
      el("line", { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), "class": k ? "grid" : "zero" }, svg);
      el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", "class": "ax" }, svg).textContent = fmt(v, v % 1 ? 1 : 0);
    }
    for (var t = 0; t <= YEARS; t += 20) el("text", { x: X(t), y: h - 6, "text-anchor": "middle", "class": "ax" }, svg).textContent = t;
    el("line", { x1: X(state.year), x2: X(state.year), y1: m.t, y2: h - m.b, "class": "yr" }, svg);
    var path = function (arr) { return arr.map(function (v, t) { return (t ? "L" : "M") + X(t).toFixed(1) + " " + Y(v).toFixed(1); }).join(""); };
    el("path", { d: path(b), "class": "tw-ln-b" }, svg);
    el("path", { d: path(a), "class": "tw-ln-a" }, svg);
    var ya = Y(a[YEARS]), yb = Y(b[YEARS]);
    if (Math.abs(ya - yb) < 14) { var mid = (ya + yb) / 2; if (ya <= yb) { ya = mid - 7; yb = mid + 7; } else { ya = mid + 7; yb = mid - 7; } }
    el("text", { x: X(YEARS) + 6, y: ya + 4, "class": "end" }, svg).textContent = "Plan A";
    el("text", { x: X(YEARS) + 6, y: yb + 4, "class": "end muted" }, svg).textContent = "Plan B";
    var xh = el("line", { y1: m.t, y2: h - m.b, "class": "xh", visibility: "hidden" }, svg);
    var da = el("circle", { r: 4, "class": "tw-dot-a", visibility: "hidden" }, svg), db = el("circle", { r: 4, "class": "tw-dot-b", visibility: "hidden" }, svg);
    var hit = el("rect", { x: m.l, y: m.t, width: w - m.l - m.r, height: h - m.t - m.b, "class": "hit" }, svg);
    hit.addEventListener("pointermove", function (e) {
      var r = svg.getBoundingClientRect(), t = Math.round((e.clientX - r.left - m.l) / (w - m.l - m.r) * YEARS);
      t = Math.max(0, Math.min(YEARS, t));
      [xh, da, db].forEach(function (n) { n.setAttribute("visibility", "visible"); });
      xh.setAttribute("x1", X(t)); xh.setAttribute("x2", X(t));
      da.setAttribute("cx", X(t)); da.setAttribute("cy", Y(a[t])); db.setAttribute("cx", X(t)); db.setAttribute("cy", Y(b[t]));
      showTip("<b>Year " + t + "</b><span>Plan A: " + fmt(a[t], 2) + " million m³</span><br><span>Plan B: " + fmt(b[t], 2) + " million m³</span>", e.clientX, e.clientY);
    });
    hit.addEventListener("pointerleave", function () { [xh, da, db].forEach(function (n) { n.setAttribute("visibility", "hidden"); }); hideTip(); });
  }

  function decades(R) {
    var out = [];
    for (var d = 0; d < 10; d++) { var s = 0; for (var y = d * 10 + 1; y <= d * 10 + 10; y++) s += R.harvest[y]; out.push(s / 10 / 1000); }
    return out;
  }
  function harvestChart() {
    var box = $("twHarv"); box.innerHTML = "";
    var w = box.clientWidth, h = box.clientHeight, m = { l: 34, r: 8, t: 10, b: 24 };
    if (w < 160 || h < 80) return;
    var a = decades(res.A), b = decades(res.B);
    var ymax = nice(Math.max(1, Math.max.apply(null, a.concat(b))) * 1.05);
    var gw = (w - m.l - m.r) / 10, bw = Math.max(3, Math.min(16, (gw - 8) / 2));
    var Y = function (v) { return m.t + (1 - v / ymax) * (h - m.t - m.b); };
    var svg = el("svg", { viewBox: "0 0 " + w + " " + h, role: "img", "aria-label": "Average annual harvest by decade for Plan A and Plan B" }, box);
    for (var k = 0; k <= 4; k++) {
      var v = ymax * k / 4;
      el("line", { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), "class": k ? "grid" : "zero" }, svg);
      el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", "class": "ax" }, svg).textContent = fmt(v);
    }
    for (var d = 0; d < 10; d++) {
      var cx = m.l + gw * (d + 0.5);
      if (d % 2 === 0 || gw > 44) el("text", { x: cx, y: h - 6, "text-anchor": "middle", "class": "ax" }, svg).textContent = (d * 10 + 1) + "-" + (d * 10 + 10);
      [[a[d], "tw-bar-a", cx - bw - 1, "A"], [b[d], "tw-bar-b", cx + 1, "B"]].forEach(function (q) {
        var top = Y(q[0]), hh = Math.max(0, Y(0) - top);
        var r = el("rect", { x: q[2], y: top, width: bw, height: hh, rx: Math.min(2, bw / 4), "class": q[1] }, svg);
        var hitr = el("rect", { x: q[2] - 1, y: m.t, width: bw + 2, height: h - m.t - m.b, "class": "hit" }, svg);
        var label = "<b>Years " + (d * 10 + 1) + "-" + (d * 10 + 10) + "</b><span>Plan " + q[3] + ": " + fmt(q[0]) + " thousand m³ a year</span>";
        hitr.addEventListener("pointermove", function (e) { r.classList.add("is-hot"); showTip(label, e.clientX, e.clientY); });
        hitr.addEventListener("pointerleave", function () { r.classList.remove("is-hot"); hideTip(); });
      });
    }
  }

  function table() {
    var a = decades(res.A), b = decades(res.B), rows = [];
    for (var d = 0; d < 10; d++) {
      var y0 = d * 10 + 1, y1 = d * 10 + 10, burn = 0, ka = 0, kb = 0;
      for (var y = y0; y <= y1; y++) { burn += res.A.burnedHa[y]; ka += res.A.beetleHa[y]; kb += res.B.beetleHa[y]; }
      rows.push("<tr><td>" + y0 + "-" + y1 + "</td><td class=\"num\">" + fmt(a[d]) + "</td><td class=\"num\">" + fmt(b[d]) +
        "</td><td class=\"num\">" + fmt(res.A.stock[y1] / 1e6, 2) + "</td><td class=\"num\">" + fmt(res.B.stock[y1] / 1e6, 2) +
        "</td><td class=\"num\">" + fmt(burn) + "</td><td class=\"num\">" + fmt(ka) + "</td><td class=\"num\">" + fmt(kb) + "</td></tr>");
    }
    $("twTable").querySelector("tbody").innerHTML = rows.join("");
  }

  function sum(arr) { var s = 0; for (var k = 0; k < arr.length; k++) s += arr[k]; return s; }
  function stats() {
    var S = {};
    ["A", "B"].forEach(function (p) {
      var R = res[p];
      S[p] = { tot: sum(R.harvest) / 1e6, last: sum(R.harvest.slice(91)) / 10 / 1000, stock: R.stock[YEARS] / 1e6,
               carbon: R.stock[YEARS] * C_PER_M3 / 1e6, burn: sum(R.burnedHa), beetle: sum(R.beetleHa) };
    });
    var set = function (id, v) { $(id).textContent = v; };
    ["A", "B"].forEach(function (p) {
      set("twS" + p + "tot", fmt(S[p].tot, 2)); set("twS" + p + "last", fmt(S[p].last));
      set("twS" + p + "stock", fmt(S[p].stock, 2)); set("twS" + p + "carbon", fmt(S[p].carbon, 2));
      set("twS" + p + "burn", fmt(S[p].burn)); set("twS" + p + "beetle", fmt(S[p].beetle));
    });
    function cmp(bv, av, more, less, same) {
      var pct = (bv - av) / av * 100;
      if (Math.abs(pct) < 0.5) return same;
      return fmt(Math.abs(pct)) + "% " + (pct > 0 ? more : less);
    }
    var h = cmp(S.B.tot, S.A.tot, "more", "less", "about the same");
    var s = cmp(S.B.stock, S.A.stock, "more", "less", "about the same");
    $("twSum").textContent = "Plan B harvests " + h + " timber over 100 years than Plan A, and ends with " + s +
      " growing stock in year 100.";
    if (h === "about the same") $("twSum").textContent = "Plan B harvests about the same timber over 100 years as Plan A, and ends with " +
      s + (s === "about the same" ? " growing stock in year 100." : " growing stock in year 100 than Plan A.");
    else if (s === "about the same") $("twSum").textContent = "Plan B harvests " + h + " timber over 100 years than Plan A, and ends with about the same growing stock in year 100.";
  }

  function setYear(y) {
    state.year = y; $("twYear").value = y; $("twYearOut").textContent = "Year " + y;
    draw(); stockChart(); describe(state.sel);
  }
  function rerun() {
    res = runModel(plan("A"), plan("B"), dist());
    stats(); table(); draw(); stockChart(); harvestChart(); describe(state.sel);
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } $("twPlay").textContent = "Play 100 years"; $("twPlay").setAttribute("aria-pressed", "false"); }

  root.querySelectorAll("select, input[type=checkbox]").forEach(function (c) { c.addEventListener("change", function () { stop(); rerun(); }); });
  $("twYear").addEventListener("input", function () { stop(); setYear(+this.value); });
  $("twPlay").addEventListener("click", function () {
    if (timer) { stop(); return; }
    if (state.year >= YEARS) setYear(0);
    this.textContent = "Pause"; this.setAttribute("aria-pressed", "true");
    timer = setInterval(function () { if (state.year >= YEARS) { stop(); return; } setYear(state.year + 1); }, 110);
  });
  function seg(groupId, key) {
    var btns = $(groupId).querySelectorAll(".seg-btn");
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (x) { var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-checked", on ? "true" : "false"); });
        state[key] = b.getAttribute("data-v"); draw(); describe(state.sel);
      });
    });
  }
  seg("twShow", "show"); seg("twView", "view");

  var legend = $("twLegend");
  legend.innerHTML = RAMP.map(function (c, k) { return '<span class="lg-item"><i style="background:' + c + '"></i>' + RAMP_LBL[k] + "</span>"; }).join("") +
    '<span class="lg-item"><i class="tw-sw" style="--c:' + EVC[1] + '"></i>Harvested</span>' +
    '<span class="lg-item"><i class="tw-sw" style="--c:' + EVC[2] + '"></i>Burned</span>' +
    '<span class="lg-item"><i class="tw-sw" style="--c:' + EVC[3] + '"></i>Killed by beetle</span>' +
    '<span class="lg-item"><i style="background:' + WATER + '"></i>Water</span>';

  var lastW = 0;
  function layout() {
    var w = root.clientWidth;
    if (w === lastW || w < 200) return;
    lastW = w; size(); draw();
    if (res) { stockChart(); harvestChart(); }
  }
  if (window.ResizeObserver) new ResizeObserver(layout).observe(root);
  else window.addEventListener("resize", layout);
  lastW = root.clientWidth;
  size();
  rerun();
  setYear(state.year);
})();
