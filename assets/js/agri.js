/* ==========================================================================
   FutureSkill Lab: agriculture tools (demos). Loads before tools.js.
   1. Spray decision calculator (economic injury level)
   2. Field reports → live hexagon risk map
   3. Degree-day pest timing forecast
   All values are examples, clearly labelled on the page.
   ========================================================================== */
(function () {
  "use strict";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function money(v, dec) {
    var s = Math.abs(v).toLocaleString("en-CA", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
    return (v < 0 ? "−$" : "$") + s;
  }
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SVGNS = "http://www.w3.org/2000/svg";

  // One shared tooltip for all three tools
  var tip = document.createElement("div");
  tip.className = "tip"; tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.classList.add("on");
    var w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = clamp(x + 14, 8, window.innerWidth - w - 8) + "px";
    tip.style.top = clamp(y - h - 12, 8, window.innerHeight - h - 8) + "px";
  }
  function hideTip() { tip.classList.remove("on"); }
  window.addEventListener("scroll", hideTip, { passive: true });

  // Draw an SVG at its real pixel size and redraw when it resizes
  function liveSvg(host, draw) {
    var svg = document.createElementNS(SVGNS, "svg");
    host.appendChild(svg);
    var redraw = function () {
      var W = host.clientWidth, H = host.clientHeight;
      if (W < 10 || H < 10) return;
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.setAttribute("width", W); svg.setAttribute("height", H);
      draw(svg, W, H);
    };
    if ("ResizeObserver" in window) { var ro = new ResizeObserver(redraw); ro.observe(host); }
    else window.addEventListener("resize", redraw);
    return redraw;
  }

  /* ================================================================== TABS */
  var tabs = $$(".agri-demo [role=tab]");
  function selectTab(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) t.focus();
    hideTip();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      var k = e.key, n = tabs.length, j = null;
      if (k === "ArrowRight") j = (i + 1) % n;
      else if (k === "ArrowLeft") j = (i - 1 + n) % n;
      else if (k === "Home") j = 0;
      else if (k === "End") j = n - 1;
      if (j !== null) { e.preventDefault(); selectTab(tabs[j], true); }
    });
  });

  // Segmented radio buttons: one helper for every group
  function segGroup(root, attr, onPick) {
    var btns = $$("[" + attr + "]", root);
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (x) { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", String(x === b)); });
        onPick(b.getAttribute(attr));
      });
    });
  }

  /* ============================================ 1. SPRAY DECISION CALCULATOR */
  (function spray() {
    var root = $("#calc");
    if (!root) return;
    // Example values only, not recommendations.
    var PRESETS = {
      canola: { price: 14, cost: 18, loss: 0.20, eff: 85 },
      wheat: { price: 8, cost: 16, loss: 0.30, eff: 85 },
      peas: { price: 11, cost: 15, loss: 0.25, eff: 80 }
    };
    var f = { price: $("#cPrice"), cost: $("#cCost"), loss: $("#cLoss"), eff: $("#cEff"), acres: $("#cAcres") };
    var count = $("#cCount"), countOut = $("#cCountOut");
    var state = {};

    function applyPreset(k) {
      var p = PRESETS[k];
      f.price.value = p.price; f.cost.value = p.cost; f.loss.value = p.loss; f.eff.value = p.eff;
      if (!f.acres.value) f.acres.value = 640;
      update();
    }
    function num(el) { var v = parseFloat(el.value); return isFinite(v) ? v : NaN; }

    var drawChart = liveSvg($("#netFig"), function (svg, W, H) {
      if (!state.ok) { svg.innerHTML = ""; return; }
      var P = { l: 46, r: 14, t: 12, b: 26 };
      var xmax = state.xmax;
      var ys = [state.net(0), state.net(xmax)];
      var ymin = Math.min(ys[0], ys[1], 0), ymaxv = Math.max(ys[0], ys[1], 0);
      var pad = (ymaxv - ymin) * 0.12 || 1;
      ymin -= pad; ymaxv += pad;
      var X = function (v) { return P.l + (v / xmax) * (W - P.l - P.r); };
      var Y = function (v) { return P.t + (1 - (v - ymin) / (ymaxv - ymin)) * (H - P.t - P.b); };
      var s = "";
      // gridlines + y labels
      for (var g = 0; g <= 3; g++) {
        var v = ymin + (ymaxv - ymin) * g / 3;
        s += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="grid"/>';
        s += '<text x="' + (P.l - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" class="ax" text-anchor="end">' + money(v) + "</text>";
      }
      s += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" class="zero"/>';
      // x labels
      var steps = W < 420 ? 3 : 5;
      for (var k = 0; k <= steps; k++) {
        var xv = xmax * k / steps;
        s += '<text x="' + X(xv).toFixed(1) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + (Math.round(xv * 10) / 10) + "</text>";
      }
      // loss / gain shading either side of break-even
      var eX = X(state.eil);
      s += '<rect x="' + P.l + '" y="' + P.t + '" width="' + Math.max(0, eX - P.l).toFixed(1) + '" height="' + (H - P.t - P.b) + '" class="shade-loss"/>';
      // line
      s += '<line x1="' + X(0).toFixed(1) + '" y1="' + Y(state.net(0)).toFixed(1) + '" x2="' + X(xmax).toFixed(1) + '" y2="' + Y(state.net(xmax)).toFixed(1) + '" class="ln"/>';
      // break-even marker
      if (state.eil <= xmax) {
        s += '<line x1="' + eX.toFixed(1) + '" x2="' + eX.toFixed(1) + '" y1="' + P.t + '" y2="' + (H - P.b) + '" class="be"/>';
        var anchor = eX > W - 110 ? "end" : "start";
        s += '<text x="' + (eX + (anchor === "start" ? 6 : -6)).toFixed(1) + '" y="' + (P.t + 12) + '" class="lbl" text-anchor="' + anchor + '">Break-even = EIL</text>';
      }
      // current count dot
      var cx = X(state.n), cy = Y(state.net(state.n));
      s += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="5" class="dot"/>';
      s += '<line class="xh" id="netXh" x1="0" x2="0" y1="' + P.t + '" y2="' + (H - P.b) + '" visibility="hidden"/>';
      s += '<rect class="hit" x="' + P.l + '" y="' + P.t + '" width="' + (W - P.l - P.r) + '" height="' + (H - P.t - P.b) + '"/>';
      svg.innerHTML = s;
      var hit = svg.querySelector(".hit"), xh = svg.querySelector("#netXh");
      hit.addEventListener("pointermove", function (e) {
        var r = svg.getBoundingClientRect();
        var px = e.clientX - r.left;
        var v = clamp((px - P.l) / (W - P.l - P.r) * xmax, 0, xmax);
        xh.setAttribute("x1", px); xh.setAttribute("x2", px); xh.setAttribute("visibility", "visible");
        var nv = state.net(v);
        showTip("<b>" + money(nv, 2) + " /ac</b><span>at " + v.toFixed(1) + " pests per sample<br>" + (nv >= 0 ? "spraying pays" : "spraying loses money") + "</span>", e.clientX, e.clientY);
      });
      hit.addEventListener("pointerleave", function () { xh.setAttribute("visibility", "hidden"); hideTip(); });
    });

    function update() {
      var price = num(f.price), cost = num(f.cost), loss = num(f.loss), eff = num(f.eff), acres = num(f.acres);
      var n = parseFloat(count.value);
      countOut.textContent = n.toFixed(1);
      count.style.setProperty("--fill", (n / parseFloat(count.max)) * 100 + "%");
      var verdict = $("#verdict");
      if (!(price > 0 && cost > 0 && loss > 0 && eff > 0 && eff <= 100)) {
        state.ok = false;
        verdict.className = "verdict";
        verdict.innerHTML = "Enter a price, cost, yield loss and efficacy above zero (efficacy up to 100%).";
        ["#oEIL", "#oET", "#oNet"].forEach(function (id) { $(id).textContent = "-"; });
        $("#oNetField").textContent = " ";
        drawChart();
        return;
      }
      var K = eff / 100;
      var eil = cost / (price * loss * K);
      var et = 0.8 * eil;
      var net = function (x) { return x * loss * K * price - cost; };
      var nNet = net(n);
      var xmax = Math.max(eil * 1.6, n * 1.15, 1);
      state = { ok: true, eil: eil, et: et, n: n, net: net, xmax: xmax };

      $("#oEIL").textContent = eil.toFixed(1);
      $("#oET").textContent = et.toFixed(1);
      $("#oNet").textContent = money(nNet, 2) + " /ac";
      $("#oNetField").textContent = acres > 0 ? money(nNet * acres) + " on " + Math.round(acres).toLocaleString("en-CA") + " ac" : " ";

      if (n < et) {
        verdict.className = "verdict good";
        verdict.innerHTML = '<span class="v-ico" aria-hidden="true">✓</span><div><b>Hold off and keep scouting.</b> The count is below the action threshold. Spraying now would cost about ' + money(-nNet, 2) + "/ac more than it saves.</div>";
      } else if (n < eil) {
        verdict.className = "verdict warn";
        verdict.innerHTML = '<span class="v-ico" aria-hidden="true">!</span><div><b>Action threshold reached: plan a treatment.</b> Re-scout within a few days. At today\'s count, spraying would still lose about ' + money(-nNet, 2) + "/ac.</div>";
      } else {
        verdict.className = "verdict bad";
        verdict.innerHTML = '<span class="v-ico" aria-hidden="true">▲</span><div><b>Above the economic injury level: treatment pays.</b> Spraying returns about ' + money(nNet, 2) + "/ac" + (acres > 0 ? ", or " + money(nNet * acres) + " on this field" : "") + ".</div>";
      }

      // gauge
      var pct = function (v) { return clamp(v / xmax * 100, 0, 100); };
      var zones = $$(".gauge-zones i", root);
      zones[0].style.flexBasis = pct(et) + "%";
      zones[1].style.flexBasis = (pct(eil) - pct(et)) + "%";
      zones[2].style.flexBasis = (100 - pct(eil)) + "%";
      $("#gET").style.left = pct(et) + "%";
      $("#gEIL").style.left = pct(eil) + "%";
      $("#gNeedle").style.left = pct(n) + "%";
      drawChart();
    }

    Object.keys(f).forEach(function (k) { f[k].addEventListener("input", update); });
    count.addEventListener("input", update);
    segGroup(root, "data-preset", applyPreset);
    applyPreset("canola");
  })();

  /* ======================================= 2. FIELD REPORTS → HEX RISK MAP */
  (function hexMap() {
    var svg = $("#hexMap");
    if (!svg) return;
    var COLS = 15, ROWS = 9, R = 20, SQ3 = Math.sqrt(3), PAD = 6;
    var W = SQ3 * R * (COLS + 0.5) + PAD * 2, H = 1.5 * R * (ROWS - 1) + 2 * R + PAD * 2;
    svg.setAttribute("viewBox", "0 0 " + W.toFixed(1) + " " + H.toFixed(1));

    // seeded random, so the example region looks the same on every visit
    var seed = 20261210;
    function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }

    var ROWL = "ABCDEFGHI";
    var hexes = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var u = c / (COLS - 1), v = r / (ROWS - 1);
        var shape = Math.pow((u - 0.5) / 0.56, 2) + Math.pow((v - 0.5) / 0.66, 2) + 0.12 * Math.sin(u * 9 + 1) + 0.1 * Math.cos(v * 7);
        if (shape > 1) continue;
        var cx = PAD + SQ3 * R * (c + 0.5 + (r % 2 ? 0.5 : 0)), cy = PAD + R + 1.5 * R * r;
        hexes.push({ id: ROWL[r] + (c + 1), r: r, c: c, u: u, v: v, cx: cx, cy: cy, reports: [] });
      }
    }
    var byId = {}; hexes.forEach(function (h) { byId[h.id] = h; });
    function hexPath(cx, cy, rr) {
      var p = "";
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 180 * (60 * i - 30);
        p += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(2) + " " + (cy + rr * Math.sin(a)).toFixed(2);
      }
      return p + "Z";
    }
    // Example landscape: pests build in the south-east, natural enemies are richer in the north-west
    function pestField(h) { return Math.exp(-(Math.pow(h.u - 0.74, 2) + Math.pow(h.v - 0.68, 2)) / 0.06); }
    function benField(h) { return Math.exp(-(Math.pow(h.u - 0.28, 2) + Math.pow(h.v - 0.3, 2)) / 0.08) + 0.35 * Math.exp(-(Math.pow(h.u - 0.62, 2) + Math.pow(h.v - 0.55, 2)) / 0.03); }
    function randomReport() {
      var h = hexes[Math.floor(rnd() * hexes.length)];
      var den = clamp(Math.round(1 + 2.2 * pestField(h) + (rnd() - 0.5) * 1.2), 1, 3);
      var p = clamp(0.12 + 0.6 * benField(h), 0, 0.9), ben = 0;
      for (var i = 0; i < 4; i++) if (rnd() < p) ben++;
      return { hex: h.id, den: den, ben: ben };
    }
    for (var i = 0; i < 110; i++) { var rep = randomReport(); byId[rep.hex].reports.push(rep); }

    var PEST = ["#f3dcae", "#e2ab5c", "#c07a2b", "#8c4f17", "#56300f"];   // one hue, light → dark = low → high (light page)
    var BEN = ["#d3e2ee", "#98bdd6", "#5d94bb", "#2f6a93", "#1b4364"];
    var ZONES = {
      integrated: { name: "Integrated management", col: "#d08c2c", act: "Pests and natural enemies are both high. Check beneficials before any spray." },
      intensive: { name: "Intensive management", col: "#9c3a26", act: "Pests are high and natural enemies low. Scout often and treat at threshold." },
      conservation: { name: "Conservation refuge", col: "#3a7aa3", act: "Natural enemies keep pests low. Protect this habitat." },
      monitor: { name: "Routine monitoring", col: "#b4bcb2", act: "No strong signal yet. Keep up routine scouting." }
    };
    var ZORDER = ["integrated", "intensive", "conservation", "monitor"];
    var layer = "pest", selected = null, cursor = null;

    function stats(h) {
      var n = h.reports.length;
      if (!n) return null;
      var d = 0, b = 0;
      h.reports.forEach(function (x) { d += x.den; b += x.ben; });
      var md = d / n, mb = b / n;
      var zone = md >= 2 ? (mb >= 1.5 ? "integrated" : "intensive") : (mb >= 1.5 ? "conservation" : "monitor");
      return { n: n, md: md, mb: mb, zone: zone };
    }
    function stepCol(ramp, t) { return ramp[clamp(Math.floor(t * ramp.length), 0, ramp.length - 1)]; }
    function fillFor(s) {
      if (!s) return "url(#nodata)";
      if (layer === "pest") return stepCol(PEST, (s.md - 1) / 2.0001);
      if (layer === "ben") return stepCol(BEN, s.mb / 3.0001);
      return ZONES[s.zone].col;
    }
    function pressure(md) { return md < 1.67 ? "Low" : md < 2.34 ? "Moderate" : "High"; }

    function render() {
      var s = '<defs><pattern id="nodata" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#efede7"/><line x1="0" y1="0" x2="0" y2="6" stroke="#d3d0c6" stroke-width="2"/></pattern></defs>';
      hexes.forEach(function (h) {
        var st = stats(h);
        s += '<path class="hx' + (h.id === selected ? " sel" : "") + (h.id === cursor ? " cur" : "") + '" data-id="' + h.id + '" d="' + hexPath(h.cx, h.cy, R - 1) + '" fill="' + fillFor(st) + '"/>';
      });
      if (selected) {
        var sh = byId[selected];
        s += '<path class="hx-ring" d="' + hexPath(sh.cx, sh.cy, R + 1.5) + '"/>';
      }
      s += '<g id="pings"></g>';
      svg.innerHTML = s;
      legend();
    }
    function legend() {
      var total = 0, withData = 0, counts = { integrated: 0, intensive: 0, conservation: 0, monitor: 0 };
      hexes.forEach(function (h) { var st = stats(h); total += h.reports.length; if (st) { withData++; counts[st.zone]++; } });
      var html = "";
      if (layer === "zone") {
        html = ZORDER.map(function (z) {
          return '<span class="lg-item"><i style="background:' + ZONES[z].col + '"></i>' + ZONES[z].name + " <b>" + counts[z] + "</b></span>";
        }).join("");
      } else {
        var ramp = layer === "pest" ? PEST : BEN;
        html = '<span class="lg-ramp"><span>' + (layer === "pest" ? "Low pressure" : "Few beneficials") + "</span>" +
          ramp.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") +
          "<span>" + (layer === "pest" ? "High pressure" : "Many beneficials") + "</span></span>";
      }
      html += '<span class="lg-item nd"><i></i>No reports</span><span class="lg-count">' + total + " reports · " + withData + " of " + hexes.length + " hexagons with data</span>";
      $("#hexLegend").innerHTML = html;
    }
    function describe(h) {
      var st = stats(h);
      if (!st) return "<b>Hexagon " + esc(h.id) + "</b><span>No reports yet. Be the first: send one from the app.</span>";
      var z = ZONES[st.zone];
      return "<b>Hexagon " + esc(h.id) + " · " + st.n + " report" + (st.n > 1 ? "s" : "") + "</b><span>Pest pressure: " + pressure(st.md) +
        " (" + st.md.toFixed(1) + " of 3)<br>Beneficial types per report: " + st.mb.toFixed(1) + "<br>" + z.name + ": " + z.act + "</span>";
    }
    function info(h) { $("#hexInfo").innerHTML = describe(h); }
    function pick(id) {
      selected = id;
      $("#rLoc").textContent = "Hexagon " + id;
      $("#rLoc").classList.add("set");
      info(byId[id]);
      render();
    }
    svg.addEventListener("pointermove", function (e) {
      var p = e.target.closest ? e.target.closest(".hx") : null;
      if (!p) { hideTip(); return; }
      showTip(describe(byId[p.getAttribute("data-id")]), e.clientX, e.clientY);
    });
    svg.addEventListener("pointerleave", hideTip);
    svg.addEventListener("click", function (e) {
      var p = e.target.closest ? e.target.closest(".hx") : null;
      if (p) pick(p.getAttribute("data-id"));
    });
    // Keyboard: focus the map, move with arrow keys, Enter to choose
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("focus", function () {
      var kb = true;
      try { kb = svg.matches(":focus-visible"); } catch (err) { kb = true; }
      if (kb && !cursor) { cursor = selected || hexes[Math.floor(hexes.length / 2)].id; render(); info(byId[cursor]); }
    });
    svg.addEventListener("blur", function () { cursor = null; render(); });
    svg.addEventListener("keydown", function (e) {
      var d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
      if (d && cursor) {
        e.preventDefault();
        var cur = byId[cursor], best = null, bd = 1e9;
        hexes.forEach(function (h) {
          var dx = h.cx - cur.cx, dy = h.cy - cur.cy;
          if (h === cur || dx * d[0] + dy * d[1] <= 0) return;
          var along = dx * d[0] + dy * d[1], off = Math.abs(dx * d[1]) + Math.abs(dy * d[0]);
          var score = along + off * 2;
          if (score < bd) { bd = score; best = h; }
        });
        if (best) { cursor = best.id; render(); info(best); }
      } else if ((e.key === "Enter" || e.key === " ") && cursor) {
        e.preventDefault(); pick(cursor);
      }
    });

    function ping(h, delay) {
      var g = $("#pings", svg);
      if (!g || reduceMotion) return;
      setTimeout(function () {
        var c = document.createElementNS(SVGNS, "circle");
        c.setAttribute("cx", h.cx); c.setAttribute("cy", h.cy); c.setAttribute("r", "4");
        c.setAttribute("class", "ping");
        g.appendChild(c);
        setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 1300);
      }, delay || 0);
    }

    segGroup($(".hexwrap"), "data-layer", function (l) { layer = l; render(); });

    $("#reportForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = $("#rMsg");
      if (!selected) {
        msg.className = "phone-msg err";
        msg.textContent = "Tap a hexagon on the map to place your field first.";
        return;
      }
      var den = parseInt(($("input[name=rDen]:checked") || { value: "2" }).value, 10);
      var ben = $$("input[name=rBen]:checked").length;
      byId[selected].reports.push({ hex: selected, den: den, ben: ben });
      render();
      ping(byId[selected]);
      info(byId[selected]);
      msg.className = "phone-msg ok";
      msg.textContent = "Report received for hexagon " + selected + " (" + $("#rPest").value.toLowerCase() + "). The map has updated.";
      $$("input[name=rBen]").forEach(function (x) { x.checked = false; });
    });

    $("#simSeason").addEventListener("click", function () {
      var added = [];
      for (var k = 0; k < 25; k++) { var rp = randomReport(); byId[rp.hex].reports.push(rp); added.push(byId[rp.hex]); }
      render();
      added.forEach(function (h, k) { ping(h, k * 60); });
      if (selected) info(byId[selected]);
    });

    render();
  })();

  /* ============================================ 3. DEGREE-DAY PEST TIMING */
  (function degreeDays() {
    var host = $("#ddFig");
    if (!host) return;
    var DAYS = 183; // April 1 to September 30
    var START = Date.UTC(2026, 3, 1);
    function dateOf(d) { return new Date(START + d * 864e5); }
    function fmt(d) { return dateOf(d).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" }); }
    // Example daily mean temperature: an average Prairie-like season, plus day-to-day weather
    function normalT(d) { return 4.5 + 15 * Math.cos(2 * Math.PI * (d - 110) / 365); }   // d = days after Apr 1; peaks ~Jul 20, close to Saskatoon-area monthly normals
    function weather(d) { return 2.2 * Math.sin(d * 0.61 + 1.3) + 1.4 * Math.sin(d * 0.23 + 0.4) + 0.9 * Math.sin(d * 1.7); }
    var OFFSET = { cool: -1.6, normal: 0, warm: 1.6 };
    var season = "normal";
    var baseEl = $("#ddBase"), thrEl = $("#ddThr");
    var data = null;

    function cum(fn, base) {
      var out = [], s = 0;
      for (var d = 0; d < DAYS; d++) { s += Math.max(0, fn(d) - base); out.push(s); }
      return out;
    }
    function cross(arr, thr) { for (var d = 0; d < arr.length; d++) if (arr[d] >= thr) return d; return -1; }

    var draw = liveSvg(host, function (svg, W, H) {
      if (!data) return;
      var narrow = W < 520;
      var P = { l: 44, r: narrow ? 12 : 92, t: 14, b: 28 };
      var ymax = Math.max(data.s[DAYS - 1], data.n[DAYS - 1], data.thr * 1.1);
      var gStep = [100, 200, 250, 500, 1000].filter(function (st) { return ymax / st <= 5; })[0] || 1000;
      ymax = Math.ceil(ymax / gStep) * gStep;
      var gN = Math.round(ymax / gStep);
      var X = function (d) { return P.l + d / (DAYS - 1) * (W - P.l - P.r); };
      var Y = function (v) { return P.t + (1 - v / ymax) * (H - P.t - P.b); };
      var s = "";
      for (var g = 0; g <= gN; g++) {
        var gv = g * gStep;
        s += '<line class="grid" x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(gv).toFixed(1) + '" y2="' + Y(gv).toFixed(1) + '"/>';
        s += '<text class="ax" x="' + (P.l - 6) + '" y="' + (Y(gv) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(gv).toLocaleString("en-CA") + "</text>";
      }
      var months = [[0, "Apr"], [30, "May"], [61, "Jun"], [91, "Jul"], [122, "Aug"], [153, "Sep"]];
      months.forEach(function (m, k) {
        if (narrow && k % 2) return;
        s += '<text class="ax" x="' + X(m[0]).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="start">' + m[1] + " 1</text>";
        s += '<line class="tick" x1="' + X(m[0]).toFixed(1) + '" x2="' + X(m[0]).toFixed(1) + '" y1="' + (H - P.b) + '" y2="' + (H - P.b + 4) + '"/>';
      });
      // scouting window: a week before predicted emergence
      if (data.cs >= 0) {
        var a = Math.max(0, data.cs - 7);
        s += '<rect class="win" x="' + X(a).toFixed(1) + '" y="' + P.t + '" width="' + (X(data.cs) - X(a)).toFixed(1) + '" height="' + (H - P.t - P.b) + '"/>';
      }
      // threshold
      s += '<line class="thr" x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(data.thr).toFixed(1) + '" y2="' + Y(data.thr).toFixed(1) + '"/>';
      s += '<text class="lbl" x="' + (P.l + 6) + '" y="' + (Y(data.thr) - 6).toFixed(1) + '">Emergence threshold · ' + data.thr + " DD</text>";
      var path = function (arr) { var p = ""; for (var d = 0; d < DAYS; d++) p += (d ? "L" : "M") + X(d).toFixed(1) + " " + Y(arr[d]).toFixed(1); return p; };
      s += '<path class="ln-norm" d="' + path(data.n) + '"/>';
      s += '<path class="ln" d="' + path(data.s) + '"/>';
      if (data.cs >= 0) {
        s += '<circle class="dot" cx="' + X(data.cs).toFixed(1) + '" cy="' + Y(data.s[data.cs]).toFixed(1) + '" r="5"/>';
      }
      // direct labels at line ends (nudged apart if they collide)
      if (!narrow) {
        var ys = Y(data.s[DAYS - 1]), yn = Y(data.n[DAYS - 1]);
        if (Math.abs(ys - yn) < 16) { if (ys <= yn) { ys -= 8; yn += 8; } else { ys += 8; yn -= 8; } }
        s += '<text class="end" x="' + (W - P.r + 8) + '" y="' + (ys + 4).toFixed(1) + '">This season</text>';
        s += '<text class="end muted" x="' + (W - P.r + 8) + '" y="' + (yn + 4).toFixed(1) + '">Average year</text>';
      }
      s += '<line class="xh" x1="0" x2="0" y1="' + P.t + '" y2="' + (H - P.b) + '" visibility="hidden"/>';
      s += '<circle class="xh-dot" r="4" visibility="hidden"/><circle class="xh-dot2" r="4" visibility="hidden"/>';
      s += '<rect class="hit" x="' + P.l + '" y="' + P.t + '" width="' + (W - P.l - P.r) + '" height="' + (H - P.t - P.b) + '"/>';
      svg.innerHTML = s;
      var hit = svg.querySelector(".hit"), xh = svg.querySelector(".xh"), d1 = svg.querySelector(".xh-dot"), d2 = svg.querySelector(".xh-dot2");
      hit.addEventListener("pointermove", function (e) {
        var r = svg.getBoundingClientRect();
        var d = clamp(Math.round((e.clientX - r.left - P.l) / (W - P.l - P.r) * (DAYS - 1)), 0, DAYS - 1);
        var x = X(d);
        xh.setAttribute("x1", x); xh.setAttribute("x2", x); xh.setAttribute("visibility", "visible");
        d1.setAttribute("cx", x); d1.setAttribute("cy", Y(data.s[d])); d1.setAttribute("visibility", "visible");
        d2.setAttribute("cx", x); d2.setAttribute("cy", Y(data.n[d])); d2.setAttribute("visibility", "visible");
        showTip("<b>" + fmt(d) + "</b><span>This season: " + Math.round(data.s[d]).toLocaleString("en-CA") + " DD<br>Average year: " + Math.round(data.n[d]).toLocaleString("en-CA") + " DD</span>", e.clientX, e.clientY);
      });
      hit.addEventListener("pointerleave", function () {
        [xh, d1, d2].forEach(function (el) { el.setAttribute("visibility", "hidden"); });
        hideTip();
      });
    });

    function update() {
      var base = parseFloat(baseEl.value), thr = parseFloat(thrEl.value);
      $("#ddBaseOut").textContent = base.toFixed(1) + " °C";
      $("#ddThrOut").textContent = thr.toLocaleString("en-CA") + " DD";
      baseEl.style.setProperty("--fill", (base / 12) * 100 + "%");
      thrEl.style.setProperty("--fill", ((thr - 150) / (1500 - 150)) * 100 + "%");
      var off = OFFSET[season];
      var sArr = cum(function (d) { return normalT(d) + off + weather(d); }, base);
      var nArr = cum(normalT, base);
      var cs = cross(sArr, thr), cn = cross(nArr, thr);
      data = { s: sArr, n: nArr, thr: thr, cs: cs, cn: cn };

      $("#ddDate").textContent = cs >= 0 ? fmt(cs) : "Not reached";
      $("#ddScout").textContent = cs >= 0 ? fmt(Math.max(0, cs - 7)) : "-";
      $("#ddNormal").textContent = cn >= 0 ? fmt(cn) : "Not reached";
      var diff = $("#ddDiff");
      if (cs >= 0 && cn >= 0) {
        var dd = cn - cs;
        diff.textContent = dd === 0 ? "same as an average year" : Math.abs(dd) + " day" + (Math.abs(dd) === 1 ? "" : "s") + (dd > 0 ? " earlier" : " later") + " than average";
      } else diff.textContent = cs < 0 ? "by September 30" : " ";

      var rows = "";
      for (var d = 0; d < DAYS; d += 14) {
        rows += "<tr><td>" + fmt(d) + '</td><td class="num">' + Math.round(sArr[d]).toLocaleString("en-CA") + '</td><td class="num">' + Math.round(nArr[d]).toLocaleString("en-CA") + "</td></tr>";
      }
      rows += "<tr><td>" + fmt(DAYS - 1) + '</td><td class="num">' + Math.round(sArr[DAYS - 1]).toLocaleString("en-CA") + '</td><td class="num">' + Math.round(nArr[DAYS - 1]).toLocaleString("en-CA") + "</td></tr>";
      $("#ddTable tbody").innerHTML = rows;
      draw();
    }
    baseEl.addEventListener("input", update);
    thrEl.addEventListener("input", update);
    segGroup($("#panel-dd"), "data-season", function (sn) { season = sn; update(); });
    update();
  })();

  // Shared with tools.js (forest and watershed demos)
  window.FSL = { showTip: showTip, hideTip: hideTip, liveSvg: liveSvg, segGroup: segGroup, esc: esc, clamp: clamp, reduceMotion: reduceMotion };
})();
