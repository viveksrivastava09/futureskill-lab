/* ==========================================================================
   FutureSkill Lab: interactions
   No libraries. Content lives in data.js (window.SITE).
   ========================================================================== */
(function () {
  "use strict";

  var SITE = window.SITE || {};
  var doc = document.documentElement;
  doc.classList.remove("no-js");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // Text in data.js may wrap scientific names in _underscores_ for italics.
  function italics(html) { return html.replace(/_([^_<>]+)_/g, "<i>$1</i>"); }
  function rich(s) { return italics(esc(s)); }
  function plain(s) { return String(s).replace(/_/g, ""); }

  /* ---------------------------------------------------------------- basics */
  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------ header, progress, nav */
  var header = $(".site-header");
  var progress = $("#progress");
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    header.classList.toggle("is-scrolled", y > 20);
    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (max > 0 ? (y / max) * 100 : 0) + "%";
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var navToggle = $("#navToggle");
  var navLinks = $("#navLinks");
  function setMenu(open) {
    navToggle.setAttribute("aria-expanded", String(open));
    navLinks.classList.toggle("is-open", open);
    header.classList.toggle("menu-open", open);
  }
  navToggle.addEventListener("click", function () {
    setMenu(navToggle.getAttribute("aria-expanded") !== "true");
  });
  $$("a", navLinks).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && navLinks.classList.contains("is-open")) { setMenu(false); navToggle.focus(); }
  });

  // Highlight the nav link of the section in view
  var navMap = {};
  $$('.nav-links a[href^="#"]:not(.btn)').forEach(function (a) { navMap[a.getAttribute("href").slice(1)] = a; });
  if ("IntersectionObserver" in window) {
    var secObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && navMap[en.target.id]) {
          Object.keys(navMap).forEach(function (k) { navMap[k].classList.remove("is-active"); });
          navMap[en.target.id].classList.add("is-active");
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Object.keys(navMap).forEach(function (id) { var s = document.getElementById(id); if (s) secObs.observe(s); });
  }

  /* ---------------------------------------------------------------- reveal */
  function setupReveal(root) {
    var els = $$(".reveal:not(.is-in)", root);
    if (reduceMotion || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        var sibs = Array.prototype.filter.call(el.parentNode.children, function (c) { return c.classList.contains("reveal"); });
        var i = sibs.indexOf(el);
        el.style.transitionDelay = Math.min(i, 6) * 70 + "ms";
        el.classList.add("is-in");
        obs.unobserve(el);
        setTimeout(function () { el.style.transitionDelay = ""; }, 1400);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach(function (el) { obs.observe(el); });
  }

  /* --------------------------------------------------------- hero rotator */
  var rot = $("#rotWord");
  var words = ["forests", "watersheds", "agriculture"];
  if (rot && !reduceMotion) {
    var wi = 0;
    setInterval(function () {
      rot.classList.add("out");
      setTimeout(function () {
        wi = (wi + 1) % words.length;
        rot.textContent = words[wi];
        rot.classList.remove("out");
      }, 350);
    }, 2600);
  }

  /* -------------------------------------------------------------- counters */
  function formatNum(v, dec) {
    return dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-CA");
  }
  function runCounter(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var dec = parseInt(el.getAttribute("data-decimals") || "0", 10);
    var pre = el.getAttribute("data-prefix") || "";
    var suf = el.getAttribute("data-suffix") || "";
    if (reduceMotion) { el.textContent = pre + formatNum(target, dec) + suf; return; }
    var start = null, dur = 1600;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + formatNum(target * eased, dec) + suf;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var counters = $$("[data-count]");
  if ("IntersectionObserver" in window) {
    var cObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { runCounter(en.target); cObs.unobserve(en.target); } });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { cObs.observe(c); });
  } else { counters.forEach(runCounter); }

  /* ------------------------------------------------- hero: contour field */
  (function heroContours() {
    var canvas = $("#heroCanvas");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var hero = canvas.parentElement;
    var W = 0, H = 0, dpr = 1, cs = 18, cols = 0, rows = 0, grid = null;
    var t = Math.random() * 1000;
    var running = false, visible = true, last = 0;
    var ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, amp: 0, target: 0, lastMove: 0 };

    // Thin map-style contours on paper: sage green at low values, ochre at high "risk"
    var ramp = [[150, 170, 156], [104, 140, 118], [62, 112, 86], [140, 110, 52], [168, 90, 18]];
    function rampColor(f, a) {
      f = clamp(f, 0, 1) * (ramp.length - 1);
      var i = Math.floor(f), k = f - i, c0 = ramp[i], c1 = ramp[Math.min(i + 1, ramp.length - 1)];
      return "rgba(" + Math.round(c0[0] + (c1[0] - c0[0]) * k) + "," + Math.round(c0[1] + (c1[1] - c0[1]) * k) + "," + Math.round(c0[2] + (c1[2] - c0[2]) * k) + "," + a + ")";
    }

    var blobs = [
      { x: 0.72, y: 0.35, r: 0.22, a: 0.95, sx: 0.031, sy: 0.023, p: 0 },
      { x: 0.55, y: 0.75, r: 0.18, a: 0.75, sx: 0.019, sy: 0.037, p: 2 },
      { x: 0.88, y: 0.68, r: 0.15, a: 0.8, sx: 0.043, sy: 0.017, p: 4 }
    ];

    var LEVELS = [];
    for (var lv = -1.0; lv <= 1.8001; lv += 0.2) LEVELS.push(Math.round(lv * 100) / 100);

    function resize() {
      var r = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cs = W < 700 ? 22 : 18;
      cols = Math.ceil(W / cs) + 1; rows = Math.ceil(H / cs) + 1;
      grid = new Float32Array(cols * rows);
      if (!running) draw();
    }

    function field(x, y) {
      var u = x / 260, v = y / 260;
      var s = 0.42 * Math.sin(u * 1.1 + t * 0.06) * Math.cos(v * 1.3 - t * 0.045)
            + 0.30 * Math.sin(u * 2.3 - v * 1.7 + t * 0.09)
            + 0.18 * Math.cos(u * 3.9 + v * 3.1 - t * 0.075);
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var bx = (b.x + 0.08 * Math.sin(t * b.sx + b.p)) * W;
        var by = (b.y + 0.08 * Math.cos(t * b.sy + b.p)) * H;
        var rr = b.r * Math.max(W, H);
        var dx = x - bx, dy = y - by;
        s += b.a * Math.exp(-(dx * dx + dy * dy) / (2 * rr * rr));
      }
      if (ptr.amp > 0.01) {
        var px = x - ptr.x, py = y - ptr.y, pr = 140;
        s += 1.1 * ptr.amp * Math.exp(-(px * px + py * py) / (2 * pr * pr));
      }
      return s;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var i, j;
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) grid[j * cols + i] = field(i * cs, j * cs);
      ctx.lineWidth = 1.15;
      for (var L = 0; L < LEVELS.length; L++) {
        var l = LEVELS[L];
        var f = L / (LEVELS.length - 1);
        ctx.strokeStyle = rampColor(f, (0.28 + 0.5 * f).toFixed(3));
        ctx.lineWidth = f > 0.75 ? 1.4 : 0.9;
        ctx.beginPath();
        for (j = 0; j < rows - 1; j++) {
          for (i = 0; i < cols - 1; i++) {
            var a = grid[j * cols + i], b = grid[j * cols + i + 1];
            var c = grid[(j + 1) * cols + i + 1], d = grid[(j + 1) * cols + i];
            var idx = (a > l ? 8 : 0) | (b > l ? 4 : 0) | (c > l ? 2 : 0) | (d > l ? 1 : 0);
            if (idx === 0 || idx === 15) continue;
            var x0 = i * cs, y0 = j * cs;
            var tX = x0 + cs * (l - a) / (b - a), tY = y0;
            var rX = x0 + cs, rY = y0 + cs * (l - b) / (c - b);
            var bX = x0 + cs * (l - d) / (c - d), bY = y0 + cs;
            var lX = x0, lY = y0 + cs * (l - a) / (d - a);
            switch (idx) {
              case 1: case 14: ctx.moveTo(lX, lY); ctx.lineTo(bX, bY); break;
              case 2: case 13: ctx.moveTo(bX, bY); ctx.lineTo(rX, rY); break;
              case 3: case 12: ctx.moveTo(lX, lY); ctx.lineTo(rX, rY); break;
              case 4: case 11: ctx.moveTo(tX, tY); ctx.lineTo(rX, rY); break;
              case 6: case 9: ctx.moveTo(tX, tY); ctx.lineTo(bX, bY); break;
              case 7: case 8: ctx.moveTo(tX, tY); ctx.lineTo(lX, lY); break;
              case 5: ctx.moveTo(tX, tY); ctx.lineTo(rX, rY); ctx.moveTo(lX, lY); ctx.lineTo(bX, bY); break;
              case 10: ctx.moveTo(tX, tY); ctx.lineTo(lX, lY); ctx.moveTo(bX, bY); ctx.lineTo(rX, rY); break;
            }
          }
        }
        ctx.stroke();
      }
      // "Detections": survey points where the surface is highest, drawn like map symbols
      ctx.lineWidth = 1.5;
      for (var k = 0; k < blobs.length; k++) {
        var bb = blobs[k];
        var cx = (bb.x + 0.08 * Math.sin(t * bb.sx + bb.p)) * W;
        var cy = (bb.y + 0.08 * Math.cos(t * bb.sy + bb.p)) * H;
        ctx.fillStyle = "#a85a12"; ctx.strokeStyle = "#f6f4ee";
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    function frame(ts) {
      if (!running) return;
      requestAnimationFrame(frame);
      if (ts - last < 33) return; // ~30 fps is plenty for contours
      var dt = last ? Math.min((ts - last) / 1000, 0.1) : 0.033;
      last = ts;
      t += dt * 6;
      ptr.x += (ptr.tx - ptr.x) * 0.12; ptr.y += (ptr.ty - ptr.y) * 0.12;
      ptr.target = (ts - ptr.lastMove < 1800) ? 1 : 0;
      ptr.amp += (ptr.target - ptr.amp) * 0.05;
      draw();
    }
    function start() { if (running || reduceMotion) return; running = true; last = 0; requestAnimationFrame(frame); }
    function stop() { running = false; }

    hero.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      ptr.tx = e.clientX - r.left; ptr.ty = e.clientY - r.top;
      if (ptr.x < -1000) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
      ptr.lastMove = performance.now();
    });
    window.addEventListener("resize", function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 150); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else if (visible) start();
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible && !document.hidden) start(); else stop();
      }).observe(hero);
    }
    resize();
    draw();
    start();
  })();

  /* -------------------------------------------------------------- projects */
  var projects = SITE.projects || [];
  var grid = $("#projectsGrid");
  var countEl = $("#projectCount");
  var currentFilter = "all";

  /* Cover art: a small illustration per project, drawn in the site's palette.
     These are illustrations, not project outputs, and say so. A project with
     an `image` field in data.js shows that picture instead. */
  var C = { mint: "#2f6b4f", sky: "#2f6f93", amber: "#a85a12", line: "rgba(29,38,34,.2)", dim: "rgba(29,38,34,.09)" };
  function rng(seedStr) {
    var s = 0;
    for (var i = 0; i < seedStr.length; i++) s = (s * 31 + seedStr.charCodeAt(i)) >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function f1(n) { return Math.round(n * 10) / 10; }
  function blob(cx, cy, r, wob, R, pts) {
    pts = pts || 9;
    var p = [];
    for (var i = 0; i < pts; i++) { var a = i / pts * Math.PI * 2, rr = r * (1 - wob / 2 + wob * R()); p.push([cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr]); }
    var d = "";
    for (var j = 0; j < pts; j++) {
      var a0 = p[j], a1 = p[(j + 1) % pts], m = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
      d += (j ? " Q" : "M" + f1((p[pts - 1][0] + a0[0]) / 2) + " " + f1((p[pts - 1][1] + a0[1]) / 2) + " Q") + f1(a0[0]) + " " + f1(a0[1]) + " " + f1(m[0]) + " " + f1(m[1]);
    }
    return d + "Z";
  }
  function contours(R, n) {
    var s = "";
    for (var i = 0; i < n; i++) {
      var y = 20 + i * (100 / n) + R() * 10, d = "M-10 " + f1(y);
      for (var x = 0; x <= 340; x += 40) d += " Q" + f1(x + 20) + " " + f1(y + (R() - .5) * 26) + " " + f1(x + 40) + " " + f1(y + (R() - .5) * 10);
      s += '<path d="' + d + '" fill="none" stroke="' + C.dim + '" stroke-width="1"/>';
    }
    return s;
  }
  var art = {
    iris: function (R) { // hexagon risk map
      var s = "", r = 11, w = r * Math.sqrt(3);
      for (var row = 0; row < 8; row++) for (var col = 0; col < 18; col++) {
        var x = 18 + col * w + (row % 2 ? w / 2 : 0), y = 10 + row * r * 1.5;
        var v = Math.max(0, Math.min(1, (x / 320) * .9 + (R() - .5) * .7));
        var hex = "";
        for (var k = 0; k < 6; k++) { var a = Math.PI / 180 * (60 * k - 30); hex += (k ? "L" : "M") + f1(x + r * .92 * Math.cos(a)) + " " + f1(y + r * .92 * Math.sin(a)); }
        s += '<path d="' + hex + 'Z" fill="' + (v > .66 ? C.amber : C.mint) + '" fill-opacity="' + f1(.12 + v * .55) + '"/>';
      }
      return s;
    },
    sof: function (R) { // five-step data architecture
      var s = contours(R, 4), x0 = 22, bw = 46, gap = 14;
      for (var i = 0; i < 5; i++) {
        var x = x0 + i * (bw + gap);
        s += '<rect x="' + x + '" y="44" width="' + bw + '" height="40" rx="8" fill="rgba(47,107,79,' + (.06 + i * .04) + ')" stroke="' + (i === 4 ? C.amber : C.mint) + '" stroke-opacity=".7"/>';
        s += '<path d="M' + (x + 10) + ' 58h' + (bw - 20) + 'M' + (x + 10) + ' 66h' + (bw - 26) + 'M' + (x + 10) + ' 74h' + (bw - 32) + '" stroke="' + C.line + '" stroke-width="3" stroke-linecap="round"/>';
        if (i < 4) s += '<path d="M' + (x + bw + 3) + ' 64h' + (gap - 6) + '" stroke="' + C.mint + '" stroke-width="1.5" marker-end="url(#ah)"/>';
      }
      return '<defs><marker id="ah" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" fill="' + C.mint + '"/></marker></defs>' + s;
    },
    watershed: function (R) { // canopy change grid with a river and reservoir
      var s = "";
      for (var y = 0; y < 128; y += 12) for (var x = 0; x < 320; x += 12) {
        var loss = R() < .1;
        s += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="10" height="10" rx="2" fill="' + (loss ? C.amber : C.mint) + '" fill-opacity="' + f1(loss ? .55 : .1 + R() * .3) + '"/>';
      }
      s += '<path d="M-5 96 Q60 70 110 80 T210 58 T330 40" fill="none" stroke="' + C.sky + '" stroke-width="4" stroke-linecap="round" stroke-opacity=".85"/>';
      s += '<ellipse cx="236" cy="56" rx="26" ry="11" fill="' + C.sky + '" fill-opacity=".55"/>';
      return s;
    },
    holobiont: function (R) { // beetle range and fungal range overlapping
      return contours(R, 5) +
        '<path d="' + blob(130, 64, 34, .5, R) + '" fill="' + C.mint + '" fill-opacity=".22" stroke="' + C.mint + '" stroke-opacity=".8"/>' +
        '<path d="' + blob(190, 62, 30, .5, R) + '" fill="' + C.sky + '" fill-opacity=".2" stroke="' + C.sky + '" stroke-opacity=".8"/>';
    },
    bbhub: function (R) { // a portal: map panel and dashboard
      var s = '<rect x="16" y="12" width="288" height="104" rx="8" fill="#ffffff" stroke="' + C.line + '"/>' +
        '<path d="M16 26h288" stroke="' + C.line + '"/><circle cx="26" cy="19" r="2.5" fill="' + C.line + '"/><circle cx="35" cy="19" r="2.5" fill="' + C.line + '"/>' +
        '<rect x="24" y="34" width="176" height="74" rx="5" fill="rgba(47,107,79,.06)"/>';
      for (var i = 0; i < 6; i++) s += '<path d="' + blob(40 + R() * 140, 48 + R() * 46, 5 + R() * 9, .6, R, 7) + '" fill="' + C.amber + '" fill-opacity="' + f1(.3 + R() * .45) + '"/>';
      for (var b = 0; b < 4; b++) { var bw = 28 + R() * 62; s += '<rect x="210" y="' + (38 + b * 17) + '" width="' + f1(bw) + '" height="9" rx="3" fill="' + C.mint + '" fill-opacity=".6"/>'; }
      return s;
    },
    forecast: function (R) { // satellite time series with a drop
      var s = '<path d="M20 108h290" stroke="' + C.line + '"/><path d="M178 16v92" stroke="' + C.amber + '" stroke-dasharray="4 4"/>';
      for (var k = 0; k < 5; k++) {
        var d = "", base = 40 + k * 3;
        for (var x = 20; x <= 310; x += 10) { var y = x < 178 ? base + (R() - .5) * 8 : base + 42 - Math.min(30, (x - 178) * .18) + (R() - .5) * 8; d += (x === 20 ? "M" : "L") + x + " " + f1(y); }
        s += '<path d="' + d + '" fill="none" stroke="' + (k === 0 ? "#1d2622" : C.sky) + '" stroke-opacity="' + (k === 0 ? .9 : .45) + '" stroke-width="' + (k === 0 ? 2 : 1.2) + '"/>';
      }
      return s;
    },
    cost: function (R) { // bar chart of pest costs
      var s = '<path d="M20 110h290" stroke="' + C.line + '"/>', n = 11;
      for (var i = 0; i < n; i++) {
        var hgt = 16 + (n - i) * 7 + R() * 10, x = 26 + i * 26;
        s += '<rect x="' + x + '" y="' + f1(110 - hgt) + '" width="17" height="' + f1(hgt) + '" rx="3" fill="' + (i < 2 ? C.amber : C.mint) + '" fill-opacity="' + (i < 2 ? .85 : .45) + '"/>';
      }
      return s;
    },
    cropsdm: function (R) { // range expanding across a region
      var s = contours(R, 4);
      for (var k = 4; k >= 1; k--) s += '<path d="' + blob(90, 70, 10 + k * 13, .25, R) + '" fill="none" stroke="' + (k === 4 ? C.amber : C.mint) + '" stroke-opacity="' + f1(.25 + (4 - k) * .2) + '" stroke-dasharray="' + (k === 4 ? "5 4" : "0") + '"/>';
      for (var i = 0; i < 26; i++) s += '<circle cx="' + f1(40 + R() * 150) + '" cy="' + f1(30 + R() * 80) + '" r="2" fill="#1d2622" fill-opacity=".55"/>';
      return s;
    },
    dodm: function (R) { // outbreak footprints shifting year by year
      var s = contours(R, 4);
      for (var y = 0; y < 6; y++) s += '<path d="' + blob(70 + y * 36, 66 + (R() - .5) * 20, 14 + R() * 8, .55, R) + '" fill="' + C.amber + '" fill-opacity="' + f1(.1 + y * .12) + '" stroke="' + C.amber + '" stroke-opacity="' + f1(.2 + y * .13) + '"/>';
      return s;
    },
    oldgrowth: function (R) { // a mesh of reconciled polygons
      var pts = [], cols = 12, rows = 6, s = "";
      for (var r = 0; r <= rows; r++) for (var c = 0; c <= cols; c++) pts.push([c * 28 - 8 + (R() - .5) * 16, r * 22 - 2 + (R() - .5) * 12]);
      for (var r2 = 0; r2 < rows; r2++) for (var c2 = 0; c2 < cols; c2++) {
        var a = pts[r2 * (cols + 1) + c2], b = pts[r2 * (cols + 1) + c2 + 1], d = pts[(r2 + 1) * (cols + 1) + c2 + 1], e = pts[(r2 + 1) * (cols + 1) + c2];
        var on = R() < .28;
        s += '<path d="M' + f1(a[0]) + " " + f1(a[1]) + "L" + f1(b[0]) + " " + f1(b[1]) + "L" + f1(d[0]) + " " + f1(d[1]) + "L" + f1(e[0]) + " " + f1(e[1]) + 'Z" fill="' + (on ? C.mint : "none") + '" fill-opacity="' + (on ? f1(.2 + R() * .35) : 0) + '" stroke="' + C.line + '"/>';
      }
      return s;
    },
    biosafe: function (R) { // a globe with invasion risk points
      var s = '<ellipse cx="160" cy="64" rx="120" ry="52" fill="rgba(47,111,147,.06)" stroke="' + C.line + '"/>';
      for (var i = 1; i < 4; i++) s += '<ellipse cx="160" cy="64" rx="' + (120 - i * 30) + '" ry="52" fill="none" stroke="' + C.line + '"/>';
      for (var j = -2; j <= 2; j++) s += '<path d="M' + f1(160 - 120 * Math.sqrt(1 - Math.pow(j * 20 / 52, 2))) + " " + (64 + j * 20) + "H" + f1(160 + 120 * Math.sqrt(1 - Math.pow(j * 20 / 52, 2))) + '" stroke="' + C.line + '"/>';
      for (var k = 0; k < 30; k++) {
        var a = R() * Math.PI * 2, rr = Math.sqrt(R()) * .9;
        s += '<circle cx="' + f1(160 + Math.cos(a) * 120 * rr) + '" cy="' + f1(64 + Math.sin(a) * 52 * rr) + '" r="' + f1(1.5 + R() * 2.5) + '" fill="' + (R() < .3 ? C.amber : C.mint) + '" fill-opacity=".8"/>';
      }
      return s;
    }
  };
  function cover(p) {
    if (p.image) return '<span class="pcover"><img src="' + esc(p.image) + '" alt="" loading="lazy"></span>';
    var draw = art[p.id];
    if (!draw) return "";
    return '<span class="pcover" aria-hidden="true"><svg viewBox="0 0 320 128" preserveAspectRatio="xMidYMid slice">' + draw(rng(p.id)) + '</svg><span class="pcover-tag">Illustration</span></span>';
  }

  function projectCard(p) {
    var badge = p.status === "current"
      ? '<span class="badge current"><span class="live-dot"></span>Current</span>'
      : '<span class="badge completed">Completed</span>';
    return '<button type="button" class="project reveal" data-id="' + esc(p.id) + '" data-status="' + esc(p.status) + '" data-sectors="' + esc(p.sectors.join(" ")) + '" aria-haspopup="dialog">' +
      cover(p) +
      '<span class="project-top">' + badge + '<span class="years">' + esc(p.years) + '</span></span>' +
      '<span class="ptitle">' + esc(p.title) + '</span>' +
      '<span class="summary">' + esc(p.summary) + '</span>' +
      '<span class="sectors">' + p.sectors.map(function (s) { return "<span>" + esc(s) + "</span>"; }).join("") + '</span>' +
      '<span class="metric"><b>' + esc(p.metric.value) + '</b><span>' + esc(p.metric.label) + '</span></span>' +
      '<span class="more">Read the story <span aria-hidden="true">→</span></span>' +
      '</button>';
  }
  // Strongest work first: consulting projects, then the best-known results.
  // Under "All", only the first PROJECT_LIMIT show until "Show all" is pressed.
  var PROJECT_FIRST = ["sof", "watershed", "iris", "bbhub", "forecast", "cost"];
  var PROJECT_LIMIT = 6;
  var expanded = false;
  var moreBtn = $("#projectsMore");
  if (grid) {
    var ordered = PROJECT_FIRST.map(function (id) { return projects.filter(function (p) { return p.id === id; })[0]; })
      .filter(Boolean)
      .concat(projects.filter(function (p) { return PROJECT_FIRST.indexOf(p.id) === -1; }));
    grid.innerHTML = ordered.map(projectCard).join("");
  }
  function visibleProjects() {
    return $$(".project", grid).filter(function (el) { return !el.classList.contains("is-hidden"); });
  }
  function applyFilter(f, initial) {
    currentFilter = f;
    var matched = 0;
    $$(".project", grid).forEach(function (el) {
      var match = f === "all" || el.getAttribute("data-status") === f || el.getAttribute("data-sectors").split(" ").indexOf(f) !== -1;
      var show = match && (f !== "all" || expanded || matched < PROJECT_LIMIT);
      if (match) matched++;
      el.classList.toggle("is-hidden", !show);
      if (show && !initial) { el.style.transitionDelay = "0ms"; el.classList.add("is-in"); }
    });
    var n = visibleProjects().length;
    countEl.textContent = "Showing " + n + " of " + projects.length + " projects";
    if (moreBtn) {
      moreBtn.hidden = !(f === "all" && !expanded && projects.length > PROJECT_LIMIT);
      moreBtn.textContent = "Show all " + projects.length + " projects";
    }
  }
  if (moreBtn) moreBtn.addEventListener("click", function () {
    expanded = true;
    applyFilter("all");
    var next = $$(".project", grid)[PROJECT_LIMIT];
    if (next) next.focus();
  });

  // Sector service lists: the strongest three show, the rest fold away
  $$(".agri-services").forEach(function (list) {
    var cards = $$(".asvc", list);
    if (cards.length <= 3) return;
    var extra = cards.slice(3);
    extra.forEach(function (c) { c.hidden = true; });
    var b = document.createElement("button");
    b.type = "button"; b.className = "show-more";
    b.setAttribute("aria-expanded", "false");
    b.textContent = "Show all " + cards.length + " services";
    list.parentNode.insertBefore(b, list.nextSibling);
    b.addEventListener("click", function () {
      var open = b.getAttribute("aria-expanded") === "true";
      extra.forEach(function (c) { c.hidden = open; if (!open) c.classList.add("is-in"); });
      b.setAttribute("aria-expanded", open ? "false" : "true");
      b.textContent = open ? "Show all " + cards.length + " services" : "Show fewer services";
    });
  });
  $$("#projects .chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      $$("#projects .chip").forEach(function (c) { c.classList.remove("is-on"); c.setAttribute("aria-pressed", "false"); });
      chip.classList.add("is-on"); chip.setAttribute("aria-pressed", "true");
      applyFilter(chip.getAttribute("data-filter"));
    });
  });
  if (grid) applyFilter("all", true);

  // Modal
  var modal = $("#projectModal");
  var modalBody = $("#modalBody");
  var lastFocus = null;
  var openId = null;
  function list(items) { return "<ul>" + items.map(function (x) { return "<li>" + rich(x) + "</li>"; }).join("") + "</ul>"; }
  function renderModal(p) {
    var vis = visibleProjects().map(function (el) { return el.getAttribute("data-id"); });
    var pos = vis.indexOf(p.id);
    var prev = pos > 0 ? vis[pos - 1] : null;
    var next = pos >= 0 && pos < vis.length - 1 ? vis[pos + 1] : null;
    var byId = function (id) { for (var i = 0; i < projects.length; i++) if (projects[i].id === id) return projects[i]; return null; };
    var badge = p.status === "current"
      ? '<span class="badge current"><span class="live-dot"></span>Current</span>'
      : '<span class="badge completed">Completed</span>';
    modalBody.innerHTML =
      badge +
      '<h2 id="modalTitle">' + esc(p.title) + "</h2>" +
      '<p>' + esc(p.summary) + "</p>" +
      '<dl class="meta"><dt>Role</dt><dd>' + esc(p.role) + "</dd><dt>With</dt><dd>" + esc(p.with) + "</dd><dt>When</dt><dd>" + esc(p.years) + "</dd></dl>" +
      "<h3>The challenge</h3><p>" + esc(p.challenge) + "</p>" +
      "<h3>" + (p.status === "current" ? "What I'm delivering" : "What I did") + "</h3>" + list(p.did) +
      '<h3>' + (p.status === "current" ? "Outcome so far" : "Outcome") + '</h3><div class="outcome">' + list(p.outcome) + "</div>" +
      '<h3>Tools &amp; methods</h3><div class="tools">' + p.tools.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>" +
      '<div class="modal-nav">' +
        (prev ? '<button type="button" class="btn btn-ghost btn-small" data-goto="' + esc(prev) + '">← ' + esc(byId(prev).title) + "</button>" : "<span></span>") +
        (next ? '<button type="button" class="btn btn-ghost btn-small" data-goto="' + esc(next) + '">' + esc(byId(next).title) + " →</button>" : "<span></span>") +
      "</div>";
    openId = p.id;
  }
  function openProject(id) {
    var p = null;
    for (var i = 0; i < projects.length; i++) if (projects[i].id === id) p = projects[i];
    if (!p) return;
    renderModal(p);
    if (!modal.open) {
      lastFocus = document.activeElement;
      if (typeof modal.showModal === "function") modal.showModal(); else modal.setAttribute("open", "");
      document.body.classList.add("modal-open");
    }
    modal.scrollTop = 0;
    $("#modalClose").focus();
  }
  function closeModal() {
    if (typeof modal.close === "function" && modal.open) modal.close(); else modal.removeAttribute("open");
  }
  if (modal) {
    modal.addEventListener("close", function () {
      document.body.classList.remove("modal-open");
      openId = null;
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    });
    $("#modalClose").addEventListener("click", closeModal);
    modal.addEventListener("click", function (e) {
      if (e.target === modal) closeModal();
      var go = e.target.closest ? e.target.closest("[data-goto]") : null;
      if (go) {
        openProject(go.getAttribute("data-goto"));
        var card = grid.querySelector('[data-id="' + go.getAttribute("data-goto") + '"]');
        if (card) lastFocus = card;
      }
    });
    if (typeof modal.showModal !== "function") {
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.hasAttribute("open")) { closeModal(); modal.dispatchEvent(new Event("close")); } });
    }
  }
  if (grid) grid.addEventListener("click", function (e) {
    var card = e.target.closest(".project");
    if (card) openProject(card.getAttribute("data-id"));
  });

  /* --------------------------------------------------- SDM interactive lab */
  (function sdmLab() {
    var canvas = $("#sdmCanvas");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var C = 144, R = 96, N = C * R;            // model grid
    var SCALE = canvas.width / C;              // 5 px per cell on a 720 x 480 canvas
    var KM_NS = 1500;                          // illustrative north-south extent
    var off = document.createElement("canvas"); off.width = C; off.height = R;
    var octx = off.getContext("2d");
    var img = octx.createImageData(C, R);

    var elev = new Float32Array(N), base = new Float32Array(N), mod = new Float32Array(N), land = new Uint8Array(N), shade = new Float32Array(N);
    var latN = new Float32Array(N);
    var i, x, y;
    for (y = 0; y < R; y++) {
      for (x = 0; x < C; x++) {
        i = y * C + x;
        var u = x / (C - 1), v = y / (R - 1);
        var ln = 1 - v; latN[i] = ln;
        var coast = 0.07 + 0.03 * Math.sin(v * 11) + 0.018 * Math.sin(v * 27 + 1.3);
        land[i] = u > coast ? 1 : 0;
        var ridge = 0.27 + 0.045 * Math.sin(v * 6.5) + 0.02 * Math.sin(v * 17);
        var main = 2700 * Math.exp(-Math.pow(u - ridge, 2) / (2 * 0.06 * 0.06)) * (0.7 + 0.3 * Math.sin(v * 9 + 1));
        var east = 1300 * Math.exp(-Math.pow(u - 0.78, 2) / (2 * 0.07 * 0.07)) * (0.5 + 0.5 * Math.sin(v * 5 + 2.2)) * (ln > 0.45 ? 1 : 0.55);
        var rough = 110 * Math.sin(u * 23 + v * 9) * Math.cos(v * 17 - u * 5) + 50 * Math.sin(u * 41 - v * 31);
        elev[i] = land[i] ? Math.max(0, 250 + main + east + rough + 300 * u) : 0;
        base[i] = 14.5 - 19 * ln + 0.7 * Math.sin(u * 5 + v * 3 + 0.4);
        mod[i] = 0.9 + 0.1 * Math.sin(u * 7 + 2) * Math.cos(v * 6 + 1);
      }
    }
    for (y = 0; y < R; y++) for (x = 0; x < C; x++) {
      i = y * C + x;
      var e1 = elev[y * C + Math.max(0, x - 1)], e2 = elev[y * C + Math.min(C - 1, x + 1)];
      var e3 = elev[Math.max(0, y - 1) * C + x], e4 = elev[Math.min(R - 1, y + 1) * C + x];
      shade[i] = clamp(1 + ((e1 - e2) + (e3 - e4)) * 0.00042, 0.7, 1.25);
    }

    var SPECIES = {
      cold: { opt: 1.5, w: 3.3 },
      warm: { opt: 12.5, w: 3.6 }
    };
    // One hue per species so the two maps never look alike: blue for the cold-adapted
    // beetle, orange for the warm-adapted aphid. Light = unsuitable, dark = highly suitable.
    var RAMPS = {
      cold: [[236, 233, 223], [196, 216, 230], [118, 168, 205], [44, 108, 164], [14, 58, 108]],
      warm: [[236, 233, 223], [245, 214, 172], [230, 150, 80], [186, 92, 26], [116, 50, 10]]
    };
    var ramp = RAMPS.cold;
    var legendBar = $(".lab-legend i");
    function paintLegend() {
      if (!legendBar) return;
      legendBar.style.background = "linear-gradient(90deg," + ramp.map(function (c) { return "rgb(" + c.join(",") + ")"; }).join(",") + ")";
    }
    function rc(f) {
      f = clamp(f, 0, 1) * (ramp.length - 1);
      var k = Math.floor(f), t = f - k, a = ramp[k], b = ramp[Math.min(k + 1, ramp.length - 1)];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }

    function suitability(sp, warm, out) {
      var s = SPECIES[sp];
      for (var k = 0; k < N; k++) {
        if (!land[k]) { out[k] = 0; continue; }
        var T = base[k] - 0.0065 * elev[k] + warm;
        var z = (T - s.opt) / s.w;
        out[k] = Math.exp(-0.5 * z * z) * mod[k];
      }
      return out;
    }
    function stats(S) {
      var n = 0, landN = 0, lat = 0, el = 0;
      for (var k = 0; k < N; k++) {
        if (!land[k]) continue;
        landN++;
        if (S[k] >= 0.5) { n++; lat += latN[k]; el += elev[k]; }
      }
      return { pct: landN ? (n / landN) * 100 : 0, n: n, lat: n ? lat / n : null, elev: n ? el / n : null };
    }

    var S = new Float32Array(N), S0 = new Float32Array(N);
    var spSel = "cold", warming = 0;
    var slider = $("#warming"), out = $("#warmOut"), todayBox = $("#showToday");

    function contour(field, level) {
      ctx.beginPath();
      for (var yy = 0; yy < R - 1; yy++) for (var xx = 0; xx < C - 1; xx++) {
        var a = field[yy * C + xx], b = field[yy * C + xx + 1], c = field[(yy + 1) * C + xx + 1], d = field[(yy + 1) * C + xx];
        var idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        var x0 = (xx + 0.5) * SCALE, y0 = (yy + 0.5) * SCALE, s = SCALE;
        var tX = x0 + s * (level - a) / (b - a), tY = y0;
        var rX = x0 + s, rY = y0 + s * (level - b) / (c - b);
        var bX = x0 + s * (level - d) / (c - d), bY = y0 + s;
        var lX = x0, lY = y0 + s * (level - a) / (d - a);
        switch (idx) {
          case 1: case 14: ctx.moveTo(lX, lY); ctx.lineTo(bX, bY); break;
          case 2: case 13: ctx.moveTo(bX, bY); ctx.lineTo(rX, rY); break;
          case 3: case 12: ctx.moveTo(lX, lY); ctx.lineTo(rX, rY); break;
          case 4: case 11: ctx.moveTo(tX, tY); ctx.lineTo(rX, rY); break;
          case 6: case 9: ctx.moveTo(tX, tY); ctx.lineTo(bX, bY); break;
          case 7: case 8: ctx.moveTo(tX, tY); ctx.lineTo(lX, lY); break;
          case 5: ctx.moveTo(tX, tY); ctx.lineTo(rX, rY); ctx.moveTo(lX, lY); ctx.lineTo(bX, bY); break;
          case 10: ctx.moveTo(tX, tY); ctx.lineTo(lX, lY); ctx.moveTo(bX, bY); ctx.lineTo(rX, rY); break;
        }
      }
      ctx.stroke();
    }

    function render() {
      suitability(spSel, 0, S0);
      suitability(spSel, warming, S);
      var d = img.data;
      for (var k = 0; k < N; k++) {
        var p = k * 4;
        if (!land[k]) { d[p] = 205; d[p + 1] = 220; d[p + 2] = 226; d[p + 3] = 255; continue; }
        var c = rc(S[k]), sh = shade[k];
        d[p] = clamp(c[0] * sh, 0, 255); d[p + 1] = clamp(c[1] * sh, 0, 255); d[p + 2] = clamp(c[2] * sh, 0, 255); d[p + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

      // latitude guides
      ctx.strokeStyle = "rgba(29,38,34,0.12)"; ctx.lineWidth = 1; ctx.setLineDash([]);
      for (var g = 1; g < 4; g++) { var gy = Math.round(canvas.height * g / 4) + 0.5; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(canvas.width, gy); ctx.stroke(); }

      if (todayBox.checked) {
        // The contour is drawn as ~5 px cell segments and the dash restarts on each,
        // so a short pattern is needed for the line to read as dashed
        ctx.strokeStyle = "rgba(29,38,34,0.9)"; ctx.lineWidth = 2; ctx.setLineDash([2.5, 2.5]);
        contour(S0, 0.5);
        ctx.setLineDash([]);
      }
      // Warmed range: a white casing under a dark line reads on both light and dark cells
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 4.5;
      contour(S, 0.5);
      ctx.strokeStyle = "#1d2622"; ctx.lineWidth = 2;
      contour(S, 0.5);

      // stats
      var s0 = stats(S0), s1 = stats(S);
      $("#statArea").textContent = s1.pct.toFixed(1) + "%";
      var areaDelta = s0.n ? ((s1.n - s0.n) / s0.n) * 100 : 0;
      $("#statAreaDelta").textContent = warming === 0 ? "of the land is suitable today" : (areaDelta >= 0 ? "+" : "−") + Math.abs(areaDelta).toFixed(0) + "% vs today";
      if (s1.lat !== null && s0.lat !== null) {
        var km = Math.round((s1.lat - s0.lat) * KM_NS);
        $("#statShift").textContent = (km === 0 ? "" : km > 0 ? "+" : "−") + Math.abs(km).toLocaleString("en-CA") + " km";
        var de = s1.elev - s0.elev;
        $("#statElev").textContent = Math.round(s1.elev).toLocaleString("en-CA") + " m";
        $("#statElevDelta").textContent = warming === 0 ? "above sea level" : (de >= 0 ? "+" : "−") + Math.abs(Math.round(de)) + " m vs today";
      } else {
        $("#statShift").textContent = "-";
        $("#statElev").textContent = "-";
        $("#statElevDelta").textContent = "no suitable habitat left";
      }
    }

    function setWarming(v) {
      warming = Math.round(v * 100) / 100;
      slider.value = String(warming);
      out.textContent = "+" + warming.toFixed(1) + " °C";
      slider.style.setProperty("--fill", (warming / 4) * 100 + "%");
      slider.setAttribute("aria-valuetext", "plus " + warming.toFixed(1) + " degrees Celsius");
      render();
    }
    slider.addEventListener("input", function () { stopAnim(); setWarming(parseFloat(slider.value)); });
    todayBox.addEventListener("change", render);
    $$('input[name="species"]').forEach(function (r) {
      r.addEventListener("change", function () { if (r.checked) { spSel = r.value; ramp = RAMPS[spSel]; paintLegend(); render(); } });
    });

    var anim = null, playBtn = $("#playWarming");
    function stopAnim() { if (anim) { cancelAnimationFrame(anim); anim = null; playBtn.textContent = "▶ Animate 0 → 4 °C"; } }
    playBtn.addEventListener("click", function () {
      if (anim) { stopAnim(); return; }
      if (reduceMotion) { setWarming(4); return; }
      var t0 = null;
      playBtn.textContent = "❚❚ Pause";
      function step(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min((ts - t0) / 5000, 1);
        setWarming(Math.round(p * 4 * 20) / 20);
        if (p < 1) anim = requestAnimationFrame(step); else { anim = null; playBtn.textContent = "▶ Animate 0 → 4 °C"; }
      }
      anim = requestAnimationFrame(step);
    });
    var spChecked = $('input[name="species"]:checked');
    if (spChecked && RAMPS[spChecked.value]) { spSel = spChecked.value; ramp = RAMPS[spSel]; }
    paintLegend();
    setWarming(0);
  })();

  /* ---------------------------------------------------------- grant chart */
  (function grants() {
    var data = SITE.grants || [];
    var host = $("#grantBars");
    if (!host || !data.length) return;
    var max = Math.max.apply(null, data.map(function (g) { return g.amount; }));
    var fmt = function (n) { return "$" + n.toLocaleString("en-CA"); };
    var short = function (n) { return n >= 1000 ? "$" + Math.round(n / 1000) + "K" : "$" + n; };
    host.innerHTML = data.map(function (g, k) {
      return '<div class="bar" tabindex="0" data-k="' + k + '" aria-label="' + esc(g.funder + ", " + g.years + ": " + fmt(g.amount) + " for " + g.title) + '">' +
        '<div class="bar-label"><span>' + esc(g.funder) + '</span><span class="amt">' + short(g.amount) + "</span></div>" +
        '<div class="bar-track"><div class="bar-fill" data-w="' + (g.amount / max * 100).toFixed(2) + '"></div></div>' +
        '<div class="bar-sub">' + esc(g.years) + " · " + esc(g.title) + "</div></div>";
    }).join("");
    var tb = $("#grantTable tbody");
    tb.innerHTML = data.map(function (g) {
      return "<tr><td>" + esc(g.years) + "</td><td>" + esc(g.funder) + "</td><td>" + esc(g.title) + '</td><td class="num">' + fmt(g.amount) + "</td></tr>";
    }).join("") + '<tr><td colspan="3"><b>Total</b></td><td class="num"><b>' + fmt(data.reduce(function (s, g) { return s + g.amount; }, 0)) + "</b></td></tr>";

    function grow() { $$(".bar-fill", host).forEach(function (f) { f.style.width = f.getAttribute("data-w") + "%"; }); }
    if (reduceMotion || !("IntersectionObserver" in window)) grow();
    else {
      var o = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { grow(); o.disconnect(); } }, { threshold: 0.3 });
      o.observe(host);
    }

    var tip = document.createElement("div");
    tip.className = "tip"; tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);
    function show(bar, cx, cy) {
      var g = data[+bar.getAttribute("data-k")];
      tip.innerHTML = "<b>" + fmt(g.amount) + " CAD</b><span>" + esc(g.funder) + " · " + esc(g.years) + "<br>" + esc(g.title) + "</span>";
      tip.classList.add("on");
      var w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = clamp(cx + 14, 8, window.innerWidth - w - 8) + "px";
      tip.style.top = clamp(cy - h - 12, 8, window.innerHeight - h - 8) + "px";
    }
    function hide() { tip.classList.remove("on"); }
    $$(".bar", host).forEach(function (bar) {
      bar.addEventListener("pointermove", function (e) { show(bar, e.clientX, e.clientY); });
      bar.addEventListener("pointerleave", hide);
      bar.addEventListener("focus", function () { var r = bar.getBoundingClientRect(); show(bar, r.left + r.width * 0.5, r.top); });
      bar.addEventListener("blur", hide);
    });
    window.addEventListener("scroll", hide, { passive: true });
  })();

  /* ---------------------------------------------------------- publications */
  (function pubs() {
    var data = SITE.publications || [];
    var listEl = $("#pubList"), search = $("#pubSearch"), countP = $("#pubCount");
    if (!listEl) return;
    var topic = "all";
    function hl(text, q) {
      var safe = rich(text);
      if (!q) return safe;
      var re = new RegExp("(" + esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![^<]*>)", "ig");
      return safe.replace(re, "<mark>$1</mark>");
    }
    function authors(a, q) {
      return hl(a, q).replace(/Srivastava, V\.(\*?)/g, "<strong>Srivastava, V.$1</strong>");
    }
    function render() {
      var q = (search.value || "").trim();
      var ql = q.toLowerCase();
      var rows = data.filter(function (p) {
        if (topic !== "all" && p.topic !== topic) return false;
        if (!ql) return true;
        return plain(p.title + " " + p.authors + " " + p.venue + " " + p.year).toLowerCase().indexOf(ql) !== -1;
      });
      listEl.innerHTML = rows.length ? rows.map(function (p) {
        // Published papers link to their DOI; a manuscript in review has none yet
        var title = p.doi
          ? '<a class="pub-title" href="https://doi.org/' + encodeURI(p.doi) + '" target="_blank" rel="noopener">' + hl(p.title, q) + "</a>"
          : '<span class="pub-title">' + hl(p.title, q) + "</span>";
        var tag = /^Srivastava, V\./.test(p.authors) ? '<span class="pub-tag">First author</span>'
          : (p.note && /shared first/i.test(p.note) ? '<span class="pub-tag">Shared first author</span>' : "");
        return '<li class="pub"><span class="pub-year">' + esc(p.year) + "</span><div>" + title +
          '<p class="pub-authors">' + authors(p.authors, q) + "</p>" +
          '<p class="pub-venue">' + hl(p.venue, q) + (p.note ? " · " + esc(p.note) : "") + tag + "</p></div></li>";
      }).join("") : '<li class="empty">No publications match that search.</li>';
      countP.textContent = "Showing " + rows.length + " of " + data.length + " (" +
        data.filter(function (p) { return typeof p.year === "number"; }).length + " published, " +
        data.filter(function (p) { return typeof p.year !== "number"; }).length + " in review)";
    }
    search.addEventListener("input", render);
    $$("#research .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        $$("#research .chip").forEach(function (c) { c.classList.remove("is-on"); c.setAttribute("aria-pressed", "false"); });
        chip.classList.add("is-on"); chip.setAttribute("aria-pressed", "true");
        topic = chip.getAttribute("data-topic");
        render();
      });
    });
    render();
  })();

  /* -------------------------------------------------------------- timeline */
  (function timeline() {
    var host = $("#timeline");
    var data = SITE.timeline || [];
    if (!host) return;
    var key = document.createElement("div");
    key.className = "tl-key reveal";
    key.innerHTML = '<span><i></i>FutureSkill Lab</span><span class="k-gov"><i></i>Government</span><span class="k-academic"><i></i>Academic</span>';
    host.parentNode.insertBefore(key, host);
    host.innerHTML = data.map(function (t) {
      return '<li class="tl reveal ' + esc(t.kind) + '"><div class="tl-card"><span class="tl-years">' + esc(t.years) + "</span><h4>" + esc(t.title) + '</h4><div class="tl-org">' + esc(t.org) + "</div><p>" + esc(t.text) + "</p></div></li>";
    }).join("");
    // The six most recent roles show; earlier ones fold away
    var SHOW = 6, items = $$(".tl", host), extra = items.slice(SHOW);
    if (!extra.length) return;
    extra.forEach(function (li) { li.hidden = true; });
    var b = document.createElement("button");
    b.type = "button"; b.className = "show-more";
    b.setAttribute("aria-expanded", "false");
    b.textContent = "Show full career path";
    host.parentNode.insertBefore(b, host.nextSibling);
    b.addEventListener("click", function () {
      var open = b.getAttribute("aria-expanded") === "true";
      extra.forEach(function (li) { li.hidden = open; if (!open) li.classList.add("is-in"); });
      b.setAttribute("aria-expanded", open ? "false" : "true");
      b.textContent = open ? "Show full career path" : "Show less";
    });
  })();

  /* --------------------------------------------------------------- contact */
  (function contact() {
    var c = SITE.contact || {};
    var email = c.emailUser && c.emailDomain ? c.emailUser + "@" + c.emailDomain : "";
    var link = $("#emailLink");
    if (link && email) { link.href = "mailto:" + email; link.textContent = email; }
    var loc = $("#locationText");
    if (loc && c.location) loc.textContent = c.location;

    // Many visitors use webmail or a work PC with no email app, so a mailto
    // link alone can silently do nothing. Offer copy buttons as a fallback.
    function copyText(text, btn) {
      var label = btn.getAttribute("data-label") || btn.textContent;
      btn.setAttribute("data-label", label);
      function done() { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = label; }, 1600); }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.top = "0"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { if (document.execCommand("copy")) done(); } catch (err) { /* leave the label as is */ }
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    }
    var copyEmail = $("#copyEmail");
    if (copyEmail && email) {
      copyEmail.hidden = false;
      copyEmail.addEventListener("click", function () { copyText(email, copyEmail); });
    }

    // Optional booking page: every "free call" button opens it instead of the form
    if (c.bookingUrl && /^https:\/\//.test(c.bookingUrl)) {
      $$('a[data-topic="A free 30-minute discovery call"]').forEach(function (a) {
        a.href = c.bookingUrl; a.target = "_blank"; a.rel = "noopener";
      });
      var bookRow = $("#bookRow"), bookLink = $("#bookLink");
      if (bookRow && bookLink) { bookLink.href = c.bookingUrl; bookRow.hidden = false; }
    }

    var form = $("#contactForm");
    if (!form) return;
    var lastMessage = "";
    var copyMsg = $("#copyMsg");
    if (copyMsg) copyMsg.addEventListener("click", function () { copyText(lastMessage, copyMsg); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#fName"), msg = $("#fMsg"), org = $("#fOrg"), topic = $("#fTopic");
      var ok = true;
      [name, msg].forEach(function (f) {
        var bad = !f.value.trim();
        f.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad) ok = false;
      });
      $("#formError").hidden = ok;
      if (!ok) { (name.value.trim() ? msg : name).focus(); return; }
      var subject = "Enquiry: " + topic.value;
      var body = "Hello Vivek,\n\n" + msg.value.trim() + "\n\n" + name.value.trim() + (org.value.trim() ? "\n" + org.value.trim() : "");
      lastMessage = "To: " + email + "\nSubject: " + subject + "\n\n" + body;
      var sent = $("#formSent"), sentEmail = $("#sentEmail");
      if (sentEmail) sentEmail.textContent = email;
      if (sent) sent.hidden = false;
      window.location.href = "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    });
  })();

  /* ------------------------------------------------------- finishing touches */

  // Muted background videos: play only while on screen, never for visitors who ask
  // for reduced motion or data saving (they see the poster and can press play),
  // and always with a pause button (WCAG 2.2.2).
  (function videos() {
    var vids = $$("video.auto-video");
    var saveData = !!(navigator.connection && navigator.connection.saveData);
    vids.forEach(function (v) {
      var btn = v.parentNode.querySelector(".vid-toggle");
      var held = reduceMotion || saveData;
      function setBtn() {
        if (!btn) return;
        btn.setAttribute("aria-label", v.paused ? "Play video" : "Pause video");
        btn.firstChild.textContent = v.paused ? "▶" : "❚❚";
      }
      function tryPlay() { var p = v.play(); if (p && p.catch) p.catch(function () { setBtn(); }); }
      if (btn) {
        btn.hidden = false;
        btn.addEventListener("click", function () {
          if (v.paused) { held = false; tryPlay(); } else { held = true; v.pause(); }
        });
      }
      v.addEventListener("play", setBtn);
      v.addEventListener("pause", setBtn);
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting && !held) tryPlay();
            else if (!en.isIntersecting && !v.paused) v.pause();
          });
        }, { threshold: 0.25 }).observe(v);
      } else if (!held) { tryPlay(); }
      setBtn();
    });
  })();

  // Back-to-top button with a scroll-progress ring
  var toTop = $("#toTop"), ring = $("#toTopRing");
  if (toTop && ring) {
    var CIRC = 2 * Math.PI * 21;
    ring.style.strokeDasharray = CIRC.toFixed(1);
    var updateTop = function () {
      var y = window.scrollY || window.pageYOffset;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      toTop.classList.toggle("show", y > 700);
      ring.style.strokeDashoffset = (CIRC * (1 - (max > 0 ? y / max : 0))).toFixed(1);
    };
    window.addEventListener("scroll", updateTop, { passive: true });
    updateTop();
  }

  setupReveal(document);
})();
