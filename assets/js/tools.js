/* ==========================================================================
   FutureSkill Lab: sector switch + forest and watershed demos
   1. Sector tabs (Forests · Watersheds · Agriculture) with #forests,
      #watersheds and #agriculture deep links
   2. Forest: time-series k-nearest-neighbour disturbance classifier
   3. Watershed: canopy change since 1986 + field watch list
   Needs agri.js first (window.FSL helpers). All data is synthetic and seeded,
   so every visitor sees the same landscape.
   ========================================================================== */
(function () {
  "use strict";
  var F = window.FSL;
  if (!F) return;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var esc = F.esc, clamp = F.clamp;
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /* ============================================================ SECTOR TABS */
  var secTabs = $$(".sector-switch [role=tab]");
  function selectSector(name, focus) {
    secTabs.forEach(function (x) {
      var on = x.getAttribute("data-sector") === name;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) x.focus();
    });
    F.hideTip();
  }
  secTabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectSector(t.getAttribute("data-sector")); });
    t.addEventListener("keydown", function (e) {
      var n = secTabs.length, j = null;
      if (e.key === "ArrowRight") j = (i + 1) % n;
      else if (e.key === "ArrowLeft") j = (i - 1 + n) % n;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = n - 1;
      if (j !== null) { e.preventDefault(); selectSector(secTabs[j].getAttribute("data-sector"), true); }
    });
  });
  function goSector(name, smooth) {
    var sw = $(".sector-switch");
    if (!sw || !document.getElementById(name)) return false;
    selectSector(name);
    var y = sw.getBoundingClientRect().top + (window.pageYOffset || 0) - 88;
    window.scrollTo({ top: y, behavior: smooth && !F.reduceMotion ? "smooth" : "auto" });
    return true;
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href="#forests"], a[href="#watersheds"], a[href="#agriculture"]');
    if (!a) return;
    var name = a.getAttribute("href").slice(1);
    if (goSector(name, true)) {
      e.preventDefault();
      if (history.replaceState) history.replaceState(null, "", "#" + name);
    }
  });
  if (/^#(forests|watersheds|agriculture)$/.test(location.hash)) {
    var startSector = location.hash.slice(1);
    selectSector(startSector);
    window.addEventListener("load", function () { goSector(startSector, false); });
  }

  // "Talk about your forest" style buttons pre-select the contact form topic
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-topic]");
    var sel = $("#fTopic");
    if (!b || !sel) return;
    var want = b.getAttribute("data-topic");
    for (var i = 0; i < sel.options.length; i++) if (sel.options[i].text === want) { sel.selectedIndex = i; break; }
  });

  // Keyboard for the grid maps: focus the map, arrows move a cursor, Enter chooses
  function gridNav(svg, api) {
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("focus", function () {
      var kb = true;
      try { kb = svg.matches(":focus-visible"); } catch (err) { kb = true; }
      if (kb && !api.cursor()) api.setCursor(api.start());
    });
    svg.addEventListener("blur", function () { if (api.cursor()) api.setCursor(null); });
    svg.addEventListener("keydown", function (e) {
      var d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
      var cur = api.cursor();
      if (d && cur) {
        e.preventDefault();
        for (var s = 1; s < 40; s++) {
          var c = cur.c + d[0] * s, r = cur.r + d[1] * s;
          if (c < 0 || r < 0 || c >= api.cols || r >= api.rows) return;
          var n = api.at(c, r);
          if (n) { api.setCursor(n); return; }
        }
      } else if ((e.key === "Enter" || e.key === " ") && cur) {
        e.preventDefault(); api.pick(cur);
      }
    });
  }
  function axisYears(s, X, H, P, years) {
    years.forEach(function (y) {
      s.push('<text class="ax" x="' + X(y).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + y + "</text>");
      s.push('<line class="tick" x1="' + X(y).toFixed(1) + '" x2="' + X(y).toFixed(1) + '" y1="' + (H - P.b) + '" y2="' + (H - P.b + 4) + '"/>');
    });
  }

  /* ============================================ 2. FOREST: DISTURBANCE kNN */
  (function forest() {
    var svg = $("#knnMap");
    if (!svg) return;
    var Y0 = 1990, N = 36, COLS = 16, ROWS = 10, CS = 26;
    var ROWL = "ABCDEFGHIJ";
    // Three categorical hues (validated, all pairs) + neutral gray for "no disturbance"
    var CLS = {
      beetle: { name: "Bark beetle", col: "#d08c2c" },
      fire: { name: "Wildfire", col: "#9c3a26" },
      harvest: { name: "Harvest", col: "#3a7aa3" },
      stable: { name: "No disturbance", col: "#c9cec4", line: "#7b857e" }
    };
    var ORDER = ["beetle", "fire", "harvest", "stable"];
    var NOISE = [{ sd: 0.015, cloud: 0 }, { sd: 0.04, cloud: 0.06 }, { sd: 0.07, cloud: 0.16 }];
    var BAND = 3; // dynamic time warping may shift timing by up to 3 years

    // A disturbance's shape in Normalized Burn Ratio (NBR) over time:
    // fire = deepest drop, fast early recovery that slows; harvest = deep drop,
    // steady regrowth; bark beetle = gradual decline over a few years as trees die.
    function params(cls, r, t0) {
      return {
        cls: cls, t0: t0,
        base: 0.5 + r() * 0.06, trend: (r() - 0.5) * 0.002,
        mag: cls === "fire" ? 0.64 + r() * 0.14 : cls === "harvest" ? 0.4 + r() * 0.1 : cls === "beetle" ? 0.15 + r() * 0.1 : 0,
        rec: cls === "fire" ? 6 + r() * 4 : cls === "harvest" ? 12 + r() * 5 : 0,
        dur: 3 + Math.floor(r() * 3)
      };
    }
    // Dynamic time warping distance with a Sakoe-Chiba band
    var DTW = new Float64Array((N + 1) * (N + 1));
    function dtw(a, b) {
      var i, j, W1 = N + 1;
      for (i = 0; i < DTW.length; i++) DTW[i] = Infinity;
      DTW[0] = 0;
      for (i = 1; i <= N; i++) {
        for (j = Math.max(1, i - BAND); j <= Math.min(N, i + BAND); j++) {
          var e = a[i - 1] - b[j - 1];
          DTW[i * W1 + j] = e * e + Math.min(DTW[(i - 1) * W1 + j], DTW[i * W1 + j - 1], DTW[(i - 1) * W1 + j - 1]);
        }
      }
      return Math.sqrt(DTW[N * W1 + N]);
    }
    // Start year read from the stand's own record: the sharpest one-year drop for
    // fire and harvest, the steepest three-year decline for bark beetle
    function onset(s, cls) {
      if (cls === "stable") return null;
      var w = cls === "beetle" ? 3 : 1, best = -1e9, bt = null;
      for (var t = 1; t + w - 1 < N; t++) {
        var drop = s[t - 1] - s[t + w - 1];
        if (drop > best) { best = drop; bt = t; }
      }
      return bt;
    }
    function series(p, r, lvl) {
      var nz = NOISE[lvl], out = [];
      for (var t = 0; t < N; t++) {
        var v = p.base + p.trend * t, dt = t - p.t0;
        if (dt >= 0) {
          if (p.cls === "fire") v -= p.mag * Math.exp(-dt / p.rec);
          else if (p.cls === "harvest") v -= p.mag * Math.max(0, 1 - dt / p.rec);
          else if (p.cls === "beetle") v -= p.mag * Math.min(1, (dt + 1) / p.dur) - Math.min(p.mag * 0.6, Math.max(0, dt - p.dur) * 0.005);
        }
        v += gauss(r) * nz.sd;
        if (nz.cloud && r() < nz.cloud) v -= 0.2 + r() * 0.25; // residual cloud or smoke
        out.push(v);
      }
      return out;
    }

    // Reference library: stands whose cause is known (30 per class, clean imagery),
    // with start years spread evenly across 1992-2020
    var refs = [], rr = rng(4242);
    ORDER.forEach(function (cls) {
      for (var i = 0; i < 30; i++) {
        var t0 = cls === "stable" ? 99 : 2 + Math.round(i * 28 / 29);
        refs.push({ cls: cls, t0: t0, s: series(params(cls, rr, t0), rng(9000 + refs.length), 0) });
      }
    });

    // The synthetic landscape: one fire, a spreading beetle outbreak, four cutblocks
    var HB = [{ c0: 1, c1: 3, r0: 6, r1: 8, y: 1996 }, { c0: 6, c1: 8, r0: 7, r1: 9, y: 2001 }, { c0: 12, c1: 14, r0: 7, r1: 8, y: 2012 }, { c0: 9, c1: 10, r0: 0, r1: 1, y: 2018 }];
    var lr = rng(1986), cells = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var cls = "stable", t0 = 99, sevr = 0;
        var df = Math.pow((c - 3.5) / 2.8, 2) + Math.pow((r - 3) / 2.6, 2) + (lr() - 0.5) * 0.3;
        var db = Math.sqrt(Math.pow(c - 12, 2) + Math.pow(r - 3, 2));
        var pb = lr();
        if (df <= 1) { cls = "fire"; t0 = 2003 - Y0; sevr = 1 - Math.max(0, Math.min(1, df)); }
        else if (db <= 4.2 && pb < 1 - db / 4.2 * 0.5) { cls = "beetle"; t0 = 2005 - Y0 + Math.round(db); }
        for (var b = 0; b < HB.length; b++) {
          var h = HB[b];
          if (c >= h.c0 && c <= h.c1 && r >= h.r0 && r <= h.r1) { cls = "harvest"; t0 = h.y - Y0; }
        }
        var p = params(cls, lr, t0);
        if (cls === "fire") p.mag = 0.6 + 0.18 * sevr; // burns less severely at the edges
        cells.push({ id: ROWL[r] + (c + 1), c: c, r: r, cls: cls, t0: t0, p: p });
      }
    }
    var at = {}; cells.forEach(function (x, i) { x.i = i; at[x.c + "," + x.r] = x; });

    var k = 5, lvl = 0, view = "pred", selected = null, cursor = null;

    function computeAll() {
      cells.forEach(function (cell) {
        cell.s = series(cell.p, rng(31337 + cell.i * 7919 + lvl * 104729), lvl);
        var d = refs.map(function (ref, j) { return { j: j, d: dtw(cell.s, ref.s) }; });
        d.sort(function (a, b2) { return a.d - b2.d; });
        cell.nn = d.slice(0, 9);
      });
      classifyAll();
    }
    function classifyAll() {
      cells.forEach(function (cell) {
        var votes = {}, nn = cell.nn.slice(0, k), max = 0, best = null, i;
        nn.forEach(function (n) { var cl = refs[n.j].cls; votes[cl] = (votes[cl] || 0) + 1; if (votes[cl] > max) max = votes[cl]; });
        // ties go to the class of the nearest neighbour among the tied classes
        for (i = 0; i < nn.length; i++) { if (votes[refs[nn[i].j].cls] === max) { best = refs[nn[i].j].cls; break; } }
        cell.pred = best; cell.votes = votes; cell.predT0 = onset(cell.s, best);
      });
    }

    var W = COLS * CS, H = ROWS * CS;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    function fill(cell) {
      if (view === "truth") return CLS[cell.cls].col;
      if (view === "err") return cell.pred === cell.cls ? "#e4e2db" : "#a8382a";
      return CLS[cell.pred].col;
    }
    function render() {
      var s = [];
      cells.forEach(function (cell) {
        var x = cell.c * CS + 1, y = cell.r * CS + 1, sz = CS - 2;
        s.push('<rect class="gc" data-i="' + cell.i + '" x="' + x + '" y="' + y + '" width="' + sz + '" height="' + sz + '" rx="3" fill="' + fill(cell) + '"/>');
        if (view === "err" && cell.pred !== cell.cls) {
          var m = 8;
          s.push('<path class="gx" d="M' + (x + m) + " " + (y + m) + "L" + (x + sz - m) + " " + (y + sz - m) + "M" + (x + sz - m) + " " + (y + m) + "L" + (x + m) + " " + (y + sz - m) + '"/>');
        }
      });
      if (cursor) s.push('<rect class="gcur" x="' + (cursor.c * CS) + '" y="' + (cursor.r * CS) + '" width="' + CS + '" height="' + CS + '" rx="4"/>');
      if (selected) s.push('<rect class="gsel" x="' + (selected.c * CS - 0.5) + '" y="' + (selected.r * CS - 0.5) + '" width="' + (CS + 1) + '" height="' + (CS + 1) + '" rx="4"/>');
      svg.innerHTML = s.join("");
    }
    function legend() {
      var html;
      if (view === "err") {
        var wrong = cells.filter(function (x) { return x.pred !== x.cls; }).length;
        html = '<span class="lg-item"><i style="background:#a8382a"></i>✕ Mistake <b>' + wrong + '</b></span><span class="lg-item"><i class="lg-dim"></i>Correct <b>' + (cells.length - wrong) + "</b></span>";
      } else {
        var counts = { beetle: 0, fire: 0, harvest: 0, stable: 0 };
        cells.forEach(function (x) { counts[view === "truth" ? x.cls : x.pred]++; });
        html = ORDER.map(function (o) { return '<span class="lg-item"><i style="background:' + CLS[o].col + '"></i>' + CLS[o].name + " <b>" + counts[o] + "</b></span>"; }).join("");
      }
      html += '<span class="lg-count">' + cells.length + " stands · " + (view === "truth" ? "true cause" : view === "err" ? "model vs truth" : "model's answer") + "</span>";
      $("#knnLegend").innerHTML = html;
    }
    function accuracy() {
      var wrong = cells.filter(function (x) { return x.pred !== x.cls; });
      $("#knnAcc").textContent = Math.round((1 - wrong.length / cells.length) * 100) + "%";
      var note;
      if (!wrong.length) note = "All " + cells.length + " stands classified correctly.";
      else {
        var pairs = {};
        wrong.forEach(function (x) { var key = [x.cls, x.pred].sort().join("|"); pairs[key] = (pairs[key] || 0) + 1; });
        var top = Object.keys(pairs).sort(function (a, b2) { return pairs[b2] - pairs[a]; })[0].split("|");
        note = wrong.length + " of " + cells.length + " stands wrong, most often " + CLS[top[0]].name.toLowerCase() + " mixed up with " + CLS[top[1]].name.toLowerCase() + ".";
      }
      $("#knnAccNote").textContent = note;
    }
    function describe(cell, short) {
      var pred = CLS[cell.pred].name + (cell.pred !== "stable" && cell.predT0 !== null ? ", around " + (Y0 + cell.predT0) : "");
      var truth = CLS[cell.cls].name + (cell.cls !== "stable" ? ", " + (Y0 + cell.t0) : "");
      var ok = cell.pred === cell.cls;
      if (short) return "<b>Stand " + esc(cell.id) + "</b><span>Model: " + pred + "<br>True cause: " + truth + "</span>";
      var votes = ORDER.filter(function (o) { return cell.votes[o]; }).map(function (o) {
        return '<span class="vote"><i style="background:' + CLS[o].col + '"></i>' + CLS[o].name + " <b>" + cell.votes[o] + "</b></span>";
      }).join("");
      return "<b>Stand " + esc(cell.id) + ": " + pred + "</b>" +
        '<span class="row">Votes from the ' + (k === 1 ? "nearest neighbour" : k + " nearest neighbours") + ':</span><span class="votes">' + votes + "</span>" +
        '<span class="row">True cause: ' + truth + ' · <span class="' + (ok ? "ok" : "bad") + '">' + (ok ? "✓ correct" : "✕ wrong") + "</span></span>";
    }

    var key = document.createElement("div");
    key.className = "fig-key";
    $("#knnFig").parentNode.appendChild(key);
    var drawChart = F.liveSvg($("#knnFig"), function (svg2, W2, H2) {
      if (!selected) { svg2.innerHTML = ""; return; }
      var narrow = W2 < 420;
      var P = { l: 38, r: narrow ? 12 : 76, t: 10, b: 24 };
      var nbs = selected.nn.slice(0, k).map(function (n) { return refs[n.j]; });
      var lo = selected.s.concat.apply(selected.s, nbs.map(function (n) { return n.s; }));
      var ymin = Math.min(0, Math.floor(Math.min.apply(null, lo) * 5) / 5), ymax = 0.8;
      var X = function (y) { return P.l + (y - Y0) / (N - 1) * (W2 - P.l - P.r); };
      var Y = function (v) { return P.t + (1 - (v - ymin) / (ymax - ymin)) * (H2 - P.t - P.b); };
      var s = [];
      for (var g = ymin; g <= ymax + 1e-9; g += 0.2) {
        var gy = Y(g).toFixed(1), lab = Math.abs(g) < 1e-9 ? "0" : g.toFixed(1);
        s.push('<line class="' + (Math.abs(g) < 1e-9 ? "zero" : "grid") + '" x1="' + P.l + '" x2="' + (W2 - P.r) + '" y1="' + gy + '" y2="' + gy + '"/>');
        s.push('<text class="ax" x="' + (P.l - 6) + '" y="' + (+gy + 4) + '" text-anchor="end">' + lab.replace("-", "−") + "</text>");
      }
      axisYears(s, X, H2, P, [1990, 2000, 2010, 2020]);
      var path = function (arr) { var p = ""; for (var t = 0; t < N; t++) p += (t ? "L" : "M") + X(Y0 + t).toFixed(1) + " " + Y(arr[t]).toFixed(1); return p; };
      if (selected.pred !== "stable" && selected.predT0 !== null) {
        var ox = X(Y0 + selected.predT0);
        s.push('<line class="be" x1="' + ox.toFixed(1) + '" x2="' + ox.toFixed(1) + '" y1="' + P.t + '" y2="' + (H2 - P.b) + '"/>');
        var anc = ox > W2 - P.r - 110 ? "end" : "start";
        s.push('<text class="lbl" x="' + (ox + (anc === "start" ? 6 : -6)).toFixed(1) + '" y="' + (H2 - P.b - 8) + '" text-anchor="' + anc + '">Estimated start ' + (Y0 + selected.predT0) + "</text>");
      }
      nbs.forEach(function (n) { s.push('<path class="nb" stroke="' + (CLS[n.cls].line || CLS[n.cls].col) + '" d="' + path(n.s) + '"/>'); });
      s.push('<path class="sel-ln" d="' + path(selected.s) + '"/>');
      if (!narrow) s.push('<text class="end" x="' + (W2 - P.r + 8) + '" y="' + (Y(selected.s[N - 1]) + 4).toFixed(1) + '">This stand</text>');
      s.push('<line class="xh" x1="0" x2="0" y1="' + P.t + '" y2="' + (H2 - P.b) + '" visibility="hidden"/><circle class="xh-dot" r="4" visibility="hidden"/>');
      s.push('<rect class="hit" x="' + P.l + '" y="' + P.t + '" width="' + (W2 - P.l - P.r) + '" height="' + (H2 - P.t - P.b) + '"/>');
      svg2.innerHTML = s.join("");
      var hit = svg2.querySelector(".hit"), xh = svg2.querySelector(".xh"), dot = svg2.querySelector(".xh-dot");
      hit.addEventListener("pointermove", function (e) {
        var rc = svg2.getBoundingClientRect();
        var t = clamp(Math.round((e.clientX - rc.left - P.l) / (W2 - P.l - P.r) * (N - 1)), 0, N - 1);
        var x = X(Y0 + t);
        xh.setAttribute("x1", x); xh.setAttribute("x2", x); xh.setAttribute("visibility", "visible");
        dot.setAttribute("cx", x); dot.setAttribute("cy", Y(selected.s[t])); dot.setAttribute("visibility", "visible");
        F.showTip("<b>" + (Y0 + t) + "</b><span>This stand: NBR " + selected.s[t].toFixed(2) + "</span>", e.clientX, e.clientY);
      });
      hit.addEventListener("pointerleave", function () { xh.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); F.hideTip(); });
      var present = [];
      nbs.forEach(function (n) { if (present.indexOf(n.cls) < 0) present.push(n.cls); });
      key.innerHTML = '<span><i class="k-sel"></i>This stand</span>' + ORDER.filter(function (o) { return present.indexOf(o) >= 0; }).map(function (o) {
        return '<span><i style="background:' + (CLS[o].line || CLS[o].col) + '"></i>' + CLS[o].name + " neighbour</span>";
      }).join("");
    });
    function table() {
      if (!selected) return;
      var rows = "";
      for (var t = 0; t < N; t++) rows += "<tr><td>" + (Y0 + t) + '</td><td class="num">' + selected.s[t].toFixed(2).replace("-", "−") + "</td></tr>";
      $("#knnTable tbody").innerHTML = rows;
    }
    function refresh() {
      render(); legend(); accuracy();
      if (selected) $("#knnInfo").innerHTML = describe(selected);
      drawChart(); table();
    }
    function pick(cell) { selected = cell; refresh(); }

    svg.addEventListener("pointermove", function (e) {
      var g = e.target.closest ? e.target.closest(".gc") : null;
      if (!g) { F.hideTip(); return; }
      F.showTip(describe(cells[+g.getAttribute("data-i")], true), e.clientX, e.clientY);
    });
    svg.addEventListener("pointerleave", F.hideTip);
    svg.addEventListener("click", function (e) {
      var g = e.target.closest ? e.target.closest(".gc") : null;
      if (g) pick(cells[+g.getAttribute("data-i")]);
    });
    gridNav(svg, {
      cols: COLS, rows: ROWS,
      at: function (c2, r2) { return at[c2 + "," + r2] || null; },
      cursor: function () { return cursor; },
      setCursor: function (cell) { cursor = cell; render(); if (cell) $("#knnInfo").innerHTML = describe(cell); },
      start: function () { return selected || cells[Math.floor(cells.length / 2)]; },
      pick: pick
    });

    var app = $("#knnApp");
    F.segGroup(app, "data-k", function (v) { k = +v; classifyAll(); refresh(); });
    F.segGroup(app, "data-noise", function (v) { lvl = +v; computeAll(); refresh(); });
    F.segGroup(app, "data-view", function (v) { view = v; render(); legend(); });

    computeAll();
    // Start on a correctly classified beetle stand near the outbreak centre
    var start = cells.filter(function (x) { return x.cls === "beetle" && x.pred === "beetle"; })
      .sort(function (a, b2) { return Math.hypot(a.c - 12, a.r - 3) - Math.hypot(b2.c - 12, b2.r - 3); })[0] || cells[0];
    pick(start);
  })();

  /* ======================================= 3. WATERSHED: CANOPY CHANGE */
  (function watershed() {
    var svg = $("#wsMap");
    if (!svg) return;
    var COLS = 22, ROWS = 14, CS = 20, Y0 = 1986, Y1 = 2025, NY = Y1 - Y0 + 1;
    var ROWL = "ABCDEFGHIJKLMN";
    // Diverging scale: red = canopy loss, blue = gain, gray = little change.
    // Darker steps sit near zero so they recede into the dark map.
    var LOSS = ["#e9c17f", "#cf964a", "#a8661f", "#6f3d10"], GAIN = ["#9fd2c6", "#5fa99c", "#2f8278", "#175954"], MID = "#e6e3da";   // light page: small change pale, big change dark
    var WATER = "#c9dbe9";
    var BASINS = ["West", "North", "East", "South"];
    var EVNAME = { harvest: "Harvest", fire: "Wildfire", defol: "Defoliator outbreak", drought: "Drought", regrow: "Regrowth after logging before 1986" };
    var R = rng(19860);

    var cells = [], at = {};
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var u = c / (COLS - 1), v = r / (ROWS - 1);
        var shape = Math.pow((u - 0.5) / 0.53, 2) + Math.pow((v - 0.5) / 0.56, 2) + 0.13 * Math.sin(u * 7 + 0.5) + 0.09 * Math.cos(v * 9);
        if (shape > 1) continue;
        var mid = 0.5 + 0.07 * Math.sin(u * 7);
        var water = u > 0.3 && u < 0.72 && Math.abs(v - mid) < 0.075 + 0.035 * Math.sin(u * 13);
        var cell = { id: ROWL[r] + (c + 1), c: c, r: r, water: water, c0: 70 + R() * 18, g: 0.04 + R() * 0.1, ev: null };
        cell.basin = water ? "Reservoir" : u < 0.3 ? "West" : u > 0.72 ? "East" : v < mid ? "North" : "South";
        cells.push(cell); at[c + "," + r] = cell;
      }
    }
    // Streams feeding the reservoir (grid coordinates)
    var STREAMS = [[[4, 3], [7, 6]], [[18, 3.5], [15, 6]], [[11, 12.5], [11, 8]]];
    STREAMS.forEach(function (sg) {
      for (var i = 0; i <= 40; i++) {
        var x = Math.round(sg[0][0] + (sg[1][0] - sg[0][0]) * i / 40), y = Math.round(sg[0][1] + (sg[1][1] - sg[0][1]) * i / 40);
        var cl = at[x + "," + y];
        if (cl && !cl.water) cl.stream = true;
      }
    });
    // Distance to water (reservoir or stream), in cells
    var queue = [];
    cells.forEach(function (cl) { if (cl.water || cl.stream) { cl.dw = 0; queue.push(cl); } else cl.dw = 99; });
    while (queue.length) {
      var q = queue.shift();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var n = at[(q.c + d[0]) + "," + (q.r + d[1])];
        if (n && n.dw > q.dw + 1) { n.dw = q.dw + 1; queue.push(n); }
      });
    }
    // Synthetic events
    var BLOCKS = [{ c0: 1, c1: 3, r0: 4, r1: 6, y: 1988 }, { c0: 2, c1: 4, r0: 8, r1: 10, y: 1991 }, { c0: 4, c1: 5, r0: 1, r1: 3, y: 1994 }];
    cells.forEach(function (cl) {
      if (cl.water) return;
      var df = Math.hypot(cl.c - 19, cl.r - 9), dd = Math.hypot(cl.c - 11, cl.r - 2.5), p1 = R(), p2 = R();
      BLOCKS.forEach(function (b) { if (cl.c >= b.c0 && cl.c <= b.c1 && cl.r >= b.r0 && cl.r <= b.r1) cl.ev = { type: "harvest", y: b.y }; });
      if (!cl.ev && df <= 2.4) cl.ev = { type: "fire", y: 2009, sev: 0.55 + 0.3 * (1 - df / 2.4) };
      if (!cl.ev && dd <= 3 && p1 < 0.8) cl.ev = { type: "defol", y: 2014, mag: 14 + p2 * 14 };
      if (!cl.ev && cl.r >= 10 && cl.c >= 6 && cl.c <= 16 && p1 < 0.55) cl.ev = { type: "drought", y: 2021, mag: 7 + p2 * 10 };
      // Young stands from logging before 1986: low canopy at the baseline, then steady regrowth
      if (!cl.ev && cl.c >= 15 && cl.c <= 18 && cl.r >= 1 && cl.r <= 3 && p1 < 0.85) { cl.ev = { type: "regrow" }; cl.c0 = 30 + p2 * 12; cl.g = 0.9 + p1 * 0.4; }
    });
    function canopy(cl, y) {
      var b = Math.min(95, cl.c0 + cl.g * (y - Y0)), e = cl.ev;
      if (!e) return b;
      if (e.type === "harvest") return y < e.y ? b : 8 + (b - 8) * Math.min(1, (y - e.y) / 22);
      if (e.type === "fire") return y < e.y ? b : b - e.sev * b * Math.exp(-(y - e.y) / 14);
      if (e.type === "defol") return b - (y < 2014 ? 0 : y <= 2018 ? e.mag * (y - 2013) / 5 : Math.max(0, e.mag - 2.5 * (y - 2018)));
      if (e.type === "drought") return b - (y < 2021 ? 0 : Math.max(e.mag * 0.35, e.mag - 3 * (y - 2021)));
      return b;
    }
    var forest = cells.filter(function (cl) { return !cl.water; });
    forest.forEach(function (cl) { cl.cv = []; for (var y = Y0; y <= Y1; y++) cl.cv.push(canopy(cl, y)); });
    function delta(cl, y) { return cl.cv[y - Y0] - cl.cv[0]; }
    function colOf(d) {
      var a = Math.abs(d);
      if (a < 5) return MID;
      var i = a < 10 ? 0 : a < 20 ? 1 : a < 35 ? 2 : 3;
      return d < 0 ? LOSS[i] : GAIN[i];
    }
    function fmtD(d) { var x = Math.round(d); return x === 0 ? "no change" : (x > 0 ? "+" : "−") + Math.abs(x) + (Math.abs(x) === 1 ? " pt" : " pts"); }

    // Watershed summaries for every year
    var summ = [];
    for (var y = Y0; y <= Y1; y++) {
      var lo = 0, ga = 0, sum = 0, byB = {};
      BASINS.forEach(function (b) { byB[b] = { n: 0, loss: 0 }; });
      forest.forEach(function (cl) {
        var d = delta(cl, y);
        if (d <= -10) { lo++; byB[cl.basin].loss++; }
        if (d >= 10) ga++;
        sum += cl.cv[y - Y0];
        byB[cl.basin].n++;
      });
      summ.push({ y: y, loss: lo / forest.length, gain: ga / forest.length, mean: sum / forest.length, byB: byB });
    }
    var barMax = 0;
    summ.forEach(function (s) { BASINS.forEach(function (b) { if (s.byB[b].n) barMax = Math.max(barMax, s.byB[b].loss / s.byB[b].n); }); });
    barMax = Math.ceil(barMax * 10) / 10 || 0.1;

    var year = Y1, selected = null, cursor = null, watchOn = false, watch = [];
    var W = COLS * CS, H = ROWS * CS;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);

    function computeWatch() {
      var yi = year - Y0, list = [];
      forest.forEach(function (cl) {
        var d = delta(cl, year);
        if (d > -10) return;
        var recent = cl.cv[Math.max(0, yi - 5)] - cl.cv[yi];
        var prox = cl.dw <= 1 ? 1.5 : cl.dw <= 2 ? 1.25 : 1;
        list.push({ cl: cl, score: (-d + 1.5 * Math.max(0, recent)) * prox, d: d, recent: recent });
      });
      list.sort(function (a, b) { return b.score - a.score; });
      watch = list.slice(0, 8);
    }
    function render() {
      var s = ['<defs><pattern id="waterTex" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="' + WATER + '"/><path d="M0 3.5q1.5-1.6 3 0t3 0" fill="none" stroke="#6f97b3" stroke-width="1"/></pattern></defs>'];
      cells.forEach(function (cl) {
        var x = cl.c * CS + 1, y2 = cl.r * CS + 1, sz = CS - 2;
        if (cl.water) s.push('<rect class="wc water" x="' + x + '" y="' + y2 + '" width="' + sz + '" height="' + sz + '" rx="2" fill="url(#waterTex)"/>');
        else s.push('<rect class="wc" data-id="' + cl.id + '" x="' + x + '" y="' + y2 + '" width="' + sz + '" height="' + sz + '" rx="2" fill="' + colOf(delta(cl, year)) + '"/>');
      });
      STREAMS.forEach(function (sg) {
        s.push('<line class="stream" x1="' + ((sg[0][0] + 0.5) * CS) + '" y1="' + ((sg[0][1] + 0.5) * CS) + '" x2="' + ((sg[1][0] + 0.5) * CS) + '" y2="' + ((sg[1][1] + 0.5) * CS) + '"/>');
      });
      if (watchOn) watch.forEach(function (w, i) {
        var cl = w.cl;
        s.push('<rect class="wring" x="' + (cl.c * CS) + '" y="' + (cl.r * CS) + '" width="' + CS + '" height="' + CS + '" rx="3"/>');
        s.push('<text class="wnum" x="' + ((cl.c + 0.5) * CS) + '" y="' + ((cl.r + 0.5) * CS + 3.5) + '" text-anchor="middle">' + (i + 1) + "</text>");
      });
      if (cursor) s.push('<rect class="gcur" x="' + (cursor.c * CS) + '" y="' + (cursor.r * CS) + '" width="' + CS + '" height="' + CS + '" rx="3"/>');
      if (selected) s.push('<rect class="gsel" x="' + (selected.c * CS - 0.5) + '" y="' + (selected.r * CS - 0.5) + '" width="' + (CS + 1) + '" height="' + (CS + 1) + '" rx="3"/>');
      s.push('<text class="wyear" x="8" y="' + (H - 10) + '">' + year + "</text>");
      svg.innerHTML = s.join("");
    }
    function legend() {
      var steps = LOSS.slice().reverse().concat([MID], GAIN);
      $("#wsLegend").innerHTML = '<span class="lg-ramp"><span>Loss</span>' + steps.map(function (cc) { return '<i style="background:' + cc + '"></i>'; }).join("") +
        '<span>Gain</span></span><span class="lg-item"><i class="lg-water"></i>Reservoir</span><span class="lg-item"><i class="lg-stream"></i>Stream</span>' +
        '<span class="lg-count">steps at 5, 10, 20, 35 points of canopy cover</span>';
    }
    function describe(cl, short) {
      var d = delta(cl, year), ev = cl.ev;
      var evs = !ev ? "none" : ev.type === "regrow" ? EVNAME.regrow : EVNAME[ev.type] + " (" + (ev.type === "defol" ? "2014-2018" : ev.y) + ")";
      var line = "Canopy " + Math.round(cl.cv[0]) + "% in 1986 → " + Math.round(cl.cv[year - Y0]) + "% in " + year + " (" + fmtD(d) + ")";
      if (short) return "<b>Cell " + esc(cl.id) + " · " + cl.basin + "</b><span>" + line + "</span>";
      return "<b>Cell " + esc(cl.id) + " · " + cl.basin + " sub-basin</b>" +
        '<span class="row">' + line + "</span>" +
        '<span class="row">Event in this synthetic record: ' + evs + "</span>" +
        '<span class="row">Distance to water: ' + (cl.dw === 0 ? "on a stream" : cl.dw + " cell" + (cl.dw > 1 ? "s" : "")) + "</span>";
    }
    function stats() {
      var s = summ[year - Y0];
      $("#wsLoss").textContent = Math.round(s.loss * 100) + "%";
      $("#wsGain").textContent = Math.round(s.gain * 100) + "%";
      $("#wsMean").textContent = Math.round(s.mean) + "%";
      $("#wsMeanNote").textContent = fmtD(s.mean - summ[0].mean) === "no change" ? "same as 1986" : fmtD(s.mean - summ[0].mean) + " vs 1986";
      $("#wsBarsCap").textContent = "Canopy loss by sub-basin, " + year;
      $("#wsBars").innerHTML = BASINS.map(function (b) {
        var bb = s.byB[b], v = bb.n ? bb.loss / bb.n : 0;
        return '<div class="hb"><span class="hb-l">' + b + '</span><span class="hb-t"><i style="width:' + (v / barMax * 100).toFixed(1) + '%"></i></span><b>' + Math.round(v * 100) + "%</b></div>";
      }).join("");
    }
    function watchList() {
      $("#wsWatchBox").hidden = !watchOn;
      if (!watchOn) return;
      $("#wsWatchYear").textContent = year;
      $("#wsWatchList").innerHTML = watch.length ? watch.map(function (w) {
        var near = w.cl.dw === 0 ? "on a stream" : w.cl.dw === 1 ? "next to water" : w.cl.dw + " cells from water";
        return '<li><button type="button" data-id="' + w.cl.id + '"><span><b>' + esc(w.cl.id) + "</b> · " + w.cl.basin + " · " + fmtD(w.d) + " since 1986" +
          (w.recent >= 1 ? " · " + fmtD(-w.recent) + " since " + Math.max(Y0, year - 5) : "") + " · " + near + "</span></button></li>";
      }).join("") : "<li>No cells with 10+ points of canopy loss in " + year + ".</li>";
    }

    var drawChart = F.liveSvg($("#wsFig"), function (svg2, W2, H2) {
      var P = { l: 38, r: 14, t: 30, b: 24 };
      var maxL = 0; summ.forEach(function (s) { maxL = Math.max(maxL, s.loss); });
      var ymax = Math.ceil(maxL * 100 / 5) * 5 || 5;
      var X = function (y) { return P.l + (y - Y0) / (NY - 1) * (W2 - P.l - P.r); };
      var Y = function (v) { return P.t + (1 - v * 100 / ymax) * (H2 - P.t - P.b); };
      var s = [];
      var step = ymax <= 10 ? 5 : ymax <= 30 ? 10 : 20;
      for (var g = 0; g <= ymax; g += step) {
        s.push('<line class="' + (g ? "grid" : "zero") + '" x1="' + P.l + '" x2="' + (W2 - P.r) + '" y1="' + Y(g / 100).toFixed(1) + '" y2="' + Y(g / 100).toFixed(1) + '"/>');
        s.push('<text class="ax" x="' + (P.l - 6) + '" y="' + (Y(g / 100) + 4).toFixed(1) + '" text-anchor="end">' + g + "%</text>");
      }
      axisYears(s, X, H2, P, W2 < 360 ? [1990, 2010] : [1990, 2000, 2010, 2020]);
      [{ y: 1988, t: "Harvest" }, { y: 2009, t: "Wildfire" }, { y: 2016, t: "Defoliators" }, { y: 2021, t: "Drought" }].forEach(function (a, i) {
        var ax = X(a.y), ty = i % 2 ? 22 : 11;
        s.push('<text class="ann" x="' + ax.toFixed(1) + '" y="' + ty + '" text-anchor="' + (ax < P.l + 30 ? "start" : ax > W2 - 40 ? "end" : "middle") + '">' + a.t + "</text>");
      });
      var p = ""; summ.forEach(function (sm, i) { p += (i ? "L" : "M") + X(sm.y).toFixed(1) + " " + Y(sm.loss).toFixed(1); });
      s.push('<path class="ln loss" d="' + p + '"/>');
      var cur = summ[year - Y0], cx = X(year);
      s.push('<line class="yr" x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + P.t + '" y2="' + (H2 - P.b) + '"/>');
      s.push('<circle class="dot" cx="' + cx.toFixed(1) + '" cy="' + Y(cur.loss).toFixed(1) + '" r="5"/>');
      s.push('<line class="xh" x1="0" x2="0" y1="' + P.t + '" y2="' + (H2 - P.b) + '" visibility="hidden"/>');
      s.push('<rect class="hit" x="' + P.l + '" y="' + P.t + '" width="' + (W2 - P.l - P.r) + '" height="' + (H2 - P.t - P.b) + '"/>');
      svg2.innerHTML = s.join("");
      var hit = svg2.querySelector(".hit"), xh = svg2.querySelector(".xh");
      var yearAt = function (e) { var rc = svg2.getBoundingClientRect(); return clamp(Math.round(Y0 + (e.clientX - rc.left - P.l) / (W2 - P.l - P.r) * (NY - 1)), Y0, Y1); };
      hit.addEventListener("pointermove", function (e) {
        var yy = yearAt(e), x = X(yy), sm = summ[yy - Y0];
        xh.setAttribute("x1", x); xh.setAttribute("x2", x); xh.setAttribute("visibility", "visible");
        F.showTip("<b>" + yy + "</b><span>" + Math.round(sm.loss * 100) + "% of forest with 10+ points of loss<br>Click to show this year on the map</span>", e.clientX, e.clientY);
      });
      hit.addEventListener("pointerleave", function () { xh.setAttribute("visibility", "hidden"); F.hideTip(); });
      hit.addEventListener("click", function (e) { setYear(Math.max(Y0 + 1, yearAt(e))); });
    });

    var rows = "";
    summ.forEach(function (sm) {
      rows += "<tr><td>" + sm.y + '</td><td class="num">' + (sm.loss * 100).toFixed(1) + '</td><td class="num">' + (sm.gain * 100).toFixed(1) + '</td><td class="num">' + sm.mean.toFixed(1) + "</td></tr>";
    });
    $("#wsTable tbody").innerHTML = rows;

    var slider = $("#wsYear"), out = $("#wsYearOut");
    function setYear(y, fromSlider) {
      year = y;
      if (!fromSlider) slider.value = y;
      out.textContent = y;
      slider.style.setProperty("--fill", ((y - 1987) / (Y1 - 1987)) * 100 + "%");
      if (watchOn) computeWatch();
      render(); stats(); watchList(); drawChart();
      if (selected) $("#wsInfo").innerHTML = describe(selected);
    }
    slider.addEventListener("input", function () { stopPlay(); setYear(+slider.value, true); });

    var timer = null, playBtn = $("#wsPlay");
    function stopPlay() { if (timer) { clearInterval(timer); timer = null; playBtn.textContent = "▶ Play 1986 → 2025"; } }
    playBtn.addEventListener("click", function () {
      if (timer) { stopPlay(); return; }
      if (year >= Y1) setYear(1987);
      playBtn.textContent = "❚❚ Pause";
      timer = setInterval(function () {
        if (year >= Y1) { stopPlay(); return; }
        setYear(year + 1);
      }, 170);
    });
    $("#wsWatch").addEventListener("click", function () {
      watchOn = !watchOn;
      this.setAttribute("aria-pressed", String(watchOn));
      this.textContent = watchOn ? "Hide watch list" : "Build watch list";
      if (watchOn) computeWatch();
      render(); watchList();
    });
    $("#wsWatchList").addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-id]");
      if (!b) return;
      var cl = byId[b.getAttribute("data-id")];
      if (cl) pick(cl);
    });
    function pick(cl) { selected = cl; render(); $("#wsInfo").innerHTML = describe(cl); }

    var byId = {};
    forest.forEach(function (x) { byId[x.id] = x; });
    svg.addEventListener("pointermove", function (e) {
      var g = e.target.closest ? e.target.closest(".wc[data-id]") : null;
      var cl = g ? byId[g.getAttribute("data-id")] : null;
      if (!cl) { F.hideTip(); return; }
      F.showTip(describe(cl, true), e.clientX, e.clientY);
    });
    svg.addEventListener("pointerleave", F.hideTip);
    svg.addEventListener("click", function (e) {
      var g = e.target.closest ? e.target.closest(".wc[data-id]") : null;
      var cl = g ? byId[g.getAttribute("data-id")] : null;
      if (cl) pick(cl);
    });
    gridNav(svg, {
      cols: COLS, rows: ROWS,
      at: function (c2, r2) { var cl = at[c2 + "," + r2]; return cl && !cl.water ? cl : null; },
      cursor: function () { return cursor; },
      setCursor: function (cl) { cursor = cl; render(); if (cl) $("#wsInfo").innerHTML = describe(cl); },
      start: function () { return selected || forest[Math.floor(forest.length / 2)]; },
      pick: pick
    });

    legend();
    setYear(Y1);
  })();
})();
