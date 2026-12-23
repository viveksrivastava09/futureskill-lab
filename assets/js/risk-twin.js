/* ==========================================================================
   FutureSkill Lab: forest risk twin, controls and results (page: /digital-twin/)
   Ties the model (risk-model.js) to the 3D view (risk-view.js) and draws the
   cost section. The test fires run in a web worker so the page stays smooth.
   ========================================================================== */
(function () {
  "use strict";
  var M = window.FSLRisk; if (!M || !document.getElementById("rtStage")) return;
  var N = M.N, NN = N * N, HA = M.HA, YEARS = M.YEARS, FIRE_MIN = 480, STEP = 10, START_CELL = 13078, LATE = 14;   // a fire started before the outbreak shows moves ahead to this year, unless the visitor set the year on the timeline
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NAMES = { none: "No action", beetle: "Find and fell", fuel: "Fuel breaks", both: "Find and fell, plus fuel breaks" };
  var LOWER = { none: "doing nothing", beetle: "finding and felling beetle trees", fuel: "building fuel breaks", both: "felling beetle trees and building fuel breaks" };
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { return Number(v).toLocaleString("en-CA", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function sig(v) { var p = v >= 1000 ? 100 : v >= 100 ? 10 : 1; return num(Math.round(v / p) * p); }       // readable rounding for volumes and areas
  function money(v) { return v >= 999500 ? "$" + num(v / 1e6, 1) + " million" : v >= 1000 ? "$" + num(Math.round(v / 1000) * 1000) : "$" + num(v); }

  function round$(v) { var p = v >= 1e5 ? 1e4 : 1e3; return money(Math.round(v / p) * p); }

  /* ------------------------------------------------------------- settings */
  var DEF = { lam: 2.2, det: 50, cha: 2, brk: 3, oth: 0, wx: "veryhigh", plan: "both", price: 45, survey: 5, fell: 450, cap: 3000, thin: 7100, keep: 1500, fight: 600, plant: 2000, disc: 3 };
  var CTL = { lam: "cLam", det: "cDet", cha: "cCha", brk: "cBrk", oth: "cOth", wx: "rtWx", plan: "rtPlan", price: "nPrice", survey: "nSurvey", fell: "nFell", cap: "nCap", thin: "nThin", keep: "nKeep", fight: "nFight", plant: "nPlant", disc: "nDisc" };
  var S = {}, k; for (k in DEF) S[k] = DEF[k];
  (location.hash.match(/^#s=(.+)/) || ["", ""])[1].split("&").forEach(function (p) {          // a shared link holds only the changed settings
    var q = p.split(":"), el = $(CTL[q[0]] || ""); if (!el || q.length !== 2) return;
    if (el.tagName === "SELECT") { if (Array.prototype.some.call(el.options, function (o) { return o.value === q[1]; })) S[q[0]] = q[1]; }
    else if (isFinite(q[1]) && q[1] !== "") S[q[0]] = clamp(+q[1], +el.min, +el.max);
  });
  function link() { var o = []; for (var k in DEF) if (S[k] !== DEF[k]) o.push(k + ":" + S[k]); return location.origin + location.pathname + (o.length ? "#s=" + o.join("&") : ""); }

  var L = null, A = null, P = null, tr = null, res = null, C = null, F20 = null, V = null, state = [null, null], fire = [null, null];
  var mode = "beetle", year = 0, minute = 0, cell = START_CELL, playing = false, chosen = false, which = 0, narrow = window.matchMedia("(max-width: 760px)");

  /* ------------------------------------------------------------- loading */
  function pixels(src) {
    function get() { return fetch(src).then(function (r) { if (!r.ok) throw new Error(src); return r.blob(); }); }
    return get().catch(function () { return new Promise(function (ok) { setTimeout(ok, 800); }).then(get); })      // one retry for a dropped connection
      .then(function (b) { return createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }); })
      .then(function (p) { var c = document.createElement("canvas"); c.width = p.width; c.height = p.height; var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(p, 0, 0); return x.getImageData(0, 0, p.width, p.height).data; });
  }
  var dir = document.querySelector(".rt-poster").getAttribute("src").replace(/[^\/]+$/, "");
  Promise.all(["terrain.png", "cells.png", "canopy.png"].map(function (f) { return pixels(dir + f); })).then(function (d) {
    var cov = new Float64Array(NN), h = new Float64Array(NN), e = new Float64Array(NN), el = new Float32Array(256 * 256), can = new Uint8Array(512 * 512), i, x, y;
    for (i = 0; i < el.length; i++) el[i] = 1100 + (d[0][i * 4] * 256 + d[0][i * 4 + 1]) / 20;
    for (i = 0; i < can.length; i++) can[i] = d[2][i * 4];
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { i = y * N + x; var q = y * 2 * 256 + x * 2; cov[i] = d[1][i * 4] / 255; h[i] = d[1][i * 4 + 1] / 5; e[i] = (el[q] + el[q + 1] + el[q + 256] + el[q + 257]) / 4; }
    L = M.land(cov, h, e); outbreak(); write(); solve(0);
    V = window.FSLRiskView && window.FSLRiskView($("rtCanvas"), { elev: el, canopy: can, cover: cov, pine: L.pine });
    if (V) stage(); else { $("rtStage").classList.add("is-still"); $("rtLoad").textContent = "This device can't show the 3D model. The picture is a still from it, and the costs below work as normal."; }
  }).catch(function (err) {
    $("rtLoad").textContent = "The landscape could not be loaded. Please reload the page.";
    $("rBig").textContent = "The landscape could not be loaded, so there are no results to show. Please reload the page."; $("rProg").hidden = true;
    if (window.console) console.warn(err);
  });

  function outbreak() {
    A = M.beetle(L, { lambda: S.lam, detect: 0 }); P = M.beetle(L, { lambda: S.lam, detect: S.det / 100, capacity: S.cap }); tr = M.fuelBreaks(L, S.brk);
    state = [frames(A, null), frames(plan(1).B, plan(1).tr)];
  }
  function plan(s) { return s === 0 || S.plan === "fuel" ? { B: A, tr: s ? tr : null } : { B: P, tr: S.plan === "both" ? tr : null }; }

  /* Each year as four bytes per cell: red trees, grey trees, felled trees (shares of the pine) and thinned.
     Attacked trees stay green the first year, turn red the next summer and are grey after about three years. */
  function frames(B, t) {
    var out = [], y, i, u, c;
    for (y = 0; y <= YEARS; y++) out.push(new Uint8Array(NN * 4));
    for (i = 0; i < NN; i++) {
      var pv = L.vol[i] * L.pine[i], has = pv > 0 && B.S0[i] > 0;
      for (y = 0; y <= YEARS; y++) {
        c = out[y]; if (t && t[i] && t[i] <= y) c[i * 4 + 3] = 255; if (!has) continue;
        var red = 0, grey = 0, all = 0;
        for (u = 0; u <= y; u++) { var d = B.dead[u][i]; all += d; if (u < y) { if (y - u <= 3) red += d; else grey += d; } }
        c[i * 4] = clamp(255 * red / pv, 0, 255); c[i * 4 + 1] = clamp(255 * grey / pv, 0, 255); c[i * 4 + 2] = clamp(255 * (B.S0[i] - B.live[y][i] - all) / pv, 0, 255);
      }
    }
    return out;
  }
  function sums(a) { var s = 0; return a.map(function (v) { return s += v; }); }
  function at(a, y) { var i = Math.min(YEARS, Math.floor(y)), f = y - i; return a[i] + (i < YEARS ? (a[i + 1] - a[i]) * f : 0); }

  /* ------------------------------------------------------------- the stage */
  var mix = new Uint8Array(NN * 4);
  function paint(s) { var i0 = Math.min(YEARS, Math.floor(year)), f = year - i0, a = state[s][i0], b = state[s][Math.min(YEARS, i0 + 1)]; if (f < 0.01) { V.setState(s, a); return; } for (var i = 0; i < mix.length; i++) mix[i] = a[i] + (b[i] - a[i]) * f; V.setState(s, mix); }

  function ignite() {
    var W = M.WX[S.wx], wd = +$("rtWind").value, w = { ffmc: W[0], bui: W[1], ws: W[2], wd: wd }, y = Math.round(year);
    [0, 1].forEach(function (s) {
      var p = plan(s), F = M.burn(L, M.fuels(L, p.B, y, p.tr), cell, w, FIRE_MIN, M.lineAt(p.tr, y)), n = FIRE_MIN / STEP, ha = new Float64Array(n + 1), m3 = new Float64Array(n + 1), pl = new Float64Array(n + 1), i, b, fast = 0;
      for (i = 0; i < NN; i++) if (F.arr[i] <= FIRE_MIN) {
        b = Math.ceil(F.arr[i] / STEP); var m = M.killShare(F.hfi[i]); ha[b] += HA; m3[b] += (L.vol[i] - p.B.S0[i] + p.B.live[y][i]) * m; if (m > 0.5 && L.vol[i] > 0) pl[b] += HA; if (F.hfi[i] > fast) fast = F.hfi[i];
      }
      fire[s] = { F: F, ha: sums(Array.from(ha)), m3: sums(Array.from(m3)), pl: sums(Array.from(pl)), top: fast }; V.setFire(s, F, M.killShare);
    });
    var a = wd * Math.PI / 180; V.wind = [-Math.sin(a), Math.cos(a)]; pins();
  }
  function upTo(a, m) { var q = m / STEP, i = Math.min(a.length - 1, Math.floor(q)), f = q - i; return a[i] + (i < a.length - 1 ? (a[i + 1] - a[i]) * f : 0); }
  function fireCost(f, m) { return upTo(f.m3, m) * S.price + upTo(f.ha, m) * (S.fight + S.oth) + upTo(f.pl, m) * S.plant; }

  function tags() {
    if (!A) return; $("rtNameB").textContent = NAMES[S.plan];
    if (mode === "scan") { $("rtA1").textContent = "2,123 ha, tree heights measured from the air"; $("rtB1").textContent = "The same starting forest"; $("rtA2").textContent = $("rtB2").textContent = ""; return; }
    ["A", "B"].forEach(function (t, s) {
      var B = plan(s).B;
      if (mode === "beetle") { var v = at(sums(B.killed), year); $("rt" + t + "1").textContent = sig(v) + " m³ of pine killed"; $("rt" + t + "2").textContent = round$(v * S.price) + " of timber"; }
      else if (fire[s]) { $("rt" + t + "1").textContent = sig(upTo(fire[s].ha, minute)) + " ha burned"; $("rt" + t + "2").textContent = round$(fireCost(fire[s], minute)) + " lost and spent"; }
    });
  }
  function keyRow() {
    var K = mode === "scan" ? [["#1a4d54", "Ground"], ["#3d9e8c", "15 m"], ["#ebfacc", "30 m and taller"]] :
      [["#4f6b33", "Live pine"], ["#2b4a30", "Other trees"], ["#b0421a", "Killed 1 to 3 years ago"], ["#a39e97", "Killed earlier"]].concat(mode === "fire" ? [["#f08a24", "Burning"], ["#2b2725", "Burned"]] : [["#a39a70", "Open or thinned"]]);
    $("rtKey").innerHTML = K.map(function (q) { return '<li><i style="background:' + q[0] + '"></i>' + q[1] + "</li>"; }).join("");
  }
  function say(t) { $("rtSay").textContent = t; }
  function describe() {
    if (mode === "scan") return say("Every point is a tree height or ground height measured by the aircraft. This is the starting forest for both plans.");
    if (mode === "beetle") {
      var a = at(sums(A.killed), year), b = at(sums(plan(1).B.killed), year), all = A.total / 0.8;
      return say(year < 0.5 ? "Four small patches of beetle attack to start with, too few to see from here. Press play." : S.plan === "fuel" ? "Year " + Math.round(year) + ": fuel breaks do not slow the beetle, so both forests lose the same pine." :
        "Year " + Math.round(year) + ": with no action, beetles have killed " + Math.round(100 * a / all) + "% of the tall pine. With crews finding " + S.det + "% of attacked trees, they have killed " + (100 * b / all < 1 ? "under 1" : Math.round(100 * b / all)) + "%." );
    }
    if (!fire[0]) return;
    var x = upTo(fire[0].ha, minute), y = upTo(fire[1].ha, minute);
    say(minute < 1 ? "The same fire starts at the marked place in both forests, in year " + Math.round(year) + ". Pick another spot on the land to move it." :
      "Year " + Math.round(year) + ", after " + clock(minute) + ": the fire covers " + sig(x) + " ha with no action and " + sig(y) + " ha with the plan. Pick another spot on the land to start it there.");
  }
  function clock(m) { var h = Math.floor(m / 60), q = Math.round(m % 60); if (q === 60) { h++; q = 0; } return h ? h + " h" + (q ? " " + q + " min" : "") : q + " min"; }
  function timeline() { var s = $("rtSlide"); s.max = mode === "fire" ? FIRE_MIN : YEARS; s.step = mode === "fire" ? 1 : 0.05; s.value = mode === "fire" ? minute : year; s.style.setProperty("--fill", 100 * s.value / s.max + "%"); var t = mode === "fire" ? clock(minute) : "Year " + Math.round(year); $("rtOut2").textContent = t; s.setAttribute("aria-valuetext", t); $("rtSlideL").textContent = mode === "fire" ? "Minutes since the fire started" : "Year"; }
  function button() { var end = mode === "fire" ? minute >= FIRE_MIN : year >= YEARS; $("rtPlay").textContent = playing ? "Pause" : end ? "Play again" : "Play"; }
  function radios(box, v) { Array.prototype.forEach.call($(box).children, function (b) { var on = b.getAttribute("data-v") === String(v); b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }); }
  function pins() { var w = V && mode === "fire" ? V.where(cell) : []; [0, 1].forEach(function (i) { var p = $("rtPin" + i), q = w[i]; p.hidden = !q || !q.on || minute > 45; if (q) p.style.transform = "translate(" + q.x.toFixed(1) + "px," + q.y.toFixed(1) + "px)"; }); }

  var tick = 0, sweepTo = 1;
  function loop(now) {
    var dt = Math.min(0.05, (now - tick) / 1000 || 0.016), busy = false; tick = now;
    if (V.sweep !== sweepTo) { var d = calm ? 1 : dt / 2.2; V.sweep = sweepTo > V.sweep ? Math.min(1, V.sweep + d) : Math.max(0, V.sweep - d); V.draw(); busy = V.sweep !== sweepTo; if (!busy && mode === "beetle" && autoplay) { autoplay = false; play(true); } }
    if (playing) {
      if (mode === "fire") { minute = Math.min(FIRE_MIN, minute + dt * 60); V.time = minute; V.draw(); if (minute >= FIRE_MIN) playing = false; }
      else { year = Math.min(YEARS, year + dt * 2); paint(0); paint(1); if (year >= YEARS) playing = false; }
      tags(); timeline(); if (!playing) { button(); describe(); } busy = busy || playing;
    }
    if (busy || playing) requestAnimationFrame(loop); else { running = false; V.rest(); }
  }
  var running = false, autoplay = !calm && !/^#s=/.test(location.hash);
  function kick() { if (!running) { running = true; tick = performance.now(); requestAnimationFrame(loop); } }
  function play(on) { if (on) { if (mode === "scan") setMode("beetle"); if (mode === "fire" ? minute >= FIRE_MIN : year >= YEARS) { if (mode === "fire") minute = 0; else year = 0; } } if (on && mode === "beetle") chosen = false; playing = on; button(); if (on) kick(); else describe(); }
  function setMode(m) {
    mode = m; autoplay = false; playing = false; radios("rtMode", m); sweepTo = m === "scan" ? 0 : 1; V.fires = m === "fire";
    if (m === "fire") { if (!chosen && Math.round(year) < LATE) year = LATE; minute = 0; V.time = 0; ignite(); }
    refresh(); kick();
  }
  function refresh() { paint(0); paint(1); tags(); keyRow(); timeline(); button(); describe(); pins(); V.draw(); $("rtDeck").setAttribute("data-mode", mode); }
  function layout() { V.split = narrow.matches ? 1 : 2; V.show = which; ["rtStage", "rtTags"].forEach(function (id) { $(id).setAttribute("data-show", narrow.matches ? which : "both"); }); V.resize(); }

  function stage() {
    var c = $("rtCanvas"), st = $("rtStage"); c.hidden = false; $("rtDeck").hidden = false; $("rtTags").hidden = false; $("rtTools").hidden = false; $("rtLoad").hidden = true; st.classList.add("is-live");
    V.ondraw = pins; V.onlost = function () { c.hidden = true; st.classList.remove("is-live"); st.classList.add("is-still"); $("rtDeck").hidden = true; $("rtTags").hidden = true; $("rtTools").hidden = true; };
    V.sweep = calm ? 1 : 0; if (calm) year = YEARS; layout(); refresh(); V.rest();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(st); else window.addEventListener("resize", layout);
    var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { if (e[0].isIntersecting) { kick(); io.disconnect(); } }, { threshold: 0.3 }) : null; if (io) io.observe(st); else kick();
    document.addEventListener("visibilitychange", function () { if (document.hidden && playing) play(false); });

    $("rtMode").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b && b.getAttribute("data-v") !== mode) { setMode(b.getAttribute("data-v")); if (mode === "fire") { play(!calm); if (calm) { minute = FIRE_MIN; V.time = minute; refresh(); } } } });
    $("rtWhich").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { which = +b.getAttribute("data-v"); radios("rtWhich", which); layout(); pins(); } });
    [$("rtMode"), $("rtWhich")].forEach(function (g) { g.addEventListener("keydown", function (e) { var d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); var b = Array.prototype.slice.call(g.children), i = b.indexOf(document.activeElement), n = b[(i + d + b.length) % b.length]; n.focus(); n.click(); }); });
    radios("rtWhich", 0);
    $("rtPlay").addEventListener("click", function () { autoplay = false; play(!playing); });
    $("rtSlide").addEventListener("input", function () { autoplay = false; if (playing) { playing = false; button(); } if (mode === "scan") { setMode("beetle"); } if (mode === "fire") { minute = +this.value; V.time = minute; } else { year = +this.value; chosen = true; paint(0); paint(1); } V.draw(); tags(); timeline(); button(); describe(); pins(); });
    $("rtWind").addEventListener("change", function () { setMode("fire"); play(true); });

    /* camera: drag to turn, buttons or ctrl + wheel to zoom, two fingers on touch; a plain wheel scrolls the page */
    var pts = {}, down = null, gap = 0;
    function turn(dx, dy) { V.cam.az -= dx * 0.006; V.cam.el = clamp(V.cam.el + dy * 0.005, 0.16, 1.45); V.draw(); }
    function zoom(f) { V.cam.zoom = clamp(V.cam.zoom * f, 0.8, 5); if (V.cam.zoom <= 1.15) { V.cam.tx = V.cam.tz = 0; } V.draw(); }
    c.addEventListener("pointerdown", function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; if (Object.keys(pts).length === 1) down = [e.clientX, e.clientY, 0]; else { down = null; gap = 0; } try { c.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } });
    c.addEventListener("pointermove", function (e) {
      var p = pts[e.pointerId]; if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1]; pts[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(pts); if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(g / gap); gap = g; return; }
      if (down) { down[2] = Math.max(down[2], Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1])); if (down[2] > 5) { c.classList.add("is-drag"); if (e.shiftKey) pan(-dx, -dy); else turn(dx, e.pointerType === "touch" ? 0 : dy); } }
    });
    function pan(dx, dy) { var s = 5 / V.cam.zoom, ca = Math.cos(V.cam.az), sa = Math.sin(V.cam.az); V.cam.tx = clamp(V.cam.tx + (dx * ca + dy * sa) * s, -2000, 2000); V.cam.tz = clamp(V.cam.tz + (-dx * sa + dy * ca) * s, -2000, 2000); V.draw(); }
    function up(e) {
      var d = down; delete pts[e.pointerId]; c.classList.remove("is-drag"); down = null; gap = 0;
      if (e.type === "pointerup" && d && d[2] <= 5) { var r = c.getBoundingClientRect(), i = V.pick(e.clientX - r.left, e.clientY - r.top); if (i >= 0) start(i); }
    }
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    function start(i) { cell = i; setMode("fire"); play(true); }
    c.addEventListener("wheel", function (e) { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0022)); }, { passive: false });
    function home() { V.cam.az = 0.62; V.cam.el = 0.60; V.cam.zoom = 1.12; V.cam.tx = V.cam.tz = 0; V.draw(); }
    c.addEventListener("keydown", function (e) {
      var m = { ArrowLeft: function () { turn(-18, 0); }, ArrowRight: function () { turn(18, 0); }, ArrowUp: function () { turn(0, 14); }, ArrowDown: function () { turn(0, -14); }, "+": function () { zoom(1.2); }, "=": function () { zoom(1.2); }, "-": function () { zoom(1 / 1.2); }, "0": home, Enter: function () { start(cell); } }[e.key]; if (m) { e.preventDefault(); m(); }
    });
    $("rtIn").addEventListener("click", function () { zoom(1.3); }); $("rtOut").addEventListener("click", function () { zoom(1 / 1.3); }); $("rtHome").addEventListener("click", home); home();
  }

  /* ------------------------------------------------------------- running the test fires */
  var worker = null, job = 0, wait = null, sentLand = false;
  function opts() { return { lambda: S.lam, detect: S.det / 100, capacity: S.cap, breaks: S.brk, wx: S.wx, per: 5 }; }
  function solve(ms) {
    clearTimeout(wait); $("rtRes").setAttribute("aria-busy", "true"); job++;
    wait = setTimeout(function () {
      var id = job, bar = $("rProg"); bar.hidden = false; bar.firstChild.style.transform = "scaleX(0.02)";
      if (worker && !worker.idle) { worker.terminate(); worker = null; sentLand = false; }       // settings changed before the last run finished
      if (!worker) try { worker = new Worker(document.querySelector('script[src*="risk-model.js"]').src); worker.onmessage = function (e) { var m = e.data; if (m.id !== job) return; if (m.res) { worker.idle = true; done(m.res); } else bar.firstChild.style.transform = "scaleX(" + Math.min(1, m.tick / 400) + ")"; }; worker.onerror = function () { worker = null; done(M.run(L, opts())); }; } catch (x) { worker = null; }
      if (!worker) { done(M.run(L, opts())); return; }
      worker.idle = false; worker.postMessage({ id: id, land: sentLand ? null : [L.cover, L.height, L.elev], opts: opts() }); sentLand = true;
    }, ms);
  }
  function done(r) { res = r; $("rProg").hidden = true; $("rtRes").setAttribute("aria-busy", "false"); results(); }
  function cost(o) { var c = { price: S.price, survey: S.survey, fell: S.fell, thin: S.thin, keep: S.keep, fight: S.fight, plant: S.plant, other: S.oth, disc: S.disc / 100, chance: S.cha / 100 }; for (var k in o) c[k] = o[k]; return c; }

  /* ------------------------------------------------------------- results */
  var PART = [["prev", "Prevention: crews and fuel breaks", "#5a9d80"], ["beetle", "Pine lost to beetle", "#94303c"], ["burn", "Fire: timber, firefighting, replanting", "#212826"], ["other", "Fire: homes, water, roads, power lines", "#3f7390"]];
  function mean(p, f) { var a = res.fires[p]; return a.reduce(function (s, x) { return s + x[f]; }, 0) / a.length; }
  function results() {
    var c = cost(); C = M.costs(L, res, c); F20 = M.futures(res, C, c, 4000);
    var X = {}; M.PLANS.forEach(function (p) { var o = C[p]; X[p] = { prev: o.crews + o.thinning, beetle: o.beetle, burn: o.timber + o.fight + o.plant, other: o.other, total: o.total, bad: F20[p][Math.floor(0.95 * F20[p].length)] }; });
    var best = M.PLANS.reduce(function (a, b) { return C[b].total < C[a].total - 1 ? b : a; }), top = Math.max.apply(null, M.PLANS.map(function (p) { return X[p].total; })), n = C.none.total, b = C[best];
    var big, sub;
    if (best === "none") {
      big = "At these settings, doing nothing is the cheapest plan: " + money(n) + " over 20 years.";
      var q = X.beetle; sub = "Prevention costs more than it saves here. " + (q.beetle > 0.8 * X.none.beetle ? "The beetle grows faster than crews can remove it, so the felling budget is spent without holding the outbreak. " : "") + "A result like this is worth as much as the opposite one: it says where not to spend.";
    } else {
      var spent = X[best].prev, saved = n - b.total + spent;
      big = "Waiting costs " + money(n) + " over 20 years. " + LOWER[best].charAt(0).toUpperCase() + LOWER[best].slice(1) + " brings the total to " + money(b.total) + ".";
      sub = "That is " + money(Math.round(n / (NN * HA) / 10) * 10) + " a hectare for no action and " + money(Math.round(b.total / (NN * HA) / 10) * 10) + " with the plan, prevention included. Each dollar spent on prevention avoids about $" + (saved / spent < 3 ? num(Math.round(saved / spent * 10) / 10, 2) : num(Math.round(saved / spent), 0)) + " of losses. All of these are estimates under the assumptions shown.";
    }
    $("rBig").textContent = big; $("rSub").textContent = sub;
    $("rLeg").innerHTML = PART.filter(function (p) { return p[0] !== "other" || S.oth > 0; }).map(function (p) { return '<li><i style="background:' + p[2] + '"></i>' + p[1] + "</li>"; }).join("");
    $("rBars").innerHTML = M.PLANS.map(function (p) {
      return '<div class="rt-bar' + (p === best ? " is-best" : "") + '"><span class="rt-bar-n">' + NAMES[p] + (p === best ? " <em>lowest</em>" : "") + '</span><span class="rt-bar-t">' + PART.map(function (q) { var v = X[p][q[0]]; return v / top > 0.002 ? '<i style="width:' + (100 * v / top).toFixed(2) + "%;background:" + q[2] + '" data-t="' + NAMES[p] + "|" + q[1] + ": " + money(v) + '"></i>' : ""; }).join("") + "</span><b>$" + num(X[p].total / 1e6, 1) + " M</b></div>";
    }).join("");
    $("rTable").tBodies[0].innerHTML = M.PLANS.map(function (p) {
      return "<tr" + (p === best ? ' class="is-best"' : "") + '><th scope="row">' + NAMES[p] + "</th><td>" + (X[p].prev ? money(X[p].prev) : "$0") + "</td><td>" + sig(C[p].beetleM3) + " m³</td><td>" + sig(mean(p, "ha")) + " ha</td><td>" + sig(mean(p, "co2")) + " t</td><td>" + money(X[p].total) + "</td><td>" + money(X[p].bad) + "</td></tr>";
    }).join("");
    drawPine(); drawEven(); write();
  }

  /* ------------------------------------------------------------- the two line charts */
  function nice(m) { var p = Math.pow(10, Math.floor(Math.log(m) / Math.LN10)), q = m / p; return (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * p; }
  function chart(id, o) {        // o: {xs, series: [{y, cls, name}], xt: tick values, xf, yf, tip, mark}
    var box = $(id), w = Math.max(240, box.clientWidth), h = box.clientHeight || 230, l = 44, r = 14, t = 14, b = 30, X1 = o.xs[o.xs.length - 1], mx = 0, i, s = "";
    o.series.forEach(function (q) { q.y.forEach(function (v) { if (v > mx) mx = v; }); }); var st = nice(mx / 4), Y1 = Math.ceil(mx / st) * st || 1;
    function px(v) { return l + (w - l - r) * v / X1; } function py(v) { return h - b - (h - t - b) * v / Y1; }
    for (i = 0; i <= Y1 + 1e-9; i += st) s += '<line class="' + (i ? "grid" : "zero") + '" x1="' + l + '" x2="' + (w - r) + '" y1="' + py(i) + '" y2="' + py(i) + '"/><text class="ax" x="' + (l - 8) + '" y="' + (py(i) + 4) + '" text-anchor="end">' + o.yf(i) + "</text>";
    o.xt.forEach(function (v, j) { s += '<text class="ax" x="' + px(v) + '" y="' + (h - 8) + '" text-anchor="' + (j === o.xt.length - 1 ? "end" : j ? "middle" : "start") + '">' + o.xf(v) + "</text>"; });
    o.series.forEach(function (q) { s += '<path class="rt-ln ' + q.cls + '" d="' + q.y.map(function (v, i) { return (i ? "L" : "M") + px(o.xs[i]).toFixed(1) + " " + py(v).toFixed(1); }).join("") + '"/>'; });
    o.series.forEach(function (q) { s += '<text class="lbl" x="' + (px(o.xs[q.at]) + (q.dx || 0)) + '" y="' + (py(q.y[q.at]) + q.dy) + '" text-anchor="' + (q.anchor || "middle") + '">' + q.name + "</text>"; });
    if (o.mark && o.mark[0] <= X1) s += '<circle class="rt-cross" cx="' + px(o.mark[0]) + '" cy="' + py(o.mark[1]) + '" r="5"/>';
    box.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + o.alt + '">' + s + '<line class="xh" y1="' + t + '" y2="' + (h - b) + '" visibility="hidden"/><rect class="hit" x="' + l + '" y="0" width="' + (w - l - r) + '" height="' + (h - b) + '"/></svg>';
    var svg = box.firstChild, xh = svg.querySelector(".xh");
    svg.querySelector(".hit").addEventListener("pointermove", function (e) { var q = svg.getBoundingClientRect(), v = clamp(((e.clientX - q.left) * w / q.width - l) / (w - l - r), 0, 1) * X1, i = 0, d = Infinity; o.xs.forEach(function (x, j) { if (Math.abs(x - v) < d) { d = Math.abs(x - v); i = j; } }); xh.setAttribute("x1", px(o.xs[i])); xh.setAttribute("x2", px(o.xs[i])); xh.setAttribute("visibility", "visible"); tip(e, o.tip(i)); });
    svg.querySelector(".hit").addEventListener("pointerleave", function () { xh.setAttribute("visibility", "hidden"); tip(); });
  }
  function live(B) { return B.live.map(function (a) { var s = 0; for (var i = 0; i < NN; i++) s += a[i]; return s / 1000; }); }
  function drawPine() {
    var a = live(res.A), b = live(res.P), xs = a.map(function (v, i) { return i; });
    var h = 0; while (h < 20 && a[h] > 0.55 * a[0]) h++; var fell = a[h] <= 0.55 * a[0], fb = b[16] <= 0.55 * b[0];
    chart("rPine", { xs: xs, xt: [0, 5, 10, 15, 20], xf: function (v) { return v ? v : "Year 0"; }, yf: function (v) { return num(v); }, alt: "Live pine by year. With no action " + sig(a[20] * 1000) + " cubic metres are left after 20 years, with find and fell " + sig(b[20] * 1000) + ".",
      series: [{ y: a, cls: "a", name: "No action", at: fell ? h : 6, dy: 14, dx: fell ? -10 : 0, anchor: fell ? "end" : "middle" }, { y: b, cls: "b", name: "Find and fell", at: 16, dy: fb ? -10 : 20 }],
      tip: function (i) { return "Year " + i + "|No action: " + num(a[i]) + " thousand m³|Find and fell: " + num(b[i]) + " thousand m³"; } });
  }
  function drawEven() {
    var xs = [], y1 = [], y2 = [], i, bv = C.breakValue("beetle", "both"), end = Math.max(200000, isFinite(bv) ? Math.min(1e6, Math.ceil(bv * 1.5 / 1e5) * 1e5) : 0), base = { beetle: C.beetle.total - C.beetle.other, both: C.both.total - C.both.other };
    for (i = 0; i <= 40; i++) { var v = end * i / 40; xs.push(v); y1.push((base.beetle + C.beetle.haDisc * v) / 1e6); y2.push((base.both + C.both.haDisc * v) / 1e6); }
    chart("rEven", { xs: xs, xt: [0, end / 4, end / 2, 3 * end / 4, end], xf: function (v) { return v ? "$" + num(v / 1000) + "k" : "$0"; }, yf: function (v) { return "$" + num(v, v % 1 ? 1 : 0) + "M"; }, mark: isFinite(bv) ? [bv, (base.both + C.both.haDisc * bv) / 1e6] : null,
      alt: "Total cost of two plans against damage per hectare burned. The plan with fuel breaks becomes cheaper above " + (isFinite(bv) ? money(Math.round(bv / 1000) * 1000) : "no value in range") + " a hectare.",
      series: [{ y: y1, cls: "b", name: "Find and fell", at: 13, dy: 16, dx: 6, anchor: "start" }, { y: y2, cls: "c", name: "Plus fuel breaks", at: 13, dy: -6, dx: -6, anchor: "end" }],
      tip: function (i) { return money(xs[i]) + " per burned ha|Find and fell: $" + num(y1[i], 1) + " million|Plus fuel breaks: $" + num(y2[i], 1) + " million"; } });
    var be = C.breakEven("beetle", "both"), h1 = mean("beetle", "ha"), h2 = mean("both", "ha"), t;
    if (!(h2 < h1)) t = "Fuel breaks do not shrink the average test fire at these settings, so they do not pay whatever is at risk.";
    else {
      t = "Fuel breaks cut the average test fire from " + sig(h1) + " to " + sig(h2) + " ha and cost " + money(C.both.thinning) + ". ";
      t += bv <= S.oth ? "With " + money(S.oth) + " at risk per burned hectare, they pay for themselves." : "They pay for themselves once a burned hectare does more than " + money(Math.round(bv / 1000) * 1000) + " of damage beyond timber, firefighting and replanting" + (be * 100 <= 60 ? ", or when a wildfire is more likely than " + num(be * 100) + "% a year" : "") + ". That points to breaks near towns, water intakes and power lines, not everywhere.";
    }
    $("rBreak").textContent = t;
  }
  var tipEl = null;
  function tip(e, text) {
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tip"; document.body.appendChild(tipEl); }
    if (!e) { tipEl.classList.remove("on"); return; }
    var p = text.split("|"); tipEl.textContent = ""; var b = document.createElement("b"); b.textContent = p[0]; tipEl.appendChild(b); p.slice(1).forEach(function (q) { var s = document.createElement("span"); s.textContent = q; s.style.display = "block"; tipEl.appendChild(s); });
    tipEl.classList.add("on"); tipEl.style.left = clamp(e.clientX + 14, 8, window.innerWidth - tipEl.offsetWidth - 8) + "px"; tipEl.style.top = Math.max(8, e.clientY - tipEl.offsetHeight - 12) + "px";
  }
  $("rBars").addEventListener("pointermove", function (e) { var t = e.target.getAttribute("data-t"); tip(t ? e : null, t || ""); });
  $("rBars").addEventListener("pointerleave", function () { tip(); });

  /* ------------------------------------------------------------- the controls */
  function write() {
    for (var k in CTL) { var el = $(CTL[k]); if (document.activeElement !== el || el.type !== "number") el.value = S[k]; if (el.type === "range") el.style.setProperty("--fill", 100 * (S[k] - el.min) / (el.max - el.min) + "%"); }
    $("cLamO").textContent = num(S.lam, 1) + " times a year"; $("cDetO").textContent = S.det + "%"; $("cChaO").textContent = num(S.cha, S.cha % 1 ? 1 : 0) + "%"; $("cBrkO").textContent = S.brk; $("cOthO").textContent = S.oth ? "$" + num(S.oth) + " per ha" : "not counted";
    var lim = 1 / (1 - S.det / 100); $("cDetH").textContent = "Crews who find " + S.det + "% can hold a beetle that grows up to " + num(lim, 1) + " times a year. " + (S.lam > 1.4 * lim ? "Yours grows much faster, so the outbreak will get past them." : S.lam > lim ? "Yours grows faster, so they can slow the outbreak but not end it." : "Yours grows more slowly, so they can stay ahead, unless mass flights or the crew limit get in the way.");
  }
  var cheap = { cha: 1, oth: 1, price: 1, survey: 1, fell: 1, thin: 1, keep: 1, fight: 1, plant: 1, disc: 1 }, redo = null;
  function changed(key) {
    write(); if (!L) return;
    if (key === "plan") { state[1] = frames(plan(1).B, plan(1).tr); if (V) { if (mode === "fire") ignite(); refresh(); } return; }
    if (cheap[key]) { if (res) results(); if (V) tags(); return; }
    clearTimeout(redo); redo = setTimeout(function () { if (key !== "wx") outbreak(); if (V) { if (mode === "fire") ignite(); refresh(); } }, 120);
    solve(260);
  }
  for (k in CTL) (function (key) {
    var el = $(CTL[key]); el.addEventListener(el.tagName === "SELECT" ? "change" : "input", function () {
      if (el.tagName === "SELECT") S[key] = el.value; else { if (el.value === "" || !isFinite(el.value)) return; S[key] = clamp(+el.value, +el.min, +el.max); } changed(key);
    });
    if (el.type === "number") el.addEventListener("blur", write);
  })(k);
  $("rtForm").addEventListener("submit", function (e) { e.preventDefault(); });
  $("cReset").addEventListener("click", function () { for (var k in DEF) S[k] = DEF[k]; write(); changed("lam"); });
  $("cAlb").addEventListener("click", function () { for (var k in DEF) S[k] = DEF[k]; S.det = 40; write(); changed("det"); $("rBig").scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }); });
  write();
  var rz = null, lastW = 0; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { var w = $("rPine").clientWidth; if (res && w !== lastW) { lastW = w; drawPine(); drawEven(); } }, 150); });

  /* ------------------------------------------------------------- share and print */
  $("rLink").addEventListener("click", function () {
    var b = this, u = link(); function ok(t) { b.textContent = t; setTimeout(function () { b.textContent = "Copy a link to these settings"; }, 2000); }
    try { history.replaceState(null, "", u); } catch (x) { /* a local file */ }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(u).then(function () { ok("Link copied"); }, function () { ok("Link is in the address bar"); }); else ok("Link is in the address bar");
  });
  function sheet() {
    if (!C) return; var img = document.querySelector(".rt-poster").src, shown = V && !$("rtCanvas").hidden, was = V ? V.split : 0;
    if (shown) { V.split = 2; img = V.image("image/jpeg", 0.9); V.split = was; V.draw(); }
    var d = new Date().toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" }), W = $("rtWx");
    $("rtSheet").innerHTML = "<h1>Forest risk twin: cost of four plans over 20 years</h1><p>Sample landscape of 2,123 ha in the East Kootenay, British Columbia. Real terrain and tree heights, simulated species, beetles, fires and costs. " + d + "</p><img src=\"" + img + '" alt=""><p class="rt-sheet-cap">Left: no action. Right: ' + NAMES[S.plan].toLowerCase() + ". " + (!shown ? "Wildfire in year 14, starting values." : mode === "scan" ? "Starting forest, as measured by LiDAR." : mode === "fire" ? "Wildfire in year " + Math.round(year) + " after " + clock(minute) + "." : "Year " + Math.round(year) + ".") + "</p><h2>" + $("rBig").textContent + "</h2><p>" + $("rSub").textContent + "</p><p>" + $("rBreak").textContent + "</p><table>" + $("rTable").innerHTML + "</table><h3>Assumptions</h3><p>Beetle increase " + num(S.lam, 1) + " times a year; " + S.det + "% of attacked trees found; crew limit " + num(S.cap) + " m³ a year; " + S.brk + " fuel breaks; " + W.options[W.selectedIndex].text.toLowerCase() + "; wildfire chance " + S.cha + "% a year; other damage $" + num(S.oth) + " per burned ha; timber $" + S.price + " per m³; survey $" + S.survey + " per ha; felling $" + S.fell + " per m³; thinning $" + num(S.thin) + " per ha; upkeep $" + num(S.keep) + " per ha; firefighting $" + num(S.fight) + " per ha; replanting $" + num(S.plant) + " per ha; discount rate " + S.disc + "%.</p><p>All costs are estimates. Timber value, survey, upkeep, crew limit and discount rate are the author's starting assumptions; the other starting costs come from published figures. A simplified demo, not a forecast and not advice for a real site. Method and sources: www.futureskilllab.ca/digital-twin/. LiDAR: Natural Resources Canada, Open Government Licence - Canada. FutureSkill Lab Ltd.</p>";
  }
  $("rPrint").addEventListener("click", function () { sheet(); document.body.classList.add("rt-printing"); var im = $("rtSheet").querySelector("img"), go = function () { window.print(); }; if (im && !im.complete) { im.onload = go; im.onerror = go; } else go(); });
  window.addEventListener("afterprint", function () { document.body.classList.remove("rt-printing"); });

  // for the checks in tools/risk_ref.py and the page tests
  window.FSLRiskPage = { get: function () { return { S: S, L: L, A: A, P: P, res: res, C: C, V: V, fire: fire, mode: mode, year: year, minute: minute, cell: cell, playing: playing }; }, sheet: sheet, link: link };
})();
